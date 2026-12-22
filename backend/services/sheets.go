package services

import (
	"bytes"
	"crypto"
	"crypto/rand"
	"crypto/rsa"
	"crypto/sha256"
	"crypto/x509"
	"encoding/base64"
	"encoding/json"
	"encoding/pem"
	"fmt"
	"io"
	"log"
	"net/http"
	"net/url"
	"os"
	"regexp"
	"strconv"
	"strings"
	"sync"
	"time"

	"buddha-village/backend/models"
	"buddha-village/backend/store"
)

type serviceAccountKey struct {
	ClientEmail string `json:"client_email"`
	PrivateKey  string `json:"private_key"`
	TokenURI    string `json:"token_uri"`
}

type SheetsService struct {
	Store       *store.Store
	httpClient  *http.Client
	tokenMu     sync.Mutex
	accessToken string
	tokenExpiry time.Time
	syncMu      sync.Mutex
}

func NewSheetsService(s *store.Store) *SheetsService {
	return &SheetsService{
		Store: s,
		httpClient: &http.Client{
			Timeout: 20 * time.Second,
		},
	}
}

// ConfigurationMode returns "service_account", "webhook", or "none".
func (svc *SheetsService) ConfigurationMode() string {
	spreadsheetID := strings.TrimSpace(os.Getenv("GOOGLE_SHEETS_SPREADSHEET_ID"))
	if spreadsheetID != "" && svc.hasServiceAccountCreds() {
		return "service_account"
	}
	if strings.TrimSpace(os.Getenv("GOOGLE_SHEETS_WEBHOOK_URL")) != "" {
		return "webhook"
	}
	return "none"
}

func (svc *SheetsService) IsConfigured() bool {
	return svc.ConfigurationMode() != "none"
}

func (svc *SheetsService) hasServiceAccountCreds() bool {
	if strings.TrimSpace(os.Getenv("GOOGLE_SERVICE_ACCOUNT_JSON")) != "" {
		return true
	}
	if strings.TrimSpace(os.Getenv("GOOGLE_SERVICE_ACCOUNT_BASE64")) != "" {
		return true
	}
	if file := strings.TrimSpace(os.Getenv("GOOGLE_SERVICE_ACCOUNT_FILE")); file != "" {
		if _, err := os.Stat(file); err == nil {
			return true
		}
	}
	return false
}

func (svc *SheetsService) loadServiceAccount() (*serviceAccountKey, error) {
	var raw []byte
	if j := strings.TrimSpace(os.Getenv("GOOGLE_SERVICE_ACCOUNT_JSON")); j != "" {
		raw = []byte(j)
	} else if b64 := strings.TrimSpace(os.Getenv("GOOGLE_SERVICE_ACCOUNT_BASE64")); b64 != "" {
		decoded, err := base64.StdEncoding.DecodeString(b64)
		if err != nil {
			return nil, fmt.Errorf("invalid GOOGLE_SERVICE_ACCOUNT_BASE64: %w", err)
		}
		raw = decoded
	} else if file := strings.TrimSpace(os.Getenv("GOOGLE_SERVICE_ACCOUNT_FILE")); file != "" {
		content, err := os.ReadFile(file)
		if err != nil {
			return nil, fmt.Errorf("failed to read GOOGLE_SERVICE_ACCOUNT_FILE: %w", err)
		}
		raw = content
	} else {
		return nil, fmt.Errorf("no Google service account credentials configured")
	}

	var key serviceAccountKey
	if err := json.Unmarshal(raw, &key); err != nil {
		return nil, fmt.Errorf("invalid service account JSON: %w", err)
	}
	if key.ClientEmail == "" || key.PrivateKey == "" {
		return nil, fmt.Errorf("service account JSON missing client_email or private_key")
	}
	if key.TokenURI == "" {
		key.TokenURI = "https://oauth2.googleapis.com/token"
	}
	return &key, nil
}

// SyncBookingAsync triggers Google Sheets synchronisation in a background goroutine.
func (svc *SheetsService) SyncBookingAsync(booking models.GuestBookingSubmission) {
	go func(b models.GuestBookingSubmission) {
		if err := svc.SyncBooking(&b); err != nil {
			log.Printf("[Sheets] Sync deferred/failed for %s: %v", b.BookingRef, err)
		}
	}(booking)
}

