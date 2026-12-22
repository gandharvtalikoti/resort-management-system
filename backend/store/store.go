package store

import (
	"encoding/json"
	"fmt"
	"time"

	"buddha-village/backend/database"
	"buddha-village/backend/models"

	"github.com/google/uuid"
)

// Store provides a wrapper around the database to keep the handler code mostly unchanged.
type Store struct{}

func NewStore() *Store {
	return &Store{}
}

// --- Order Operations ---

func (s *Store) AddOrder(order models.Order) error {
	return database.DB.Create(&order).Error
}

func (s *Store) GetOrders(resortID string) []models.Order {
	var orders []models.Order
	database.DB.Preload("Items").Where("resort_id = ?", resortID).Find(&orders)
	return orders
}

func (s *Store) GetOrdersBySession(resortID, sessionID string) []models.Order {
	var orders []models.Order
	database.DB.Preload("Items").Where("resort_id = ? AND session_id = ?", resortID, sessionID).Find(&orders)
	return orders
}

func (s *Store) UpdateOrderStatus(resortID, orderID, status, assignee string) (*models.Order, error) {
	var order models.Order
	if err := database.DB.Where("resort_id = ? AND id = ?", resortID, orderID).First(&order).Error; err != nil {
		return nil, fmt.Errorf("order %s not found", orderID)
	}

	order.Status = status
	database.DB.Save(&order)

	// Fetch with preloaded items to return
	database.DB.Preload("Items").First(&order, "id = ?", order.ID)
	return &order, nil
}

// --- Ticket Operations ---

func (s *Store) AddTicket(ticket models.ServiceTicket) error {
	return database.DB.Create(&ticket).Error
}

func (s *Store) GetTickets(resortID string) []models.ServiceTicket {
	var tickets []models.ServiceTicket
	database.DB.Where("resort_id = ?", resortID).Find(&tickets)
	return tickets
}

func (s *Store) GetTicketsBySession(resortID, sessionID string) []models.ServiceTicket {
	var tickets []models.ServiceTicket
	database.DB.Where("resort_id = ? AND session_id = ?", resortID, sessionID).Find(&tickets)
	return tickets
}

func (s *Store) UpdateTicketStatus(resortID, ticketID, status, assignee string) (*models.ServiceTicket, error) {
	var ticket models.ServiceTicket
	if err := database.DB.Where("resort_id = ? AND id = ?", resortID, ticketID).First(&ticket).Error; err != nil {
		return nil, fmt.Errorf("ticket %s not found", ticketID)
	}

	ticket.Status = status
	if assignee != "" {
		ticket.Assignee = assignee
	}
	database.DB.Save(&ticket)
	return &ticket, nil
}

// --- Booking Operations ---

func (s *Store) AddBooking(booking models.AmenityBooking) error {
	return database.DB.Create(&booking).Error
}

func (s *Store) GetBookings(resortID string) []models.AmenityBooking {
	var bookings []models.AmenityBooking
	database.DB.Where("resort_id = ?", resortID).Find(&bookings)
	return bookings
}

func (s *Store) GetBookingsBySession(resortID, sessionID string) []models.AmenityBooking {
	var bookings []models.AmenityBooking
	database.DB.Where("resort_id = ? AND session_id = ?", resortID, sessionID).Find(&bookings)
	return bookings
}

func (s *Store) GetBookingsBySlot(resortID, amenityType, timeSlot string) int {
	var count int64
	database.DB.Model(&models.AmenityBooking{}).
		Where("resort_id = ? AND amenity_type = ? AND time_slot = ?", resortID, amenityType, timeSlot).
		Count(&count)
	return int(count)
}

// GetActiveRooms returns the count of unique rooms with active orders or tickets.
func (s *Store) GetActiveRooms(resortID string) int {
	var activeOrders []string
	database.DB.Model(&models.Order{}).
		Where("resort_id = ? AND status NOT IN ('completed', 'cancelled')", resortID).
		Pluck("room_names", &activeOrders)

	var activeTickets []string
	database.DB.Model(&models.ServiceTicket{}).
		Where("resort_id = ? AND status NOT IN ('completed', 'cancelled')", resortID).
		Pluck("room_names", &activeTickets)

	// Since room_names is a JSON string, we can just count unique JSON strings for now
	// to approximate active groups, or parse them to count individual rooms.
	rooms := make(map[string]bool)
	for _, roomJSON := range activeOrders {
		var names []string
		if err := json.Unmarshal([]byte(roomJSON), &names); err == nil {
			for _, name := range names {
				rooms[name] = true
			}
		}
	}
	for _, roomJSON := range activeTickets {
		var names []string
		if err := json.Unmarshal([]byte(roomJSON), &names); err == nil {
			for _, name := range names {
				rooms[name] = true
			}
		}
	}

	return len(rooms)
}

