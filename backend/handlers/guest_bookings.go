package handlers

import (
	"bytes"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"log"
	"math/big"
	"regexp"
	"strings"
	"time"

	"buddha-village/backend/models"
	"buddha-village/backend/services"
	"buddha-village/backend/store"
	"buddha-village/backend/ws"

	"github.com/gofiber/fiber/v2"
	"github.com/google/uuid"
)

const EditWindowDuration = 24 * time.Hour

type GuestBookingHandler struct {
	Store  *store.Store
	Hub    *ws.Hub
	Sheets *services.SheetsService
	Email  *services.EmailService
}

func NewGuestBookingHandler(s *store.Store, h *ws.Hub, sheets *services.SheetsService, email *services.EmailService) *GuestBookingHandler {
	return &GuestBookingHandler{
		Store:  s,
		Hub:    h,
		Sheets: sheets,
		Email:  email,
	}
}

func generateEditToken() (rawToken string, tokenHash string, err error) {
	buf := make([]byte, 32)
	if _, err := rand.Read(buf); err != nil {
		return "", "", err
	}
	rawToken = hex.EncodeToString(buf)
	sum := sha256.Sum256([]byte(rawToken))
	tokenHash = hex.EncodeToString(sum[:])
	return rawToken, tokenHash, nil
}

func hashEditToken(rawToken string) string {
	sum := sha256.Sum256([]byte(strings.TrimSpace(rawToken)))
	return hex.EncodeToString(sum[:])
}

func (h *GuestBookingHandler) generateUniqueBookingRef(now time.Time) string {
	const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
	ist := time.FixedZone("IST", 5*3600+30*60)
	datePart := now.In(ist).Format("20060102")

	for attempt := 0; attempt < 10; attempt++ {
		var sb strings.Builder
		for i := 0; i < 6; i++ {
			n, err := rand.Int(rand.Reader, big.NewInt(int64(len(alphabet))))
			if err != nil {
				sb.WriteByte('X')
				continue
			}
			sb.WriteByte(alphabet[n.Int64()])
		}
		ref := fmt.Sprintf("BV-%s-%s", datePart, sb.String())
		if !h.Store.BookingRefExists(ref) {
			return ref
		}
	}
	return fmt.Sprintf("BV-%s-%s", datePart, strings.ToUpper(uuid.New().String()[:6]))
}

var (
	whitespaceOrHyphenRe = regexp.MustCompile(`[\s\-]+`)
	aadhaarRe            = regexp.MustCompile(`^\d{12}$`)
	panRe                = regexp.MustCompile(`^[A-Z]{5}[0-9]{4}[A-Z]$`)
	passportIndianRe     = regexp.MustCompile(`^[A-Z][0-9]{7}$`)
	passportIntlRe       = regexp.MustCompile(`^[A-Z0-9]{8,9}$`)
	voterIDRe            = regexp.MustCompile(`^[A-Z]{3}[0-9]{7}$`)
	drivingLicenceRe     = regexp.MustCompile(`^[A-Z]{2}[0-9]{2}[A-Z0-9]{11,12}$`)
	digitsOnlyRe         = regexp.MustCompile(`^\d+$`)
)

func normalizeAndValidateGovID(govIDType, rawNumber string) (string, error) {
	cleaned := strings.ToUpper(whitespaceOrHyphenRe.ReplaceAllString(strings.TrimSpace(rawNumber), ""))
	if cleaned == "" {
		return "", fmt.Errorf("Government ID Number is required")
	}

	switch strings.TrimSpace(govIDType) {
	case "", "Aadhaar Card":
		if !aadhaarRe.MatchString(cleaned) {
			return "", fmt.Errorf("Aadhaar Card number must be exactly 12 digits")
		}
	case "PAN Card":
		if !panRe.MatchString(cleaned) {
			return "", fmt.Errorf("PAN Card must be 10 characters in format ABCDE1234F (5 letters, 4 digits, 1 letter)")
		}
	case "Passport":
		hasLetter := false
		digitCount := 0
		for _, ch := range cleaned {
			if ch >= 'A' && ch <= 'Z' {
				hasLetter = true
			} else if ch >= '0' && ch <= '9' {
				digitCount++
			}
		}
		if !(passportIndianRe.MatchString(cleaned) || (passportIntlRe.MatchString(cleaned) && hasLetter && digitCount >= 5)) {
			return "", fmt.Errorf("Passport number must be 8–9 alphanumeric characters (e.g. A1234567)")
		}
	case "Voter ID":
		if !voterIDRe.MatchString(cleaned) {
			return "", fmt.Errorf("Voter ID must be 10 characters (3 letters followed by 7 digits, e.g. ABC1234567)")
		}
	case "Driving Licence":
		if !drivingLicenceRe.MatchString(cleaned) {
			return "", fmt.Errorf("Driving Licence must be 15–16 alphanumeric characters starting with State & RTO code (e.g. KA0120201234567)")
		}
	default:
		if len(cleaned) < 6 || len(cleaned) > 20 {
			return "", fmt.Errorf("Please enter a valid Government ID number")
		}
	}

	return cleaned, nil
}

