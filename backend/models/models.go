package models

import (
	"encoding/json"
	"time"

	"gorm.io/gorm"
)

// --- Auth Models ---

type User struct {
	ID        string    `json:"id" gorm:"primaryKey"`
	Username  string    `json:"username" gorm:"uniqueIndex;not null"`
	Password  string    `json:"-" gorm:"not null"` // Hashed, never sent in JSON
	Role      string    `json:"role" gorm:"not null"` // "ADMIN" or "staffworkers"
	CreatedAt time.Time `json:"created_at"`
	UpdatedAt time.Time `json:"updated_at"`
}

// --- Order Models ---

type MenuItem struct {
	ID          string  `json:"id" gorm:"primaryKey"`
	Name        string  `json:"name"`
	Description string  `json:"description"`
	Price       float64 `json:"price"`
	Category    string  `json:"category"`
	IsVeg       bool    `json:"is_veg"`
	IsAvailable bool    `json:"is_available" gorm:"default:true"`
}

type OrderItem struct {
	ID         string  `json:"id" gorm:"primaryKey"`
	OrderID    string  `json:"order_id" gorm:"not null;index"`
	MenuItemID string  `json:"menu_item_id"`
	Name       string  `json:"name"`
	Quantity   int     `json:"quantity"`
	Price      float64 `json:"price"`
	Notes      string  `json:"notes,omitempty"`
}

type Order struct {
	ID        string      `json:"id" gorm:"primaryKey"`
	ResortID  string      `json:"resort_id" gorm:"index"`
	RoomNames []string    `json:"room_names" gorm:"serializer:json;type:text"`
	SessionID string      `json:"session_id" gorm:"index"`
	GuestName string      `json:"guest_name"`
	Items     []OrderItem `json:"items" gorm:"foreignKey:OrderID"`
	Status    string      `json:"status"` // "new", "assigned", "in_progress", "completed"
	Total     float64     `json:"total"`
	CreatedAt time.Time   `json:"created_at"`
}

// --- Service Ticket Models ---

type ServiceTicket struct {
	ID        string    `json:"id" gorm:"primaryKey"`
	ResortID  string    `json:"resort_id" gorm:"index"`
	RoomNames []string  `json:"room_names" gorm:"serializer:json;type:text"`
	SessionID string    `json:"session_id" gorm:"index"`
	GuestName string    `json:"guest_name"`
	Type      string    `json:"type"` // "towels", "water", "cleaning", "buggy", "emergency"
	Status    string    `json:"status"` // "new", "assigned", "in_progress", "completed"
	Priority  string    `json:"priority"` // "normal", "high", "urgent"
	Assignee  string    `json:"assignee,omitempty"`
	Notes     string    `json:"notes,omitempty"`
	CreatedAt time.Time `json:"created_at"`
}

// --- Amenity Booking Models ---

type AmenityBooking struct {
	ID          string    `json:"id" gorm:"primaryKey"`
	ResortID    string    `json:"resort_id" gorm:"index"`
	RoomNames   []string  `json:"room_names" gorm:"serializer:json;type:text"`
	SessionID   string    `json:"session_id" gorm:"index"`
	GuestName   string    `json:"guest_name"`
	AmenityType string    `json:"amenity_type"` // "kayaking", "boating", "fishing", "bonfire"
	TimeSlot    string    `json:"time_slot"`
	CreatedAt   time.Time `json:"created_at"`
}

// --- WebSocket Event Model ---

type WSEvent struct {
	Type      string          `json:"type"` // "new_order", "new_ticket", "status_update", "new_booking"
	Payload   json.RawMessage `json:"payload"`
	ResortID  string          `json:"resort_id"`
	Timestamp time.Time       `json:"timestamp"`
}

// --- Request/Response DTOs ---

type CreateOrderRequest struct {
	RoomNames []string    `json:"room_names"`
	GuestName string      `json:"guest_name"`
	Items     []OrderItem `json:"items"`
}

type CreateTicketRequest struct {
	RoomNames []string `json:"room_names"`
	GuestName string   `json:"guest_name"`
	Type      string   `json:"type"`
	Priority  string   `json:"priority,omitempty"`
	Notes     string   `json:"notes,omitempty"`
}