// --- Consent Operations ---

func (s *Store) AddConsent(consent models.GuestConsent) error {
	return database.DB.Create(&consent).Error
}

func (s *Store) GetConsents(resortID string) []models.GuestConsent {
	var consents []models.GuestConsent
	database.DB.Where("resort_id = ?", resortID).Order("created_at DESC").Find(&consents)
	return consents
}

func (s *Store) GetConsentsByRoom(resortID, roomName string) []models.GuestConsent {
	var consents []models.GuestConsent
	likePattern := `%"` + roomName + `"%`
	database.DB.Where("resort_id = ? AND room_names ILIKE ?", resortID, likePattern).Order("created_at DESC").Find(&consents)
	return consents
}

// --- Session Operations ---

func (s *Store) AddSession(session models.RoomSession) error {
	return database.DB.Create(&session).Error
}

func (s *Store) GetActiveSession(resortID, roomName string) (*models.RoomSession, error) {
	var session models.RoomSession
	likePattern := `%"` + roomName + `"%`
	err := database.DB.Where("resort_id = ? AND is_active = ? AND room_names ILIKE ?", resortID, true, likePattern).First(&session).Error
	if err != nil {
		return nil, err
	}
	return &session, nil
}

func (s *Store) GetActiveSessions(resortID string) []models.RoomSession {
	var sessions []models.RoomSession
	database.DB.Where("resort_id = ? AND is_active = ?", resortID, true).Find(&sessions)
	return sessions
}

func (s *Store) CheckoutSession(resortID, roomName string) error {
	now := database.DB.NowFunc()

	// Get the active session first
	session, err := s.GetActiveSession(resortID, roomName)
	if err != nil {
		return err
	}

	// Calculate final bill before cancelling
	var orders []models.Order
	database.DB.Preload("Items").Where("resort_id = ? AND session_id = ? AND status = 'completed'", resortID, session.ID).Find(&orders)

	var total float64
	var billItems []map[string]interface{}

	for _, order := range orders {
		total += order.Total
		for _, item := range order.Items {
			billItems = append(billItems, map[string]interface{}{
				"name":     item.Name,
				"quantity": item.Quantity,
				"price":    item.Price,
				"total":    item.Price * float64(item.Quantity),
				"type":     "Food Order",
			})
		}
	}

	itemsJSON, _ := json.Marshal(billItems)

	bill := models.GuestBill{
		ID:        uuid.New().String(),
		ResortID:  resortID,
		RoomNames: session.RoomNames,
		SessionID: session.ID,
		GuestName: session.GuestName,
		Amount:    total,
		ItemsJSON: string(itemsJSON),
		CreatedAt: now,
	}

	database.DB.Create(&bill)

	err = database.DB.Model(&models.RoomSession{}).
		Where("id = ?", session.ID).
		Updates(map[string]interface{}{
			"is_active":      false,
			"checked_out_at": now,
		}).Error

	if err != nil {
		return err
	}

	// Cancel active orders for this session
	database.DB.Model(&models.Order{}).
		Where("resort_id = ? AND session_id = ? AND status NOT IN ('completed', 'cancelled')", resortID, session.ID).
		Update("status", "cancelled")

	// Cancel active tickets for this session
	database.DB.Model(&models.ServiceTicket{}).
		Where("resort_id = ? AND session_id = ? AND status NOT IN ('completed', 'cancelled')", resortID, session.ID).
		Update("status", "cancelled")

	return nil
}

func (s *Store) ValidateSessionToken(resortID, roomName, token string) bool {
	var count int64
	database.DB.Model(&models.RoomSession{}).
		Where("resort_id = ? AND id = ? AND is_active = ?", resortID, token, true).
		Count(&count)
	return count > 0
}