// SyncBooking synchronises a single booking record (insert or in-place row update) and persists the status.
func (svc *SheetsService) SyncBooking(booking *models.GuestBookingSubmission) error {
	svc.syncMu.Lock()
	defer svc.syncMu.Unlock()

	mode := svc.ConfigurationMode()
	tabName := svc.resolveTabName(booking.BookingType)

	if mode == "none" {
		msg := "Google Sheets credentials not configured yet (set GOOGLE_SHEETS_SPREADSHEET_ID + GOOGLE_SERVICE_ACCOUNT_JSON/FILE, or GOOGLE_SHEETS_WEBHOOK_URL)"
		_ = svc.Store.UpdateGuestBookingSheetsStatus(booking.ID, "not_configured", tabName, booking.SheetsRowNumber, msg, nil)
		booking.SheetsSyncStatus = "not_configured"
		booking.SheetsLastError = msg
		return fmt.Errorf("%s", msg)
	}

	headers, rowValues := buildSheetColumns(booking)

	var rowNum int
	var syncErr error

	if mode == "service_account" {
		spreadsheetID := strings.TrimSpace(os.Getenv("GOOGLE_SHEETS_SPREADSHEET_ID"))
		rowNum, syncErr = svc.upsertViaSheetsAPI(spreadsheetID, tabName, booking.BookingRef, headers, rowValues)
	} else {
		rowNum, syncErr = svc.upsertViaWebhook(tabName, booking, headers, rowValues)
	}

	if syncErr != nil {
		errMsg := syncErr.Error()
		_ = svc.Store.UpdateGuestBookingSheetsStatus(booking.ID, "failed", tabName, booking.SheetsRowNumber, errMsg, nil)
		booking.SheetsSyncStatus = "failed"
		booking.SheetsLastError = errMsg
		return syncErr
	}

	now := time.Now()
	_ = svc.Store.UpdateGuestBookingSheetsStatus(booking.ID, "synced", tabName, rowNum, "", &now)
	booking.SheetsSyncStatus = "synced"
	booking.SheetsTabName = tabName
	if rowNum > 0 {
		booking.SheetsRowNumber = rowNum
	}
	booking.SheetsLastError = ""
	booking.SheetsSyncedAt = &now
	log.Printf("[Sheets] Synchronised booking %s to tab %q (row %d)", booking.BookingRef, tabName, rowNum)
	return nil
}

// StartRetryWorker periodically retries pending or failed Google Sheets synchronisations once credentials are active.
func (svc *SheetsService) StartRetryWorker(interval time.Duration) {
	go func() {
		ticker := time.NewTicker(interval)
		defer ticker.Stop()
		for range ticker.C {
			if !svc.IsConfigured() {
				continue
			}
			unsynced := svc.Store.GetUnsyncedGuestBookings("", 25)
			for i := range unsynced {
				_ = svc.SyncBooking(&unsynced[i])
			}
		}
	}()
}

func (svc *SheetsService) resolveTabName(bookingType string) string {
	if custom := strings.TrimSpace(os.Getenv("GOOGLE_SHEETS_TAB_NAME")); custom != "" {
		return custom
	}
	if bookingType == "stay_celebration" {
		return "Stay & Celebration"
	}
	return "Stay Only"
}

func formatIST(t time.Time) string {
	if t.IsZero() {
		return ""
	}
	ist := time.FixedZone("IST", 5*3600+30*60)
	return t.In(ist).Format("2006-01-02 15:04:05 IST")
}