func validatePhoneInput(label, raw string) error {
	trimmed := strings.TrimSpace(raw)
	if trimmed == "" {
		return fmt.Errorf("%s is required", label)
	}
	compact := regexp.MustCompile(`[\s\-\(\)]+`).ReplaceAllString(trimmed, "")
	if strings.HasPrefix(compact, "+") {
		digits := compact[1:]
		if !digitsOnlyRe.MatchString(digits) || len(digits) < 8 || len(digits) > 15 {
			return fmt.Errorf("Please enter a valid %s", label)
		}
		if strings.HasPrefix(digits, "91") && len(digits) != 12 {
			return fmt.Errorf("%s with +91 must contain 10 digits after +91", label)
		}
		return nil
	}
	if !digitsOnlyRe.MatchString(compact) {
		return fmt.Errorf("%s must contain only digits (or start with +country code)", label)
	}
	if len(compact) == 10 {
		return nil
	}
	if len(compact) == 11 && strings.HasPrefix(compact, "0") {
		return nil
	}
	if len(compact) == 12 && strings.HasPrefix(compact, "91") {
		return nil
	}
	return fmt.Errorf("Please enter a valid 10-digit %s", label)
}

func validateGuestBookingPayload(req *models.GuestBookingPayload, expectedType string) error {
	bType := req.BookingType
	if expectedType != "" {
		bType = expectedType
	}
	if bType != "stay_celebration" && bType != "stay_only" {
		return fmt.Errorf("booking_type must be 'stay_celebration' or 'stay_only'")
	}

	if strings.TrimSpace(req.GuestName) == "" {
		return fmt.Errorf("Booking Name is required")
	}
	normalizedID, err := normalizeAndValidateGovID(req.GovIDType, req.GovIDNumber)
	if err != nil {
		return err
	}
	req.GovIDNumber = normalizedID

	if err := validatePhoneInput("WhatsApp Number", req.ContactNumber); err != nil {
		return err
	}
	if strings.TrimSpace(req.Email) == "" || !strings.Contains(req.Email, "@") {
		return fmt.Errorf("A valid Email ID is required")
	}
	if strings.TrimSpace(req.CheckInDate) == "" || strings.TrimSpace(req.CheckOutDate) == "" {
		return fmt.Errorf("Check-in and Check-out dates are required")
	}
	if req.CheckOutDate < req.CheckInDate {
		return fmt.Errorf("Check-out date cannot be earlier than Check-in date")
	}
	if req.AdultsCount < 1 {
		return fmt.Errorf("At least 1 adult is required")
	}
	if req.ChildrenCount < 0 {
		return fmt.Errorf("Children count cannot be negative")
	}
	if strings.TrimSpace(req.RoomCategory) == "" {
		return fmt.Errorf("Room Category is required")
	}
	if req.FoodPreference != "Veg" && req.FoodPreference != "Non-Veg" && req.FoodPreference != "Both" {
		return fmt.Errorf("Food Preference must be 'Veg', 'Non-Veg', or 'Both'")
	}
	if req.PaymentMode != "Cash" && req.PaymentMode != "UPI" {
		return fmt.Errorf("Mode of Payment must be 'Cash' or 'UPI'")
	}
	if err := validatePhoneInput("Emergency Contact Number", req.EmergencyContactNumber); err != nil {
		return err
	}

	if bType == "stay_celebration" {
		if strings.TrimSpace(req.CakeFlavour) == "" {
			return fmt.Errorf("Cake Flavour is required")
		}
		if strings.TrimSpace(req.NameOnCake) == "" {
			return fmt.Errorf("Name on the Cake is required")
		}
		if strings.TrimSpace(req.CelebrationDetails) == "" {
			return fmt.Errorf("Celebration Details are required")
		}
		if strings.TrimSpace(req.CelebrationDate) == "" || strings.TrimSpace(req.CelebrationTimeSlot) == "" {
			return fmt.Errorf("Celebration Date and Time Slot are required")
		}
		if req.CandlelightDinner != "Yes" && req.CandlelightDinner != "No" {
			return fmt.Errorf("Candlelight Dinner selection ('Yes' or 'No') is required")
		}
		if req.AdvanceAmount < 0 || req.BalanceAmount < 0 {
			return fmt.Errorf("Advance and Balance amounts cannot be negative")
		}
		if strings.TrimSpace(req.MobilePhotoVideo) == "" {
			return fmt.Errorf("Mobile Photo and Video preference is required")
		}
	}

	if !req.TermsAccepted {
		return fmt.Errorf("You must read and accept the Buddha Village Terms & Conditions before submitting")
	}
	if strings.TrimSpace(req.GuestSignatureData) == "" || !strings.HasPrefix(req.GuestSignatureData, "data:image/") {
		return fmt.Errorf("Valid digital signature is required before submitting")
	}

	return nil
}