func (s *Store) JoinSession(resortID, roomName, guestName string) (string, error) {
	var session models.RoomSession
	// Must match the active session and the guest name (case-insensitive for convenience)
	likePattern := `%"` + roomName + `"%`
	err := database.DB.Where("resort_id = ? AND is_active = ? AND room_names ILIKE ? AND LOWER(guest_name) = LOWER(?)", resortID, true, likePattern, guestName).First(&session).Error
	if err != nil {
		return "", fmt.Errorf("could not join session: invalid guest name or no active session")
	}
	return session.ID, nil
}

func (s *Store) GetBills(resortID string) []models.GuestBill {
	var bills []models.GuestBill
	database.DB.Where("resort_id = ?", resortID).Order("created_at desc").Find(&bills)
	return bills
}

func (s *Store) GetLiveBill(resortID, roomName string) (*models.GuestBill, error) {
	session, err := s.GetActiveSession(resortID, roomName)
	if err != nil {
		return nil, err
	}

	var orders []models.Order
	database.DB.Preload("Items").Where("resort_id = ? AND session_id = ? AND status = 'completed'", resortID, session.ID).Find(&orders)

	var total float64
	var billItems []map[string]interface{}

	for _, order := range orders {
		total += order.Total
		for _, item := range order.Items {
			billItems = append(billItems, map[string]interface{}{
				"name":     item.Name,
				"quantity": item.Quantity,
				"price":    item.Price,
				"total":    item.Price * float64(item.Quantity),
				"type":     "Food Order",
			})
		}
	}

	itemsJSON, _ := json.Marshal(billItems)

	bill := models.GuestBill{
		ID:        "live",
		ResortID:  resortID,
		RoomNames: session.RoomNames,
		SessionID: session.ID,
		GuestName: session.GuestName,
		Amount:    total,
		ItemsJSON: string(itemsJSON),
		CreatedAt: database.DB.NowFunc(),
	}

	return &bill, nil
}

// --- Guest Booking Submission Operations (Form 1 & Form 2) ---

func (s *Store) CreateGuestBooking(booking *models.GuestBookingSubmission) error {
	return database.DB.Create(booking).Error
}

func (s *Store) BookingRefExists(bookingRef string) bool {
	var count int64
	database.DB.Model(&models.GuestBookingSubmission{}).Where("booking_ref = ?", bookingRef).Count(&count)
	return count > 0
}

func (s *Store) GetGuestBookings(resortID, bookingType string) ([]models.GuestBookingSubmission, error) {
	var bookings []models.GuestBookingSubmission
	// Omit potentially multi-MB gov_id_image in list query for speed; full detail endpoint returns it
	q := database.DB.Omit("gov_id_image").Where("resort_id = ?", resortID)
	if bookingType != "" {
		q = q.Where("booking_type = ?", bookingType)
	}
	err := q.Order("submitted_at DESC").Find(&bookings).Error
	return bookings, err
}

func (s *Store) GetGuestBookingByID(resortID, bookingID string) (*models.GuestBookingSubmission, error) {
	var booking models.GuestBookingSubmission
	if err := database.DB.Where("resort_id = ? AND id = ?", resortID, bookingID).First(&booking).Error; err != nil {
		return nil, err
	}
	return &booking, nil
}

func (s *Store) GetGuestBookingByTokenHash(resortID, tokenHash string) (*models.GuestBookingSubmission, error) {
	var booking models.GuestBookingSubmission
	if err := database.DB.Where("resort_id = ? AND edit_token_hash = ?", resortID, tokenHash).First(&booking).Error; err != nil {
		return nil, err
	}
	return &booking, nil
}

func (s *Store) SaveGuestBooking(booking *models.GuestBookingSubmission) error {
	return database.DB.Save(booking).Error
}

func (s *Store) UpdateGuestBookingEditToken(bookingID, rawToken, tokenHash string) error {
	return database.DB.Model(&models.GuestBookingSubmission{}).
		Where("id = ?", bookingID).
		Updates(map[string]interface{}{
			"edit_token":      rawToken,
			"edit_token_hash": tokenHash,
		}).Error
}

