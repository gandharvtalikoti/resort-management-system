package database

import (
	"log"
	"os"

	"buddha-village/backend/models"

	"github.com/google/uuid"
	"golang.org/x/crypto/bcrypt"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"
)

var DB *gorm.DB

func ConnectDB() {
	dsn := os.Getenv("DATABASE_URL")
	if dsn == "" {
		// Fallback for local development if not set in docker-compose
		dsn = "host=localhost user=postgres password=root dbname=resort_db port=5432 sslmode=disable"
	}

	db, err := gorm.Open(postgres.Open(dsn), &gorm.Config{})
	if err != nil {
		log.Fatalf("Failed to connect to database: %v", err)
	}

	// Auto Migrate the schemas
	err = db.AutoMigrate(
		&models.User{},
		&models.MenuItem{},
		&models.Order{},
		&models.OrderItem{},
		&models.ServiceTicket{},
		&models.AmenityBooking{},
		&models.GuestConsent{},
		&models.RoomSession{},
		&models.GuestBill{},
		&models.GuestBookingSubmission{},
		&models.EventCampaign{},
	)
	if err != nil {
		log.Fatalf("Failed to auto migrate database schemas: %v", err)
	}

	// Migrate legacy room_id to room_names JSON array
	migrateRoomNames(db)

	DB = db

	seedDefaultAdmin()
	SeedMenu()
	seedDefaultFestiveEvent()
}

func seedDefaultFestiveEvent() {
	var count int64
	DB.Unscoped().Model(&models.EventCampaign{}).Count(&count)
	if count > 0 {
		return
	}

	campaign := models.EventCampaign{
		ID:          uuid.New().String(),
		ResortID:    "buddha-village",
		Title:       "Christmas Eve & New Year's Eve",
		BadgeText:   "✨ Festive Season Special",
		Subtitle:    "Celebrate Christmas Eve & New Year's Eve amidst serene lakeside luxury at Buddha Village.",
		StartDate:   "2026-12-22",
		EndDate:     "2027-01-02",
		TargetForms: "both",
		TriggerMode: "portal_dates",
		IsActive:    true,
		CustomFields: []models.CustomEventField{
			{
				ID:        "festive_evening",
				Label:     "Festive Occasion / Evening",
				FieldType: "radio",
				Options: []string{
					"Christmas Eve",
					"New Year's Eve",
					"Both (Christmas & New Year's Eve)",
					"Regular Festive Stay",
				},
				Required: true,
			},
			{
				ID:        "festive_dinner_bonfire",
				Label:     "Joining Special Festive Dinner & Bonfire?",
				FieldType: "yes_no",
				Required:  true,
			},
			{
				ID:          "festive_notes",
				Label:       "Festive Celebration Preferences (if any)",
				FieldType:   "text",
				Placeholder: "e.g., Couple / Family seating, midnight celebration request, etc.",
				Required:    false,
			},
		},
	}

	if err := DB.Create(&campaign).Error; err != nil {
		log.Printf("Failed seeding initial festive event campaign: %v", err)
		return
	}
	log.Println("Seeded default Christmas Eve & New Year's Eve campaign.")
}

func seedDefaultAdmin() {
	var count int64
	DB.Model(&models.User{}).Where("username = ?", "staff_admin").Count(&count)

	if count == 0 {
		hashedPassword, _ := bcrypt.GenerateFromPassword([]byte("staff123"), bcrypt.DefaultCost)
		admin := models.User{
			ID:       uuid.New().String(),
			Username: "staff_admin",
			Password: string(hashedPassword),
			Role:     "ADMIN",
		}
		DB.Create(&admin)
		log.Println("Seeded default staff_admin user.")
	}
}

func migrateRoomNames(db *gorm.DB) {
	tables := []string{"orders", "service_tickets", "amenity_bookings", "guest_consents", "room_sessions", "guest_bills"}
	for _, table := range tables {
		// Only run migration if the table has both room_id and room_names columns
		// and there are records where room_names is NULL but room_id has a value.
		// PostgreSQL uses json_build_array or we can just build the JSON string natively.
		
		query := `UPDATE ` + table + ` SET room_names = '["' || room_id || '"]' WHERE room_names IS NULL AND room_id IS NOT NULL AND room_id != ''`
		if err := db.Exec(query).Error; err != nil {
			log.Printf("Failed to migrate room_names for %s: %v", table, err)
		}
	}
}