// CreateGuestBooking handles POST /api/v1/resorts/:id/guest-bookings
func (h *GuestBookingHandler) CreateGuestBooking(c *fiber.Ctx) error {
	resortID := c.Params("id")

	var req models.GuestBookingPayload
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "Invalid request payload",
		})
	}

	if err := validateGuestBookingPayload(&req, ""); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": err.Error(),
		})
	}

	rawToken, tokenHash, err := generateEditToken()
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": "Failed to generate secure editing token",
		})
	}

	now := time.Now()
	bookingRef := h.generateUniqueBookingRef(now)

	ipAddress := c.Get("X-Forwarded-For")
	if ipAddress == "" {
		ipAddress = c.IP()
	}
	userAgent := c.Get("User-Agent")

	tcVersion := strings.TrimSpace(req.TCVersion)
	if tcVersion == "" {
		tcVersion = "v1.0"
	}
	formVersion := strings.TrimSpace(req.FormVersion)
	if formVersion == "" {
		if req.BookingType == "stay_celebration" {
			formVersion = "form1-stay-celebration-v1.0"
		} else {
			formVersion = "form2-stay-only-v1.0"
		}
	}
	govIDType := strings.TrimSpace(req.GovIDType)
	if govIDType == "" {
		govIDType = "Aadhaar Card"
	}

	portalOrigin := strings.TrimRight(strings.TrimSpace(req.GuestPortalOrigin), "/")
	if portalOrigin == "" {
		portalOrigin = strings.TrimRight(strings.TrimSpace(c.Get("Origin")), "/")
	}
	if portalOrigin == "" {
		portalOrigin = "https://master-2.d2445lotdqxfrk.amplifyapp.com"
	}

	booking := models.GuestBookingSubmission{
		ID:                     uuid.New().String(),
		ResortID:               resortID,
		BookingRef:             bookingRef,
		BookingType:            req.BookingType,
		EditTokenHash:          tokenHash,
		EditToken:              rawToken,
		GuestPortalOrigin:      portalOrigin,
		EventID:                strings.TrimSpace(req.EventID),
		EventTitle:             strings.TrimSpace(req.EventTitle),
		EventAnswers:           req.EventAnswers,
		GuestName:              strings.TrimSpace(req.GuestName),
		GovIDType:              govIDType,
		GovIDNumber:            strings.TrimSpace(req.GovIDNumber),
		GovIDImage:             req.GovIDImage,
		ContactNumber:          strings.TrimSpace(req.ContactNumber),
		Email:                  strings.TrimSpace(req.Email),
		CheckInDate:            strings.TrimSpace(req.CheckInDate),
		CheckOutDate:           strings.TrimSpace(req.CheckOutDate),
		AdultsCount:            req.AdultsCount,
		ChildrenCount:          req.ChildrenCount,
		RoomCategory:           strings.TrimSpace(req.RoomCategory),
		RoomNames:              req.RoomNames,
		FoodPreference:         req.FoodPreference,
		SpecialRequests:        strings.TrimSpace(req.SpecialRequests),
		PaymentMode:            req.PaymentMode,
		EmergencyContactNumber: strings.TrimSpace(req.EmergencyContactNumber),
		TermsAccepted:          true,
		TCVersion:              tcVersion,
		FormVersion:            formVersion,
		GuestSignatureData:     req.GuestSignatureData,
		AgreedAt:               now,
		IPAddress:              ipAddress,
		UserAgent:              userAgent,
		SubmittedAt:            now,
		EditableUntil:          now.Add(EditWindowDuration),
		LastModifiedAt:         now,
		EditCount:              0,
		SheetsSyncStatus:       "pending",
	}

	if req.BookingType == "stay_celebration" {
		booking.CakeFlavour = strings.TrimSpace(req.CakeFlavour)
		booking.NameOnCake = strings.TrimSpace(req.NameOnCake)
		booking.CelebrationVenue = strings.TrimSpace(req.CelebrationVenue)
		booking.CelebrationDetails = strings.TrimSpace(req.CelebrationDetails)
		booking.CelebrationDate = strings.TrimSpace(req.CelebrationDate)
		booking.CelebrationTimeSlot = strings.TrimSpace(req.CelebrationTimeSlot)
		booking.CandlelightDinner = req.CandlelightDinner
		booking.AdvanceAmount = req.AdvanceAmount
		booking.BalanceAmount = req.BalanceAmount
		booking.MobilePhotoVideo = strings.TrimSpace(req.MobilePhotoVideo)
	}

	if err := h.Store.CreateGuestBooking(&booking); err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": "Failed to save booking submission: " + err.Error(),
		})
	}

	// Synchronise with Google Sheets (never fails the primary database write)
	_ = h.Sheets.SyncBooking(&booking)

	// Broadcast to Staff Dashboard via WebSocket (omit heavy gov_id_image & private edit_token on public WS)
	wsCopy := booking
	wsCopy.GovIDImage = ""
	wsCopy.EditToken = ""
	payload, _ := json.Marshal(wsCopy)
	event := models.WSEvent{
		Type:      "new_guest_booking",
		Payload:   payload,
		ResortID:  resortID,
		Timestamp: time.Now(),
	}
	eventJSON, _ := json.Marshal(event)
	h.Hub.Broadcast(resortID, eventJSON)

	return c.Status(fiber.StatusCreated).JSON(fiber.Map{
		"booking_ref":        booking.BookingRef,
		"booking_type":       booking.BookingType,
		"edit_token":         rawToken,
		"submitted_at":       booking.SubmittedAt,
		"editable_until":     booking.EditableUntil,
		"sheets_sync_status": booking.SheetsSyncStatus,
		"booking":            wsCopy,
	})
}

