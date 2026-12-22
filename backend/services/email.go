package services

import (
	"bytes"
	"crypto/rand"
	"crypto/tls"
	"encoding/base64"
	"encoding/hex"
	"fmt"
	"html"
	"mime"
	"net/smtp"
	"os"
	"strings"
	"time"

	"buddha-village/backend/models"
)

type EmailService struct{}

func NewEmailService() *EmailService {
	return &EmailService{}
}

func (e *EmailService) IsConfigured() bool {
	return strings.TrimSpace(os.Getenv("SMTP_EMAIL")) != "" &&
		strings.TrimSpace(os.Getenv("SMTP_APP_PASSWORD")) != ""
}

func randomBoundary(prefix string) string {
	b := make([]byte, 12)
	_, _ = rand.Read(b)
	return fmt.Sprintf("_%s_%s_", prefix, hex.EncodeToString(b))
}

func wrapBase64Lines(encoded string) string {
	const lineLen = 76
	var sb strings.Builder
	sb.Grow(len(encoded) + (len(encoded)/lineLen)*2 + 4)
	for i := 0; i < len(encoded); i += lineLen {
		end := i + lineLen
		if end > len(encoded) {
			end = len(encoded)
		}
		sb.WriteString(encoded[i:end])
		sb.WriteString("\r\n")
	}
	return sb.String()
}