type UpdateStatusRequest struct {
	Status   string `json:"status"`
	Assignee string `json:"assignee,omitempty"`
}

type CreateBookingRequest struct {
	RoomNames   []string `json:"room_names"`
	GuestName   string   `json:"guest_name"`
	AmenityType string   `json:"amenity_type"`
	TimeSlot    string   `json:"time_slot"`
	Duration    int      `json:"duration"`
}

// --- Analytics Models ---

type AnalyticsResponse struct {
	TopMenuItems     []MenuItemStat    `json:"top_menu_items"`
	ResponseTimes    map[string]string `json:"response_times"`
	ActiveRooms      int               `json:"active_rooms"`
	OrdersByStatus   map[string]int    `json:"orders_by_status"`
	TicketsByStatus  map[string]int    `json:"tickets_by_status"`
}

type MenuItemStat struct {
	Name   string `json:"name"`
	Count  int    `json:"count"`
	Revenue float64 `json:"revenue"`
}

// --- Guest Consent & Session Models ---

type GuestConsent struct {
	ID                     string    `json:"id" gorm:"primaryKey"`
	ResortID               string    `json:"resort_id" gorm:"index"`
	RoomNames              []string  `json:"room_names" gorm:"serializer:json;type:text"`
	GuestName              string    `json:"guest_name"`
	MobileNumber           string    `json:"mobile_number"`
	EmergencyContactName   string    `json:"emergency_contact_name"`
	EmergencyContactNumber string    `json:"emergency_contact_number"`
	AadhaarNumber          string    `json:"aadhaar_number"`
	AadhaarImage           string    `json:"aadhaar_image,omitempty" gorm:"type:text"`  // base64 PNG/PDF
	SignatureData          string    `json:"signature_data" gorm:"type:text"`            // base64 PNG
	IPAddress              string    `json:"ip_address"`
	UserAgent              string    `json:"user_agent"`
	TCVersion              string    `json:"tc_version"`
	AgreedAt               time.Time `json:"agreed_at"`
	CreatedAt              time.Time `json:"created_at"`
}

type RoomSession struct {
	ID           string     `json:"id" gorm:"primaryKey"` // Also the session token
	ResortID     string     `json:"resort_id" gorm:"index"`
	RoomNames    []string   `json:"room_names" gorm:"serializer:json;type:text"`
	GuestName    string     `json:"guest_name"`
	ConsentID    string     `json:"consent_id"`
	IsActive     bool       `json:"is_active" gorm:"default:true;index"`
	CheckedInAt  time.Time  `json:"checked_in_at"`
	CheckedOutAt *time.Time `json:"checked_out_at,omitempty"`
}

type CreateConsentRequest struct {
	RoomNames              []string `json:"room_names"`
	GuestName              string   `json:"guest_name"`
	MobileNumber           string   `json:"mobile_number"`
	EmergencyContactName   string   `json:"emergency_contact_name"`
	EmergencyContactNumber string   `json:"emergency_contact_number"`
	AadhaarNumber          string   `json:"aadhaar_number"`
	AadhaarImage           string   `json:"aadhaar_image,omitempty"`
	SignatureData          string   `json:"signature_data"`
	TCVersion              string   `json:"tc_version"`
}

type GuestBill struct {
	ID        string    `json:"id" gorm:"primaryKey"`
	ResortID  string    `json:"resort_id" gorm:"index"`
	RoomNames []string  `json:"room_names" gorm:"serializer:json;type:text"`
	SessionID string    `json:"session_id"`
	GuestName string    `json:"guest_name"`
	Amount    float64   `json:"amount"`
	ItemsJSON string    `json:"items_json" gorm:"type:text"` // JSON array of items
	CreatedAt time.Time `json:"created_at"`
}

// --- Seasonal Event & Dynamic Form Models ---

type CustomEventField struct {
	ID          string   `json:"id"`
	Label       string   `json:"label"`
	FieldType   string   `json:"field_type"` // "radio" | "select" | "yes_no" | "text" | "number"
	Options     []string `json:"options,omitempty"`
	Placeholder string   `json:"placeholder,omitempty"`
	Required    bool     `json:"required"`
}