// GetGuestBookingForEdit handles GET /api/v1/resorts/:id/guest-bookings/edit/:token
func (h *GuestBookingHandler) GetGuestBookingForEdit(c *fiber.Ctx) error {
	resortID := c.Params("id")
	rawToken := c.Params("token")
	if len(strings.TrimSpace(rawToken)) < 32 {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{
			"error": "Invalid or unrecognized booking edit link",
		})
	}

	booking, err := h.Store.GetGuestBookingByTokenHash(resortID, hashEditToken(rawToken))
	if err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{
			"error": "Booking record not found for this link",
		})
	}

	deadline := booking.SubmittedAt.Add(EditWindowDuration)
	now := time.Now()
	canEdit := now.Before(deadline)
	remainingSeconds := int64(0)
	if canEdit {
		remainingSeconds = int64(deadline.Sub(now).Seconds())
	} else {
		// Once the 24-hour window expires, mask sensitive ID fields and block editing
		booking.GovIDImage = ""
		if len(booking.GovIDNumber) > 4 {
			booking.GovIDNumber = "XXXX-" + booking.GovIDNumber[len(booking.GovIDNumber)-4:]
		}
	}
	booking.EditToken = ""

	return c.JSON(fiber.Map{
		"can_edit":          canEdit,
		"expired":           !canEdit,
		"submitted_at":      booking.SubmittedAt,
		"editable_until":    deadline,
		"last_modified_at":  booking.LastModifiedAt,
		"remaining_seconds": remainingSeconds,
		"booking":           booking,
	})
}