func buildSheetColumns(b *models.GuestBookingSubmission) ([]string, []interface{}) {
	bookingTypeLabel := "Stay Booking Details"
	if b.BookingType == "stay_celebration" {
		bookingTypeLabel = "Guest Stay & Celebration Booking"
	}

	sigRef := "Not Signed"
	if b.GuestSignatureData != "" {
		sum := sha256.Sum256([]byte(b.GuestSignatureData))
		sigRef = fmt.Sprintf("SIGNED-SHA256:%x (Stored in DB #%s)", sum[:6], b.BookingRef)
	}

	staffSignedLabel := "No"
	staffSignedAtStr := ""
	if b.StaffSigned {
		staffSignedLabel = "Yes"
		if b.StaffSignedAt != nil {
			staffSignedAtStr = formatIST(*b.StaffSignedAt)
		}
	}

	unified := strings.TrimSpace(os.Getenv("GOOGLE_SHEETS_TAB_NAME")) != ""

	var eventAnswersParts []string
	for _, ans := range b.EventAnswers {
		if strings.TrimSpace(ans.Answer) != "" {
			eventAnswersParts = append(eventAnswersParts, fmt.Sprintf("%s: %s", ans.Label, ans.Answer))
		}
	}
	eventAnswersSummary := strings.Join(eventAnswersParts, " | ")

	if b.BookingType == "stay_celebration" || unified {
		headers := []string{
			"Booking Reference",
			"Booking Type",
			"Submitted At",
			"Last Modified At",
			"Edit Count",
			"Booking Name",
			"Gov ID Type",
			"Gov ID Number",
			"WhatsApp Number",
			"Email ID",
			"Check-In Date",
			"Check-Out Date",
			"Adults",
			"Children",
			"Room Category",
			"Selected Rooms",
			"Food Preference",
			"Cake Flavour",
			"Name on Cake",
			"Celebration Venue",
			"Celebration Details",
			"Celebration Date",
			"Celebration Time Slot",
			"Candlelight Dinner",
			"Special Requests",
			"Mode of Payment",
			"Advance Amount (INR)",
			"Balance Amount (INR)",
			"Emergency Contact Number",
			"Mobile Photo & Video",
			"Terms Accepted",
			"Form / T&C Version",
			"Terms Accepted At",
			"Guest Signature Reference",
			"Staff Declaration Signed",
			"Staff Signed By",
			"Staff Signed At",
			"Event / Campaign",
			"Event Specific Details",
		}
		values := []interface{}{
			b.BookingRef,
			bookingTypeLabel,
			formatIST(b.SubmittedAt),
			formatIST(b.LastModifiedAt),
			b.EditCount,
			b.GuestName,
			b.GovIDType,
			b.GovIDNumber,
			b.ContactNumber,
			b.Email,
			b.CheckInDate,
			b.CheckOutDate,
			b.AdultsCount,
			b.ChildrenCount,
			b.RoomCategory,
			strings.Join(b.RoomNames, ", "),
			b.FoodPreference,
			b.CakeFlavour,
			b.NameOnCake,
			b.CelebrationVenue,
			b.CelebrationDetails,
			b.CelebrationDate,
			b.CelebrationTimeSlot,
			b.CandlelightDinner,
			b.SpecialRequests,
			b.PaymentMode,
			b.AdvanceAmount,
			b.BalanceAmount,
			b.EmergencyContactNumber,
			b.MobilePhotoVideo,
			b.TermsAccepted,
			fmt.Sprintf("%s / %s", b.FormVersion, b.TCVersion),
			formatIST(b.AgreedAt),
			sigRef,
			staffSignedLabel,
			b.StaffName,
			staffSignedAtStr,
			b.EventTitle,
			eventAnswersSummary,
		}
		return headers, values
	}

	// Dedicated Form 2 ("Stay Only") tab columns
	headers := []string{
		"Booking Reference",
		"Booking Type",
		"Submitted At",
		"Last Modified At",
		"Edit Count",
		"Booking Name",
		"Gov ID Type",
		"Gov ID Number",
		"WhatsApp Number",
		"Email ID",
		"Check-In Date",
		"Check-Out Date",
		"Adults",
		"Children",
		"Room Category",
		"Selected Rooms",
		"Food Preference",
		"Special Requests",
		"Mode of Payment",
		"Emergency Contact Number",
		"Terms Accepted",
		"Form / T&C Version",
		"Terms Accepted At",
		"Guest Signature Reference",
		"Staff Declaration Signed",
		"Staff Signed By",
		"Staff Signed At",
		"Event / Campaign",
		"Event Specific Details",
	}
	values := []interface{}{
		b.BookingRef,
		bookingTypeLabel,
		formatIST(b.SubmittedAt),
		formatIST(b.LastModifiedAt),
		b.EditCount,
		b.GuestName,
		b.GovIDType,
		b.GovIDNumber,
		b.ContactNumber,
		b.Email,
		b.CheckInDate,
		b.CheckOutDate,
		b.AdultsCount,
		b.ChildrenCount,
		b.RoomCategory,
		strings.Join(b.RoomNames, ", "),
		b.FoodPreference,
		b.SpecialRequests,
		b.PaymentMode,
		b.EmergencyContactNumber,
		b.TermsAccepted,
		fmt.Sprintf("%s / %s", b.FormVersion, b.TCVersion),
		formatIST(b.AgreedAt),
		sigRef,
		staffSignedLabel,
		b.StaffName,
		staffSignedAtStr,
		b.EventTitle,
		eventAnswersSummary,
	}
	return headers, values
}