type CustomFieldAnswer struct {
	FieldID string `json:"field_id"`
	Label   string `json:"label"`
	Answer  string `json:"answer"`
}

type EventCampaign struct {
	ID           string             `json:"id" gorm:"primaryKey"`
	ResortID     string             `json:"resort_id" gorm:"index"`
	Title        string             `json:"title"`
	BadgeText    string             `json:"badge_text"`
	Subtitle     string             `json:"subtitle" gorm:"type:text"`
	StartDate    string             `json:"start_date"`   // YYYY-MM-DD
	EndDate      string             `json:"end_date"`     // YYYY-MM-DD
	TargetForms  string             `json:"target_forms"` // "both" | "stay_celebration" | "stay_only"
	TriggerMode  string             `json:"trigger_mode"` // "portal_dates" | "stay_dates"
	IsActive     bool               `json:"is_active" gorm:"default:true"`
	CustomFields []CustomEventField `json:"custom_fields" gorm:"serializer:json;type:text"`
	CreatedAt    time.Time          `json:"created_at"`
	UpdatedAt    time.Time          `json:"updated_at"`
	DeletedAt    gorm.DeletedAt     `json:"-" gorm:"index"`
}

// --- Guest Booking Submission Models (Form 1 & Form 2) ---

type GuestBookingSubmission struct {
	ID                string `json:"id" gorm:"primaryKey"`
	ResortID          string `json:"resort_id" gorm:"index"`
	BookingRef        string `json:"booking_ref" gorm:"uniqueIndex;not null"`
	BookingType       string `json:"booking_type" gorm:"index;not null"` // "stay_celebration" | "stay_only"
	EditTokenHash     string `json:"-" gorm:"uniqueIndex;not null"`
	EditToken         string `json:"edit_token,omitempty"`
	GuestPortalOrigin string `json:"guest_portal_origin,omitempty"`

	// Dynamic Seasonal Event Fields (if submitted during an active event campaign)
	EventID      string              `json:"event_id,omitempty" gorm:"index"`
	EventTitle   string              `json:"event_title,omitempty"`
	EventAnswers []CustomFieldAnswer `json:"event_answers,omitempty" gorm:"serializer:json;type:text"`

	// Shared Fields (Form 1 & Form 2)
	GuestName              string   `json:"guest_name"`
	GovIDType              string   `json:"gov_id_type"`
	GovIDNumber            string   `json:"gov_id_number"`
	GovIDImage             string   `json:"gov_id_image,omitempty" gorm:"type:text"`
	ContactNumber          string   `json:"contact_number"`
	Email                  string   `json:"email"`
	CheckInDate            string   `json:"check_in_date"`
	CheckOutDate           string   `json:"check_out_date"`
	AdultsCount            int      `json:"adults_count"`
	ChildrenCount          int      `json:"children_count"`
	RoomCategory           string   `json:"room_category"`
	RoomNames              []string `json:"room_names" gorm:"serializer:json;type:text"`
	FoodPreference         string   `json:"food_preference"` // "Veg" | "Non-Veg" | "Both"
	SpecialRequests        string   `json:"special_requests" gorm:"type:text"`
	PaymentMode            string   `json:"payment_mode"` // "Cash" | "UPI"
	EmergencyContactNumber string   `json:"emergency_contact_number"`

	// Form 1 Exclusive Fields (Stay & Celebration)
	CakeFlavour         string  `json:"cake_flavour,omitempty"`
	NameOnCake          string  `json:"name_on_cake,omitempty"`
	CelebrationVenue    string  `json:"celebration_venue,omitempty"`
	CelebrationDetails  string  `json:"celebration_details,omitempty" gorm:"type:text"`
	CelebrationDate     string  `json:"celebration_date,omitempty"`
	CelebrationTimeSlot string  `json:"celebration_time_slot,omitempty"`
	CandlelightDinner   string  `json:"candlelight_dinner,omitempty"` // "Yes" | "No"
	AdvanceAmount       float64 `json:"advance_amount"`
	BalanceAmount       float64 `json:"balance_amount"`
	MobilePhotoVideo    string  `json:"mobile_photo_video,omitempty" gorm:"type:text"`

	// Guest Terms & Signature
	TermsAccepted      bool      `json:"terms_accepted"`
	TCVersion          string    `json:"tc_version"`
	FormVersion        string    `json:"form_version"`
	GuestSignatureData string    `json:"guest_signature_data" gorm:"type:text"`
	AgreedAt           time.Time `json:"agreed_at"`
	IPAddress          string    `json:"ip_address"`
	UserAgent          string    `json:"user_agent"`

	// Submission & 24-Hour Edit Audit Timestamps
	SubmittedAt    time.Time `json:"submitted_at"`
	EditableUntil  time.Time `json:"editable_until"`
	LastModifiedAt time.Time `json:"last_modified_at"`
	EditCount      int       `json:"edit_count"`

	// Staff Declaration & Counter-Signature (stored separately from guest fields)
	StaffSigned          bool       `json:"staff_signed" gorm:"default:false"`
	StaffName            string     `json:"staff_name,omitempty"`
	StaffUsername        string     `json:"staff_username,omitempty"`
	StaffDeclarationText string     `json:"staff_declaration_text,omitempty" gorm:"type:text"`
	StaffSignatureData   string     `json:"staff_signature_data,omitempty" gorm:"type:text"`
	StaffSignedAt        *time.Time `json:"staff_signed_at,omitempty"`

	// Google Sheets Synchronisation Status
	SheetsSyncStatus string     `json:"sheets_sync_status" gorm:"default:'pending'"` // "synced" | "failed" | "pending" | "not_configured"
	SheetsRowNumber  int        `json:"sheets_row_number,omitempty"`
	SheetsTabName    string     `json:"sheets_tab_name,omitempty"`
	SheetsLastError  string     `json:"sheets_last_error,omitempty" gorm:"type:text"`
	SheetsSyncedAt   *time.Time `json:"sheets_synced_at,omitempty"`
}