// UpdateGuestBookingByToken handles PUT /api/v1/resorts/:id/guest-bookings/edit/:token
func (h *GuestBookingHandler) UpdateGuestBookingByToken(c *fiber.Ctx) error {
	resortID := c.Params("id")
	rawToken := c.Params("token")
	if len(strings.TrimSpace(rawToken)) < 32 {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{
			"error": "Invalid booking edit token",
		})
	}

	booking, err := h.Store.GetGuestBookingByTokenHash(resortID, hashEditToken(rawToken))
	if err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{
			"error": "Booking record not found",
		})
	}

	// STRICT BACKEND ENFORCEMENT of 24-hour edit window from original submission timestamp
	deadline := booking.SubmittedAt.Add(EditWindowDuration)
	now := time.Now()
	if !now.Before(deadline) {
		return c.Status(fiber.StatusForbidden).JSON(fiber.Map{
			"error":          "The 24-hour editing window for this booking has expired. Please contact Buddha Village staff for assistance.",
			"expired":        true,
			"submitted_at":   booking.SubmittedAt,
			"editable_until": deadline,
		})
	}

	var req models.GuestBookingPayload
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "Invalid request payload",
		})
	}

	if err := validateGuestBookingPayload(&req, booking.BookingType); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": err.Error(),
		})
	}

	ipAddress := c.Get("X-Forwarded-For")
	if ipAddress == "" {
		ipAddress = c.IP()
	}

	// Preserve original SubmittedAt & EditableUntil, update editable fields & LastModifiedAt
	booking.GuestName = strings.TrimSpace(req.GuestName)
	if strings.TrimSpace(req.GovIDType) != "" {
		booking.GovIDType = strings.TrimSpace(req.GovIDType)
	}
	booking.GovIDNumber = strings.TrimSpace(req.GovIDNumber)
	if strings.TrimSpace(req.GovIDImage) != "" {
		booking.GovIDImage = req.GovIDImage
	}
	booking.ContactNumber = strings.TrimSpace(req.ContactNumber)
	booking.Email = strings.TrimSpace(req.Email)
	booking.CheckInDate = strings.TrimSpace(req.CheckInDate)
	booking.CheckOutDate = strings.TrimSpace(req.CheckOutDate)
	booking.AdultsCount = req.AdultsCount
	booking.ChildrenCount = req.ChildrenCount
	booking.RoomCategory = strings.TrimSpace(req.RoomCategory)
	booking.RoomNames = req.RoomNames
	booking.FoodPreference = req.FoodPreference
	booking.SpecialRequests = strings.TrimSpace(req.SpecialRequests)
	booking.PaymentMode = req.PaymentMode
	booking.EmergencyContactNumber = strings.TrimSpace(req.EmergencyContactNumber)
	if strings.TrimSpace(req.EventID) != "" || len(req.EventAnswers) > 0 {
		booking.EventID = strings.TrimSpace(req.EventID)
		booking.EventTitle = strings.TrimSpace(req.EventTitle)
		booking.EventAnswers = req.EventAnswers
	}

	if booking.BookingType == "stay_celebration" {
		booking.CakeFlavour = strings.TrimSpace(req.CakeFlavour)
		booking.NameOnCake = strings.TrimSpace(req.NameOnCake)
		booking.CelebrationVenue = strings.TrimSpace(req.CelebrationVenue)
		booking.CelebrationDetails = strings.TrimSpace(req.CelebrationDetails)
		booking.CelebrationDate = strings.TrimSpace(req.CelebrationDate)
		booking.CelebrationTimeSlot = strings.TrimSpace(req.CelebrationTimeSlot)
		booking.CandlelightDinner = req.CandlelightDinner
		booking.AdvanceAmount = req.AdvanceAmount
		booking.BalanceAmount = req.BalanceAmount
		booking.MobilePhotoVideo = strings.TrimSpace(req.MobilePhotoVideo)
	}

	booking.TermsAccepted = true
	if strings.TrimSpace(req.TCVersion) != "" {
		booking.TCVersion = strings.TrimSpace(req.TCVersion)
	}
	booking.GuestSignatureData = req.GuestSignatureData
	booking.AgreedAt = now
	booking.IPAddress = ipAddress
	booking.UserAgent = c.Get("User-Agent")
	booking.LastModifiedAt = now
	booking.EditCount += 1

	if err := h.Store.SaveGuestBooking(booking); err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": "Failed to update booking: " + err.Error(),
		})
	}

	// Update existing Google Sheets row in-place
	_ = h.Sheets.SyncBooking(booking)

	wsCopy := *booking
	wsCopy.GovIDImage = ""
	wsCopy.EditToken = ""
	payload, _ := json.Marshal(wsCopy)
	event := models.WSEvent{
		Type:      "updated_guest_booking",
		Payload:   payload,
		ResortID:  resortID,
		Timestamp: time.Now(),
	}
	eventJSON, _ := json.Marshal(event)
	h.Hub.Broadcast(resortID, eventJSON)

	return c.JSON(fiber.Map{
		"message":            "Booking updated successfully",
		"booking_ref":        booking.BookingRef,
		"submitted_at":       booking.SubmittedAt,
		"last_modified_at":   booking.LastModifiedAt,
		"editable_until":     deadline,
		"sheets_sync_status": booking.SheetsSyncStatus,
		"booking":            wsCopy,
	})
}