// --- Google OAuth2 Service Account JWT & Sheets API v4 ---

func (svc *SheetsService) getAccessToken() (string, error) {
	svc.tokenMu.Lock()
	defer svc.tokenMu.Unlock()

	if svc.accessToken != "" && time.Now().Before(svc.tokenExpiry.Add(-2*time.Minute)) {
		return svc.accessToken, nil
	}

	sa, err := svc.loadServiceAccount()
	if err != nil {
		return "", err
	}

	privKey, err := parseRSAPrivateKey(sa.PrivateKey)
	if err != nil {
		return "", err
	}

	now := time.Now().Unix()
	headerJSON := `{"alg":"RS256","typ":"JWT"}`
	claimsMap := map[string]interface{}{
		"iss":   sa.ClientEmail,
		"scope": "https://www.googleapis.com/auth/spreadsheets",
		"aud":   sa.TokenURI,
		"iat":   now,
		"exp":   now + 3600,
	}
	claimsBytes, _ := json.Marshal(claimsMap)

	b64Header := base64.RawURLEncoding.EncodeToString([]byte(headerJSON))
	b64Claims := base64.RawURLEncoding.EncodeToString(claimsBytes)
	signingInput := b64Header + "." + b64Claims

	digest := sha256.Sum256([]byte(signingInput))
	sig, err := rsa.SignPKCS1v15(rand.Reader, privKey, crypto.SHA256, digest[:])
	if err != nil {
		return "", fmt.Errorf("failed to sign service account JWT: %w", err)
	}
	assertion := signingInput + "." + base64.RawURLEncoding.EncodeToString(sig)

	form := url.Values{}
	form.Set("grant_type", "urn:ietf:params:oauth:grant-type:jwt-bearer")
	form.Set("assertion", assertion)

	req, err := http.NewRequest("POST", sa.TokenURI, strings.NewReader(form.Encode()))
	if err != nil {
		return "", err
	}
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")

	resp, err := svc.httpClient.Do(req)
	if err != nil {
		return "", fmt.Errorf("oauth token request failed: %w", err)
	}
	defer resp.Body.Close()
	body, _ := io.ReadAll(resp.Body)

	if resp.StatusCode != http.StatusOK {
		return "", fmt.Errorf("oauth token error (%d): %s", resp.StatusCode, string(body))
	}

	var tokResp struct {
		AccessToken string `json:"access_token"`
		ExpiresIn   int    `json:"expires_in"`
	}
	if err := json.Unmarshal(body, &tokResp); err != nil || tokResp.AccessToken == "" {
		return "", fmt.Errorf("failed to parse oauth token response")
	}

	svc.accessToken = tokResp.AccessToken
	if tokResp.ExpiresIn <= 0 {
		tokResp.ExpiresIn = 3600
	}
	svc.tokenExpiry = time.Now().Add(time.Duration(tokResp.ExpiresIn) * time.Second)
	return svc.accessToken, nil
}

func parseRSAPrivateKey(pemStr string) (*rsa.PrivateKey, error) {
	normalized := strings.ReplaceAll(pemStr, `\n`, "\n")
	block, _ := pem.Decode([]byte(normalized))
	if block == nil {
		return nil, fmt.Errorf("failed to decode PEM private_key in service account JSON")
	}
	if key, err := x509.ParsePKCS8PrivateKey(block.Bytes); err == nil {
		if rsaKey, ok := key.(*rsa.PrivateKey); ok {
			return rsaKey, nil
		}
	}
	if rsaKey, err := x509.ParsePKCS1PrivateKey(block.Bytes); err == nil {
		return rsaKey, nil
	}
	return nil, fmt.Errorf("unsupported private key format in service account JSON")
}