// SendBookingPDFEmail sends a branded confirmation email with the generated Booking PDF attached.
// kind: "guest_submission" | "guest_update" | "staff_confirmed"
func (e *EmailService) SendBookingPDFEmail(
	booking *models.GuestBookingSubmission,
	pdfBytes []byte,
	pdfFilename string,
	editLink string,
	kind string,
) error {
	smtpHost := strings.TrimSpace(os.Getenv("SMTP_HOST"))
	if smtpHost == "" {
		smtpHost = "smtp.gmail.com"
	}
	smtpPort := strings.TrimSpace(os.Getenv("SMTP_PORT"))
	if smtpPort == "" {
		smtpPort = "587"
	}
	smtpEmail := strings.TrimSpace(os.Getenv("SMTP_EMAIL"))
	smtpPass := strings.ReplaceAll(strings.TrimSpace(os.Getenv("SMTP_APP_PASSWORD")), " ", "")

	if smtpEmail == "" || smtpPass == "" {
		return fmt.Errorf("SMTP email credentials are not configured on server")
	}

	recipient := strings.TrimSpace(booking.Email)
	if recipient == "" || !strings.Contains(recipient, "@") {
		return fmt.Errorf("booking does not have a valid guest email address")
	}

	typeLabel := "Stay Booking Details"
	if booking.BookingType == "stay_celebration" {
		typeLabel = "Guest Stay & Celebration Booking"
	}

	roomsLine := booking.RoomCategory
	if len(booking.RoomNames) > 0 {
		roomsLine = fmt.Sprintf("%s (%s)", booking.RoomCategory, strings.Join(booking.RoomNames, ", "))
	}
	paxLine := fmt.Sprintf("%d Adult(s), %d Child(ren)", booking.AdultsCount, booking.ChildrenCount)

	eventPlainLines := ""
	eventHTMLRows := ""
	if booking.EventTitle != "" {
		eventPlainLines += fmt.Sprintf("• Festive / Event Campaign: %s\n", booking.EventTitle)
		eventHTMLRows += fmt.Sprintf(`<tr><td style="padding:5px 0; color:#FFCB2B;">Special Event</td><td style="padding:5px 0; text-align:right; color:#FFCB2B; font-weight:600;">%s</td></tr>`, html.EscapeString(booking.EventTitle))
	}
	for _, ans := range booking.EventAnswers {
		if strings.TrimSpace(ans.Answer) != "" {
			eventPlainLines += fmt.Sprintf("• %s: %s\n", ans.Label, ans.Answer)
			eventHTMLRows += fmt.Sprintf(`<tr><td style="padding:5px 0; color:#9E9E9E;">%s</td><td style="padding:5px 0; text-align:right;">%s</td></tr>`, html.EscapeString(ans.Label), html.EscapeString(ans.Answer))
		}
	}

	var subject, statusLinePlain, statusLineHTML string
	switch kind {
	case "staff_confirmed":
		subject = fmt.Sprintf("Buddha Village Resort — Confirmed Booking Details (%s)", booking.BookingRef)
		statusLinePlain = fmt.Sprintf("Your %s has been verified and counter-signed by our team.", typeLabel)
		statusLineHTML = fmt.Sprintf("Your <strong>%s</strong> has been verified and counter-signed by our team.", html.EscapeString(typeLabel))
	case "guest_update":
		subject = fmt.Sprintf("Buddha Village Resort — Updated Booking Details (%s)", booking.BookingRef)
		statusLinePlain = fmt.Sprintf("Your updated %s and signed declaration have been recorded.", typeLabel)
		statusLineHTML = fmt.Sprintf("Your updated <strong>%s</strong> and signed declaration have been recorded.", html.EscapeString(typeLabel))
	default:
		subject = fmt.Sprintf("Buddha Village Resort — Booking Submission Copy (%s)", booking.BookingRef)
		statusLinePlain = fmt.Sprintf("We have received your %s and signed declaration.", typeLabel)
		statusLineHTML = fmt.Sprintf("We have received your <strong>%s</strong> and signed declaration.", html.EscapeString(typeLabel))
	}

	editPlain := ""
	editHTML := ""
	if editLink != "" {
		editPlain = fmt.Sprintf("\nYou can also view your submitted form and edit your details within 24 hours of submission using this link:\n%s\n", editLink)
		editHTML = fmt.Sprintf(`
          <div style="margin: 22px 0; padding: 16px 18px; background: #141414; border: 1px solid #333333; border-radius: 12px;">
            <p style="margin: 0 0 12px; color: #CCCCCC; font-size: 13px; line-height: 1.6;">
              You can view your submitted form and edit your details within <strong>24 hours</strong> of submission using your private link below:
            </p>
            <div style="text-align: center; margin: 14px 0;">
              <a href="%s" style="display: inline-block; background: #FFCB2B; color: #030303; text-decoration: none; font-weight: 700; font-size: 12px; letter-spacing: 0.08em; text-transform: uppercase; padding: 11px 22px; border-radius: 8px;">
                View / Edit Submitted Form (24h Window)
              </a>
            </div>
            <p style="margin: 8px 0 0; color: #888888; font-size: 11px; word-break: break-all;">%s</p>
          </div>`, html.EscapeString(editLink), html.EscapeString(editLink))
	}

	plainBody := fmt.Sprintf(`Namaste %s,

Thank you for choosing Buddha Village Resort, Chikaballapur. We are delighted to host you!

%s Here is a summary of your booking:

• Booking Reference: %s
• Booking Type: %s
• Check-In Date: %s
• Check-Out Date: %s
• Room Category: %s
• Guests: %s
• Food Preference: %s
%s%s
Please find your Buddha Village booking PDF attached to this email for your records.

If you need any assistance before your arrival, please feel free to reply to this email or reach out to us on WhatsApp.

Warm regards,
Team Buddha Village Resort
Chikaballapur
Love · Live · Live
`,
		booking.GuestName,
		statusLinePlain,
		booking.BookingRef,
		typeLabel,
		booking.CheckInDate,
		booking.CheckOutDate,
		roomsLine,
		paxLine,
		booking.FoodPreference,
		eventPlainLines,
		editPlain,
	)

	htmlBody := fmt.Sprintf(`<!DOCTYPE html>
<html>
<body style="margin:0; padding:16px; background:#050505; font-family:'Helvetica Neue', Arial, sans-serif; color:#FFFFFF;">
  <div style="max-width:600px; margin:0 auto; background:#0D0D0D; border:1px solid #2A2A2A; border-radius:16px; overflow:hidden;">
    <div style="padding:24px 28px; background:#141414; border-bottom:2px solid #DFA918;">
      <div style="color:#FFCB2B; font-size:11px; letter-spacing:0.2em; text-transform:uppercase; font-weight:700;">Buddha Village Resort · Chikaballapur</div>
      <h1 style="margin:6px 0 0; color:#FFFFFF; font-size:20px; font-weight:600;">Booking Confirmation &amp; PDF Copy</h1>
    </div>
    <div style="padding:26px 28px;">
      <p style="margin:0 0 12px; color:#F0F0F0; font-size:15px;">Namaste <strong>%s</strong>,</p>
      <p style="margin:0 0 16px; color:#BDBDBD; font-size:14px; line-height:1.6;">
        Thank you for choosing Buddha Village Resort, Chikaballapur. We are delighted to host you! %s
      </p>

      <div style="background:#181818; border:1px solid rgba(255, 203, 43, 0.28); border-radius:12px; padding:16px 18px; margin:18px 0;">
        <table style="width:100%%; border-collapse:collapse; font-size:13px; color:#E0E0E0;">
          <tr><td style="padding:5px 0; color:#9E9E9E;">Booking Reference</td><td style="padding:5px 0; text-align:right; font-family:monospace; font-size:14px; font-weight:700; color:#FFCB2B;">%s</td></tr>
          <tr><td style="padding:5px 0; color:#9E9E9E;">Booking Type</td><td style="padding:5px 0; text-align:right;">%s</td></tr>
          <tr><td style="padding:5px 0; color:#9E9E9E;">Check-In Date</td><td style="padding:5px 0; text-align:right;">%s</td></tr>
          <tr><td style="padding:5px 0; color:#9E9E9E;">Check-Out Date</td><td style="padding:5px 0; text-align:right;">%s</td></tr>
          <tr><td style="padding:5px 0; color:#9E9E9E;">Room Category</td><td style="padding:5px 0; text-align:right;">%s</td></tr>
          <tr><td style="padding:5px 0; color:#9E9E9E;">Guests</td><td style="padding:5px 0; text-align:right;">%s</td></tr>
          <tr><td style="padding:5px 0; color:#9E9E9E;">Food Preference</td><td style="padding:5px 0; text-align:right;">%s</td></tr>
          %s
        </table>
      </div>

      %s

      <p style="margin:18px 0 12px; color:#D5D5D5; font-size:13.5px; line-height:1.6;">
        📎 <strong>Your signed Buddha Village booking PDF is attached to this email</strong> for your records.
      </p>
      <p style="margin:0; color:#9E9E9E; font-size:12.5px; line-height:1.6;">
        If you need any assistance before your arrival, please feel free to reply to this email or reach out to us on WhatsApp.
      </p>

      <div style="margin-top:26px; padding-top:16px; border-top:1px solid #262626; color:#9E9E9E; font-size:12px;">
        Warm regards,<br/>
        <strong style="color:#FFFFFF;">Team Buddha Village Resort</strong><br/>
        Chikaballapur · <span style="color:#FFCB2B;">Love · Live · Live</span>
      </div>
    </div>
  </div>
</body>
</html>`,
		html.EscapeString(booking.GuestName),
		statusLineHTML,
		html.EscapeString(booking.BookingRef),
		html.EscapeString(typeLabel),
		html.EscapeString(booking.CheckInDate),
		html.EscapeString(booking.CheckOutDate),
		html.EscapeString(roomsLine),
		html.EscapeString(paxLine),
		html.EscapeString(booking.FoodPreference),
		eventHTMLRows,
		editHTML,
	)

	if strings.TrimSpace(pdfFilename) == "" {
		safeGuest := strings.ReplaceAll(strings.TrimSpace(booking.GuestName), " ", "_")
		pdfFilename = fmt.Sprintf("BuddhaVillage_%s_%s.pdf", booking.BookingRef, safeGuest)
	}

	mixedBoundary := randomBoundary("MIXED")
	altBoundary := randomBoundary("ALT")

	var msg bytes.Buffer
	encodedSubject := mime.QEncoding.Encode("utf-8", subject)
	msg.WriteString(fmt.Sprintf("From: Buddha Village Resort <%s>\r\n", smtpEmail))
	msg.WriteString(fmt.Sprintf("Reply-To: %s\r\n", smtpEmail))
	msg.WriteString(fmt.Sprintf("To: %s\r\n", recipient))
	msg.WriteString(fmt.Sprintf("Subject: %s\r\n", encodedSubject))
	msg.WriteString(fmt.Sprintf("Date: %s\r\n", time.Now().Format(time.RFC1123Z)))
	msg.WriteString("MIME-Version: 1.0\r\n")
	msg.WriteString(fmt.Sprintf("Content-Type: multipart/mixed; boundary=%q\r\n\r\n", mixedBoundary))

	// Alternative part (Text + HTML)
	msg.WriteString(fmt.Sprintf("--%s\r\n", mixedBoundary))
	msg.WriteString(fmt.Sprintf("Content-Type: multipart/alternative; boundary=%q\r\n\r\n", altBoundary))

	// Plain text
	msg.WriteString(fmt.Sprintf("--%s\r\n", altBoundary))
	msg.WriteString("Content-Type: text/plain; charset=\"UTF-8\"\r\n")
	msg.WriteString("Content-Transfer-Encoding: base64\r\n\r\n")
	msg.WriteString(wrapBase64Lines(base64.StdEncoding.EncodeToString([]byte(plainBody))))
	msg.WriteString("\r\n")

	// HTML
	msg.WriteString(fmt.Sprintf("--%s\r\n", altBoundary))
	msg.WriteString("Content-Type: text/html; charset=\"UTF-8\"\r\n")
	msg.WriteString("Content-Transfer-Encoding: base64\r\n\r\n")
	msg.WriteString(wrapBase64Lines(base64.StdEncoding.EncodeToString([]byte(htmlBody))))
	msg.WriteString("\r\n")

	msg.WriteString(fmt.Sprintf("--%s--\r\n", altBoundary))

	// PDF Attachment
	if len(pdfBytes) > 0 {
		msg.WriteString(fmt.Sprintf("--%s\r\n", mixedBoundary))
		msg.WriteString(fmt.Sprintf("Content-Type: application/pdf; name=%q\r\n", pdfFilename))
		msg.WriteString("Content-Transfer-Encoding: base64\r\n")
		msg.WriteString(fmt.Sprintf("Content-Disposition: attachment; filename=%q\r\n\r\n", pdfFilename))
		msg.WriteString(wrapBase64Lines(base64.StdEncoding.EncodeToString(pdfBytes)))
		msg.WriteString("\r\n")
	}

	msg.WriteString(fmt.Sprintf("--%s--\r\n", mixedBoundary))

	addr := smtpHost + ":" + smtpPort
	client, err := smtp.Dial(addr)
	if err != nil {
		return fmt.Errorf("failed connecting to SMTP server: %w", err)
	}
	defer client.Close()

	if err := client.StartTLS(&tls.Config{ServerName: smtpHost}); err != nil {
		return fmt.Errorf("SMTP STARTTLS failed: %w", err)
	}
	if err := client.Auth(smtp.PlainAuth("", smtpEmail, smtpPass, smtpHost)); err != nil {
		return fmt.Errorf("SMTP authentication failed: %w", err)
	}
	if err := client.Mail(smtpEmail); err != nil {
		return fmt.Errorf("SMTP MAIL FROM failed: %w", err)
	}
	if err := client.Rcpt(recipient); err != nil {
		return fmt.Errorf("SMTP RCPT TO failed: %w", err)
	}

	wc, err := client.Data()
	if err != nil {
		return fmt.Errorf("SMTP DATA failed: %w", err)
	}
	if _, err := wc.Write(msg.Bytes()); err != nil {
		_ = wc.Close()
		return fmt.Errorf("failed writing SMTP payload: %w", err)
	}
	if err := wc.Close(); err != nil {
		return fmt.Errorf("failed finalizing SMTP delivery: %w", err)
	}
	_ = client.Quit()
	return nil
}