// GetGuestBookings handles GET /api/v1/resorts/:id/guest-bookings (Staff Protected)
func (h *GuestBookingHandler) GetGuestBookings(c *fiber.Ctx) error {
	resortID := c.Params("id")
	bookingType := c.Query("booking_type")

	bookings, err := h.Store.GetGuestBookings(resortID, bookingType)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": "Failed to fetch guest bookings",
		})
	}
	if bookings == nil {
		bookings = []models.GuestBookingSubmission{}
	}
	for i := range bookings {
		if bookings[i].EditToken == "" {
			if rawTok, tokHash, genErr := generateEditToken(); genErr == nil {
				bookings[i].EditToken = rawTok
				bookings[i].EditTokenHash = tokHash
				_ = h.Store.UpdateGuestBookingEditToken(bookings[i].ID, rawTok, tokHash)
			}
		}
	}
	return c.JSON(bookings)
}

// GetGuestBookingDetail handles GET /api/v1/resorts/:id/guest-bookings/:booking_id (Staff Protected)
func (h *GuestBookingHandler) GetGuestBookingDetail(c *fiber.Ctx) error {
	resortID := c.Params("id")
	bookingID := c.Params("booking_id")

	booking, err := h.Store.GetGuestBookingByID(resortID, bookingID)
	if err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{
			"error": "Booking not found",
		})
	}
	if booking.EditToken == "" {
		if rawTok, tokHash, genErr := generateEditToken(); genErr == nil {
			booking.EditToken = rawTok
			booking.EditTokenHash = tokHash
			_ = h.Store.UpdateGuestBookingEditToken(booking.ID, rawTok, tokHash)
		}
	}
	return c.JSON(booking)
}