func (svc *SheetsService) ensureTabAndHeader(token, spreadsheetID, tabName string, headers []string) error {
	metaURL := fmt.Sprintf("https://sheets.googleapis.com/v4/spreadsheets/%s?fields=sheets.properties(sheetId,title,index)", url.PathEscape(spreadsheetID))
	req, _ := http.NewRequest("GET", metaURL, nil)
	req.Header.Set("Authorization", "Bearer "+token)

	resp, err := svc.httpClient.Do(req)
	if err != nil {
		return fmt.Errorf("failed to inspect spreadsheet metadata: %w", err)
	}
	defer resp.Body.Close()
	metaBody, _ := io.ReadAll(resp.Body)
	if resp.StatusCode != http.StatusOK {
		return fmt.Errorf("Google Sheets metadata error (%d): %s", resp.StatusCode, string(metaBody))
	}

	var meta struct {
		Sheets []struct {
			Properties struct {
				SheetID int    `json:"sheetId"`
				Title   string `json:"title"`
				Index   int    `json:"index"`
			} `json:"properties"`
		} `json:"sheets"`
	}
	_ = json.Unmarshal(metaBody, &meta)

	exists := false
	hasSheet1 := false
	sheet1ID := 0
	for _, sh := range meta.Sheets {
		if sh.Properties.Title == tabName {
			exists = true
		}
		if sh.Properties.Title == "Sheet1" {
			hasSheet1 = true
			sheet1ID = sh.Properties.SheetID
		}
	}

	if !exists {
		desiredIndex := 0
		if tabName == "Stay Only" {
			desiredIndex = 1
		}
		batchPayload := map[string]interface{}{
			"requests": []map[string]interface{}{
				{
					"addSheet": map[string]interface{}{
						"properties": map[string]interface{}{
							"title": tabName,
							"index": desiredIndex,
							"gridProperties": map[string]interface{}{
								"frozenRowCount": 1,
							},
						},
					},
				},
			},
		}
		payloadBytes, _ := json.Marshal(batchPayload)
		batchURL := fmt.Sprintf("https://sheets.googleapis.com/v4/spreadsheets/%s:batchUpdate", url.PathEscape(spreadsheetID))
		bReq, _ := http.NewRequest("POST", batchURL, bytes.NewReader(payloadBytes))
		bReq.Header.Set("Authorization", "Bearer "+token)
		bReq.Header.Set("Content-Type", "application/json")
		bResp, err := svc.httpClient.Do(bReq)
		if err != nil {
			return fmt.Errorf("failed to create sheet tab %q: %w", tabName, err)
		}
		defer bResp.Body.Close()
		if bResp.StatusCode != http.StatusOK {
			bBody, _ := io.ReadAll(bResp.Body)
			return fmt.Errorf("failed to add sheet tab %q (%d): %s", tabName, bResp.StatusCode, string(bBody))
		}
	}

	// If a blank default "Sheet1" tab exists alongside our booking tab(s), remove the blank "Sheet1"
	// so opening the Google Sheet URL immediately displays the active booking tab instead of an empty sheet.
	if hasSheet1 && tabName != "Sheet1" && (len(meta.Sheets) > 1 || !exists) {
		s1URL := fmt.Sprintf("https://sheets.googleapis.com/v4/spreadsheets/%s/values/Sheet1!A1:Z20", url.PathEscape(spreadsheetID))
		s1Req, _ := http.NewRequest("GET", s1URL, nil)
		s1Req.Header.Set("Authorization", "Bearer "+token)
		if s1Resp, s1Err := svc.httpClient.Do(s1Req); s1Err == nil {
			s1Body, _ := io.ReadAll(s1Resp.Body)
			s1Resp.Body.Close()
			var s1Data struct {
				Values [][]interface{} `json:"values"`
			}
			_ = json.Unmarshal(s1Body, &s1Data)
			if len(s1Data.Values) == 0 {
				delPayload, _ := json.Marshal(map[string]interface{}{
					"requests": []map[string]interface{}{
						{
							"deleteSheet": map[string]interface{}{
								"sheetId": sheet1ID,
							},
						},
					},
				})
				delURL := fmt.Sprintf("https://sheets.googleapis.com/v4/spreadsheets/%s:batchUpdate", url.PathEscape(spreadsheetID))
				delReq, _ := http.NewRequest("POST", delURL, bytes.NewReader(delPayload))
				delReq.Header.Set("Authorization", "Bearer "+token)
				delReq.Header.Set("Content-Type", "application/json")
				if delResp, delErr := svc.httpClient.Do(delReq); delErr == nil {
					delResp.Body.Close()
				}
			}
		}
	}

	// Check if Row 1 has all current headers
	r1Range := fmt.Sprintf("'%s'!1:1", strings.ReplaceAll(tabName, "'", "''"))
	getR1URL := fmt.Sprintf("https://sheets.googleapis.com/v4/spreadsheets/%s/values/%s", url.PathEscape(spreadsheetID), url.PathEscape(r1Range))
	r1Req, _ := http.NewRequest("GET", getR1URL, nil)
	r1Req.Header.Set("Authorization", "Bearer "+token)
	r1Resp, err := svc.httpClient.Do(r1Req)
	if err != nil {
		return err
	}
	defer r1Resp.Body.Close()
	r1Body, _ := io.ReadAll(r1Resp.Body)

	var vr struct {
		Values [][]interface{} `json:"values"`
	}
	_ = json.Unmarshal(r1Body, &vr)

	if len(vr.Values) == 0 || len(vr.Values[0]) < len(headers) {
		hdrRow := make([]interface{}, len(headers))
		for i, h := range headers {
			hdrRow[i] = h
		}
		putRange := fmt.Sprintf("'%s'!A1", strings.ReplaceAll(tabName, "'", "''"))
		putURL := fmt.Sprintf("https://sheets.googleapis.com/v4/spreadsheets/%s/values/%s?valueInputOption=RAW", url.PathEscape(spreadsheetID), url.PathEscape(putRange))
		putBody, _ := json.Marshal(map[string]interface{}{
			"values": [][]interface{}{hdrRow},
		})
		pReq, _ := http.NewRequest("PUT", putURL, bytes.NewReader(putBody))
		pReq.Header.Set("Authorization", "Bearer "+token)
		pReq.Header.Set("Content-Type", "application/json")
		pResp, err := svc.httpClient.Do(pReq)
		if err != nil {
			return err
		}
		defer pResp.Body.Close()
	}

	return nil
}