type GuestBookingPayload struct {
	BookingType            string   `json:"booking_type"`
	GuestName              string   `json:"guest_name"`
	GovIDType              string   `json:"gov_id_type"`
	GovIDNumber            string   `json:"gov_id_number"`
	GovIDImage             string   `json:"gov_id_image,omitempty"`
	ContactNumber          string   `json:"contact_number"`
	Email                  string   `json:"email"`
	CheckInDate            string   `json:"check_in_date"`
	CheckOutDate           string   `json:"check_out_date"`
	AdultsCount            int      `json:"adults_count"`
	ChildrenCount          int      `json:"children_count"`
	RoomCategory           string   `json:"room_category"`
	RoomNames              []string `json:"room_names"`
	FoodPreference         string   `json:"food_preference"`
	SpecialRequests        string   `json:"special_requests"`
	PaymentMode            string   `json:"payment_mode"`
	EmergencyContactNumber string   `json:"emergency_contact_number"`

	// Form 1 fields
	CakeFlavour         string  `json:"cake_flavour,omitempty"`
	NameOnCake          string  `json:"name_on_cake,omitempty"`
	CelebrationVenue    string  `json:"celebration_venue,omitempty"`
	CelebrationDetails  string  `json:"celebration_details,omitempty"`
	CelebrationDate     string  `json:"celebration_date,omitempty"`
	CelebrationTimeSlot string  `json:"celebration_time_slot,omitempty"`
	CandlelightDinner   string  `json:"candlelight_dinner,omitempty"`
	AdvanceAmount       float64 `json:"advance_amount"`
	BalanceAmount       float64 `json:"balance_amount"`
	MobilePhotoVideo    string  `json:"mobile_photo_video,omitempty"`

	// Terms & Signature
	TermsAccepted      bool                `json:"terms_accepted"`
	TCVersion          string              `json:"tc_version"`
	FormVersion        string              `json:"form_version"`
	GuestSignatureData string              `json:"guest_signature_data"`
	GuestPortalOrigin  string              `json:"guest_portal_origin,omitempty"`
	EventID            string              `json:"event_id,omitempty"`
	EventTitle         string              `json:"event_title,omitempty"`
	EventAnswers       []CustomFieldAnswer `json:"event_answers,omitempty"`
}

type StaffSignBookingRequest struct {
	StaffName            string `json:"staff_name"`
	StaffDeclarationText string `json:"staff_declaration_text"`
	StaffSignatureData   string `json:"staff_signature_data"`
}