// StaffSignGuestBooking handles POST /api/v1/resorts/:id/guest-bookings/:booking_id/staff-sign (Staff Protected)
func (h *GuestBookingHandler) StaffSignGuestBooking(c *fiber.Ctx) error {
	resortID := c.Params("id")
	bookingID := c.Params("booking_id")

	var req models.StaffSignBookingRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "Invalid request payload",
		})
	}

	if strings.TrimSpace(req.StaffName) == "" {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "Staff name is required",
		})
	}
	if strings.TrimSpace(req.StaffDeclarationText) == "" {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "Staff declaration text is required",
		})
	}
	if strings.TrimSpace(req.StaffSignatureData) == "" || !strings.HasPrefix(req.StaffSignatureData, "data:image/") {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "Valid staff digital signature is required",
		})
	}

	staffUsername := ""
	if u, ok := c.Locals("username").(string); ok {
		staffUsername = u
	}

	now := time.Now()
	updated, err := h.Store.UpdateGuestBookingStaffSignature(
		resortID,
		bookingID,
		strings.TrimSpace(req.StaffName),
		staffUsername,
		strings.TrimSpace(req.StaffDeclarationText),
		req.StaffSignatureData,
		now,
	)
	if err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{
			"error": err.Error(),
		})
	}

	// Update existing Google Sheets row with staff signature info
	_ = h.Sheets.SyncBooking(updated)

	wsCopy := *updated
	wsCopy.GovIDImage = ""
	wsCopy.EditToken = ""
	payload, _ := json.Marshal(wsCopy)
	event := models.WSEvent{
		Type:      "staff_signed_guest_booking",
		Payload:   payload,
		ResortID:  resortID,
		Timestamp: now,
	}
	eventJSON, _ := json.Marshal(event)
	h.Hub.Broadcast(resortID, eventJSON)

	return c.JSON(updated)
}

// RetrySheetsSync handles POST /api/v1/resorts/:id/guest-bookings/:booking_id/retry-sync (Staff Protected)
func (h *GuestBookingHandler) RetrySheetsSync(c *fiber.Ctx) error {
	resortID := c.Params("id")
	bookingID := c.Params("booking_id")

	booking, err := h.Store.GetGuestBookingByID(resortID, bookingID)
	if err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{
			"error": "Booking not found",
		})
	}

	syncErr := h.Sheets.SyncBooking(booking)
	if syncErr != nil {
		return c.Status(fiber.StatusOK).JSON(fiber.Map{
			"synced":             false,
			"sheets_configured":  h.Sheets.IsConfigured(),
			"sheets_sync_status": booking.SheetsSyncStatus,
			"error":              syncErr.Error(),
			"booking":            booking,
		})
	}

	return c.JSON(fiber.Map{
		"synced":             true,
		"sheets_configured":  h.Sheets.IsConfigured(),
		"sheets_sync_status": booking.SheetsSyncStatus,
		"booking":            booking,
	})
}

// RetryAllSheetsSync handles POST /api/v1/resorts/:id/guest-bookings/retry-sync-all (Staff Protected)
func (h *GuestBookingHandler) RetryAllSheetsSync(c *fiber.Ctx) error {
	resortID := c.Params("id")
	unsynced := h.Store.GetUnsyncedGuestBookings(resortID, 100)

	syncedCount := 0
	var lastErr string
	for i := range unsynced {
		if err := h.Sheets.SyncBooking(&unsynced[i]); err != nil {
			lastErr = err.Error()
		} else {
			syncedCount++
		}
	}

	return c.JSON(fiber.Map{
		"attempted":         len(unsynced),
		"synced":            syncedCount,
		"sheets_configured": h.Sheets.IsConfigured(),
		"mode":              h.Sheets.ConfigurationMode(),
		"last_error":        lastErr,
	})
}

// GetSheetsSyncStatus handles GET /api/v1/resorts/:id/guest-bookings-sync-status (Staff Protected)
func (h *GuestBookingHandler) GetSheetsSyncStatus(c *fiber.Ctx) error {
	resortID := c.Params("id")
	synced, pending, failed := h.Store.GetSheetsSyncStats(resortID)

	return c.JSON(fiber.Map{
		"configured":    h.Sheets.IsConfigured(),
		"mode":          h.Sheets.ConfigurationMode(),
		"synced_count":  synced,
		"pending_count": pending,
		"failed_count":  failed,
	})
}

func decodePDFBase64(input string) ([]byte, error) {
	trimmed := strings.TrimSpace(input)
	if trimmed == "" {
		return nil, fmt.Errorf("pdf_base64 is required")
	}
	if idx := strings.Index(trimmed, "base64,"); idx != -1 {
		trimmed = trimmed[idx+7:]
	}
	pdfBytes, err := base64.StdEncoding.DecodeString(trimmed)
	if err != nil {
		return nil, fmt.Errorf("invalid base64 PDF data")
	}
	if !bytes.HasPrefix(pdfBytes, []byte("%PDF-")) {
		return nil, fmt.Errorf("invalid PDF header")
	}
	if len(pdfBytes) > 20*1024*1024 {
		return nil, fmt.Errorf("PDF attachment exceeds 20 MB limit")
	}
	return pdfBytes, nil
}