var rowNumRegex = regexp.MustCompile(`![A-Z]+(\d+)`)

func (svc *SheetsService) upsertViaSheetsAPI(spreadsheetID, tabName, bookingRef string, headers []string, rowValues []interface{}) (int, error) {
	token, err := svc.getAccessToken()
	if err != nil {
		return 0, err
	}

	if err := svc.ensureTabAndHeader(token, spreadsheetID, tabName, headers); err != nil {
		return 0, err
	}

	escapedTab := strings.ReplaceAll(tabName, "'", "''")
	colARange := fmt.Sprintf("'%s'!A:A", escapedTab)
	colAURL := fmt.Sprintf("https://sheets.googleapis.com/v4/spreadsheets/%s/values/%s", url.PathEscape(spreadsheetID), url.PathEscape(colARange))

	cReq, _ := http.NewRequest("GET", colAURL, nil)
	cReq.Header.Set("Authorization", "Bearer "+token)
	cResp, err := svc.httpClient.Do(cReq)
	if err != nil {
		return 0, fmt.Errorf("failed to scan existing rows: %w", err)
	}
	defer cResp.Body.Close()
	cBody, _ := io.ReadAll(cResp.Body)
	if cResp.StatusCode != http.StatusOK {
		return 0, fmt.Errorf("failed reading booking refs (%d): %s", cResp.StatusCode, string(cBody))
	}

	var colAData struct {
		Values [][]interface{} `json:"values"`
	}
	_ = json.Unmarshal(cBody, &colAData)

	existingRow := 0
	for idx, row := range colAData.Values {
		if len(row) > 0 && strings.TrimSpace(fmt.Sprint(row[0])) == bookingRef {
			existingRow = idx + 1 // 1-indexed in Google Sheets
			break
		}
	}

	bodyBytes, _ := json.Marshal(map[string]interface{}{
		"values": [][]interface{}{rowValues},
	})

	if existingRow > 0 {
		// Update existing row in-place so edits & staff signatures never create duplicate rows
		updateRange := fmt.Sprintf("'%s'!A%d", escapedTab, existingRow)
		updateURL := fmt.Sprintf("https://sheets.googleapis.com/v4/spreadsheets/%s/values/%s?valueInputOption=USER_ENTERED", url.PathEscape(spreadsheetID), url.PathEscape(updateRange))
		uReq, _ := http.NewRequest("PUT", updateURL, bytes.NewReader(bodyBytes))
		uReq.Header.Set("Authorization", "Bearer "+token)
		uReq.Header.Set("Content-Type", "application/json")
		uResp, err := svc.httpClient.Do(uReq)
		if err != nil {
			return 0, fmt.Errorf("failed updating Google Sheets row %d: %w", existingRow, err)
		}
		defer uResp.Body.Close()
		if uResp.StatusCode != http.StatusOK {
			uBody, _ := io.ReadAll(uResp.Body)
			return 0, fmt.Errorf("Google Sheets row update error (%d): %s", uResp.StatusCode, string(uBody))
		}
		return existingRow, nil
	}

	// Append new row
	appendRange := fmt.Sprintf("'%s'!A1", escapedTab)
	appendURL := fmt.Sprintf("https://sheets.googleapis.com/v4/spreadsheets/%s/values/%s:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS", url.PathEscape(spreadsheetID), url.PathEscape(appendRange))
	aReq, _ := http.NewRequest("POST", appendURL, bytes.NewReader(bodyBytes))
	aReq.Header.Set("Authorization", "Bearer "+token)
	aReq.Header.Set("Content-Type", "application/json")
	aResp, err := svc.httpClient.Do(aReq)
	if err != nil {
		return 0, fmt.Errorf("failed appending row to Google Sheets: %w", err)
	}
	defer aResp.Body.Close()
	aBody, _ := io.ReadAll(aResp.Body)
	if aResp.StatusCode != http.StatusOK {
		return 0, fmt.Errorf("Google Sheets append error (%d): %s", aResp.StatusCode, string(aBody))
	}

	var appendRes struct {
		Updates struct {
			UpdatedRange string `json:"updatedRange"`
		} `json:"updates"`
	}
	_ = json.Unmarshal(aBody, &appendRes)
	rowNumber := 0
	if matches := rowNumRegex.FindStringSubmatch(appendRes.Updates.UpdatedRange); len(matches) == 2 {
		rowNumber, _ = strconv.Atoi(matches[1])
	}
	return rowNumber, nil
}