// UpdateGuestBookingStaffSignature updates ONLY the staff declaration & signature fields,
// strictly preserving all original guest-submitted fields untouched.
func (s *Store) UpdateGuestBookingStaffSignature(
	resortID, bookingID, staffName, staffUsername, declarationText, signatureData string,
	signedAt time.Time,
) (*models.GuestBookingSubmission, error) {
	res := database.DB.Model(&models.GuestBookingSubmission{}).
		Where("resort_id = ? AND id = ?", resortID, bookingID).
		Updates(map[string]interface{}{
			"staff_signed":           true,
			"staff_name":             staffName,
			"staff_username":         staffUsername,
			"staff_declaration_text": declarationText,
			"staff_signature_data":   signatureData,
			"staff_signed_at":        signedAt,
		})
	if res.Error != nil {
		return nil, res.Error
	}
	if res.RowsAffected == 0 {
		return nil, fmt.Errorf("booking not found")
	}
	return s.GetGuestBookingByID(resortID, bookingID)
}

func (s *Store) UpdateGuestBookingSheetsStatus(
	bookingID, status, tabName string,
	rowNumber int,
	lastError string,
	syncedAt *time.Time,
) error {
	updates := map[string]interface{}{
		"sheets_sync_status": status,
		"sheets_last_error":  lastError,
	}
	if tabName != "" {
		updates["sheets_tab_name"] = tabName
	}
	if rowNumber > 0 {
		updates["sheets_row_number"] = rowNumber
	}
	if syncedAt != nil {
		updates["sheets_synced_at"] = syncedAt
	}
	return database.DB.Model(&models.GuestBookingSubmission{}).
		Where("id = ?", bookingID).
		Updates(updates).Error
}

func (s *Store) GetUnsyncedGuestBookings(resortID string, limit int) []models.GuestBookingSubmission {
	var bookings []models.GuestBookingSubmission
	q := database.DB.Omit("gov_id_image").
		Where("sheets_sync_status IN ('pending', 'failed', 'not_configured')")
	if resortID != "" {
		q = q.Where("resort_id = ?", resortID)
	}
	if limit > 0 {
		q = q.Limit(limit)
	}
	q.Order("submitted_at ASC").Find(&bookings)
	return bookings
}

func (s *Store) GetSheetsSyncStats(resortID string) (synced, pending, failed int64) {
	database.DB.Model(&models.GuestBookingSubmission{}).
		Where("resort_id = ? AND sheets_sync_status = 'synced'", resortID).Count(&synced)
	database.DB.Model(&models.GuestBookingSubmission{}).
		Where("resort_id = ? AND sheets_sync_status IN ('pending', 'not_configured')", resortID).Count(&pending)
	database.DB.Model(&models.GuestBookingSubmission{}).
		Where("resort_id = ? AND sheets_sync_status = 'failed'", resortID).Count(&failed)
	return
}

// --- Seasonal Event Campaign Operations ---

func (s *Store) GetEventCampaigns(resortID string) ([]models.EventCampaign, error) {
	var events []models.EventCampaign
	err := database.DB.Where("resort_id = ?", resortID).Order("start_date ASC, created_at DESC").Find(&events).Error
	return events, err
}

func (s *Store) GetActiveEventCampaigns(resortID, todayIST string) ([]models.EventCampaign, error) {
	var events []models.EventCampaign
	// Return active campaigns that either:
	// 1) trigger_mode == 'portal_dates' and today falls inside [start_date, end_date], OR
	// 2) trigger_mode == 'stay_dates' and end_date >= today (so upcoming stay dates can match dynamically)
	err := database.DB.Where(
		"resort_id = ? AND is_active = ? AND ((trigger_mode = 'portal_dates' AND start_date <= ? AND end_date >= ?) OR (trigger_mode = 'stay_dates' AND end_date >= ?))",
		resortID,
		true,
		todayIST,
		todayIST,
		todayIST,
	).Order("start_date ASC").Find(&events).Error
	return events, err
}

func (s *Store) GetEventCampaignByID(resortID, eventID string) (*models.EventCampaign, error) {
	var ev models.EventCampaign
	if err := database.DB.Where("resort_id = ? AND id = ?", resortID, eventID).First(&ev).Error; err != nil {
		return nil, err
	}
	return &ev, nil
}

func (s *Store) CreateEventCampaign(ev *models.EventCampaign) error {
	return database.DB.Create(ev).Error
}

func (s *Store) SaveEventCampaign(ev *models.EventCampaign) error {
	return database.DB.Save(ev).Error
}

func (s *Store) DeleteEventCampaign(resortID, eventID string) error {
	return database.DB.Where("resort_id = ? AND id = ?", resortID, eventID).Delete(&models.EventCampaign{}).Error
}