// SendGuestBookingPDFByToken handles POST /api/v1/resorts/:id/guest-bookings/edit/:token/send-pdf-email
// Public (guarded by unguessable 256-bit edit_token) — called in the background immediately after guest hits Submit.
func (h *GuestBookingHandler) SendGuestBookingPDFByToken(c *fiber.Ctx) error {
	resortID := c.Params("id")
	rawToken := strings.TrimSpace(c.Params("token"))
	if len(rawToken) < 32 {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "Invalid booking token"})
	}

	booking, err := h.Store.GetGuestBookingByTokenHash(resortID, hashEditToken(rawToken))
	if err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "Booking not found"})
	}

	var req struct {
		PDFBase64 string `json:"pdf_base64"`
		Filename  string `json:"filename"`
		IsUpdate  bool   `json:"is_update"`
	}
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Invalid request payload"})
	}

	pdfBytes, err := decodePDFBase64(req.PDFBase64)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": err.Error()})
	}

	origin := strings.TrimRight(booking.GuestPortalOrigin, "/")
	if origin == "" {
		origin = strings.TrimRight(strings.TrimSpace(c.Get("Origin")), "/")
	}
	if origin == "" {
		origin = "https://master-2.d2445lotdqxfrk.amplifyapp.com"
	}
	editLink := fmt.Sprintf("%s/edit/%s", origin, rawToken)

	kind := "guest_submission"
	if req.IsUpdate {
		kind = "guest_update"
	}

	if err := h.Email.SendBookingPDFEmail(booking, pdfBytes, req.Filename, editLink, kind); err != nil {
		log.Printf("[Email] Failed sending guest PDF for %s to %s: %v", booking.BookingRef, booking.Email, err)
		return c.Status(fiber.StatusBadGateway).JSON(fiber.Map{
			"sent":  false,
			"error": err.Error(),
		})
	}

	log.Printf("[Email] Sent %s PDF for %s to %s", kind, booking.BookingRef, booking.Email)
	return c.JSON(fiber.Map{
		"sent":  true,
		"email": booking.Email,
	})
}

// StaffSendBookingPDFEmail handles POST /api/v1/resorts/:id/guest-bookings/:booking_id/send-email (Staff Protected)
func (h *GuestBookingHandler) StaffSendBookingPDFEmail(c *fiber.Ctx) error {
	resortID := c.Params("id")
	bookingID := c.Params("booking_id")

	booking, err := h.Store.GetGuestBookingByID(resortID, bookingID)
	if err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "Booking not found"})
	}

	if booking.EditToken == "" {
		if rawTok, tokHash, genErr := generateEditToken(); genErr == nil {
			booking.EditToken = rawTok
			booking.EditTokenHash = tokHash
			_ = h.Store.UpdateGuestBookingEditToken(booking.ID, rawTok, tokHash)
		}
	}

	var req struct {
		PDFBase64 string `json:"pdf_base64"`
		Filename  string `json:"filename"`
	}
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Invalid request payload"})
	}

	pdfBytes, err := decodePDFBase64(req.PDFBase64)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": err.Error()})
	}

	origin := strings.TrimRight(booking.GuestPortalOrigin, "/")
	if origin == "" {
		origin = "https://master-2.d2445lotdqxfrk.amplifyapp.com"
	}
	editLink := ""
	if booking.EditToken != "" {
		editLink = fmt.Sprintf("%s/edit/%s", origin, booking.EditToken)
	}

	if err := h.Email.SendBookingPDFEmail(booking, pdfBytes, req.Filename, editLink, "staff_confirmed"); err != nil {
		log.Printf("[Email] Staff email failed for %s to %s: %v", booking.BookingRef, booking.Email, err)
		return c.Status(fiber.StatusBadGateway).JSON(fiber.Map{
			"sent":  false,
			"error": err.Error(),
		})
	}

	log.Printf("[Email] Staff sent confirmed PDF for %s to %s", booking.BookingRef, booking.Email)
	return c.JSON(fiber.Map{
		"sent":  true,
		"email": booking.Email,
	})
}