func (svc *SheetsService) upsertViaWebhook(tabName string, booking *models.GuestBookingSubmission, headers []string, rowValues []interface{}) (int, error) {
	webhookURL := strings.TrimSpace(os.Getenv("GOOGLE_SHEETS_WEBHOOK_URL"))
	payload := map[string]interface{}{
		"action":      "upsert",
		"tab_name":    tabName,
		"booking_ref": booking.BookingRef,
		"headers":     headers,
		"values":      rowValues,
	}
	if secret := strings.TrimSpace(os.Getenv("GOOGLE_SHEETS_WEBHOOK_SECRET")); secret != "" {
		payload["secret"] = secret
	}
	bodyBytes, _ := json.Marshal(payload)

	req, err := http.NewRequest("POST", webhookURL, bytes.NewReader(bodyBytes))
	if err != nil {
		return 0, err
	}
	req.Header.Set("Content-Type", "application/json")

	resp, err := svc.httpClient.Do(req)
	if err != nil {
		return 0, fmt.Errorf("webhook request failed: %w", err)
	}
	defer resp.Body.Close()
	respBody, _ := io.ReadAll(resp.Body)

	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return 0, fmt.Errorf("webhook returned status %d: %s", resp.StatusCode, string(respBody))
	}

	var parsed struct {
		Ok  bool   `json:"ok"`
		Row int    `json:"row"`
		Err string `json:"error"`
	}
	if err := json.Unmarshal(respBody, &parsed); err == nil {
		if parsed.Err != "" {
			return 0, fmt.Errorf("webhook error: %s", parsed.Err)
		}
		return parsed.Row, nil
	}
	return 0, nil
}
