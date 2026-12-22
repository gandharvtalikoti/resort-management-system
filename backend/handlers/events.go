package handlers

import (
	"fmt"
	"strings"
	"time"

	"buddha-village/backend/models"
	"buddha-village/backend/store"

	"github.com/gofiber/fiber/v2"
	"github.com/google/uuid"
)

type EventHandler struct {
	Store *store.Store
}

func NewEventHandler(s *store.Store) *EventHandler {
	return &EventHandler{Store: s}
}

func currentISTDate() string {
	ist := time.FixedZone("IST", 5*3600+30*60)
	return time.Now().In(ist).Format("2006-01-02")
}

type EventCampaignRequest struct {
	Title        string                    `json:"title"`
	BadgeText    string                    `json:"badge_text"`
	Subtitle     string                    `json:"subtitle"`
	StartDate    string                    `json:"start_date"`
	EndDate      string                    `json:"end_date"`
	TargetForms  string                    `json:"target_forms"`
	TriggerMode  string                    `json:"trigger_mode"`
	IsActive     *bool                     `json:"is_active"`
	CustomFields []models.CustomEventField `json:"custom_fields"`
}

func sanitizeAndValidateEventReq(req *EventCampaignRequest) error {
	req.Title = strings.TrimSpace(req.Title)
	req.BadgeText = strings.TrimSpace(req.BadgeText)
	req.Subtitle = strings.TrimSpace(req.Subtitle)
	req.StartDate = strings.TrimSpace(req.StartDate)
	req.EndDate = strings.TrimSpace(req.EndDate)

	if req.Title == "" {
		return fmt.Errorf("Event Title is required")
	}
	if req.StartDate == "" || req.EndDate == "" {
		return fmt.Errorf("Start Date and End Date are required")
	}
	if req.EndDate < req.StartDate {
		return fmt.Errorf("End Date cannot be earlier than Start Date")
	}
	if req.TargetForms == "" {
		req.TargetForms = "both"
	}
	if req.TargetForms != "both" && req.TargetForms != "stay_celebration" && req.TargetForms != "stay_only" {
		return fmt.Errorf("target_forms must be 'both', 'stay_celebration', or 'stay_only'")
	}
	if req.TriggerMode == "" {
		req.TriggerMode = "portal_dates"
	}
	if req.TriggerMode != "portal_dates" && req.TriggerMode != "stay_dates" {
		return fmt.Errorf("trigger_mode must be 'portal_dates' or 'stay_dates'")
	}
	if req.BadgeText == "" {
		req.BadgeText = "✨ Special Event"
	}

	cleanedFields := make([]models.CustomEventField, 0, len(req.CustomFields))
	for i, f := range req.CustomFields {
		label := strings.TrimSpace(f.Label)
		if label == "" {
			continue
		}
		fID := strings.TrimSpace(f.ID)
		if fID == "" {
			fID = fmt.Sprintf("field_%d_%s", i+1, uuid.New().String()[:6])
		}
		fType := strings.TrimSpace(f.FieldType)
		switch fType {
		case "radio", "select", "yes_no", "text", "number":
		default:
			fType = "text"
		}
		var opts []string
		if fType == "radio" || fType == "select" {
			for _, o := range f.Options {
				trimmedOpt := strings.TrimSpace(o)
				if trimmedOpt != "" {
					opts = append(opts, trimmedOpt)
				}
			}
			if len(opts) == 0 {
				return fmt.Errorf("Question %q requires at least one choice option", label)
			}
		}
		cleanedFields = append(cleanedFields, models.CustomEventField{
			ID:          fID,
			Label:       label,
			FieldType:   fType,
			Options:     opts,
			Placeholder: strings.TrimSpace(f.Placeholder),
			Required:    f.Required,
		})
	}
	req.CustomFields = cleanedFields
	return nil
}

// GetActiveEvents handles GET /api/v1/resorts/:id/events/active (Public — Guest Portal)
func (h *EventHandler) GetActiveEvents(c *fiber.Ctx) error {
	resortID := c.Params("id")
	today := currentISTDate()
	events, err := h.Store.GetActiveEventCampaigns(resortID, today)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "Failed to fetch active events"})
	}
	if events == nil {
		events = []models.EventCampaign{}
	}
	return c.JSON(fiber.Map{
		"today_ist": today,
		"events":    events,
	})
}

// GetAllEvents handles GET /api/v1/resorts/:id/events (Staff Protected)
func (h *EventHandler) GetAllEvents(c *fiber.Ctx) error {
	resortID := c.Params("id")
	events, err := h.Store.GetEventCampaigns(resortID)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "Failed to fetch event calendar"})
	}
	if events == nil {
		events = []models.EventCampaign{}
	}
	return c.JSON(fiber.Map{
		"today_ist": currentISTDate(),
		"events":    events,
	})
}

// CreateEvent handles POST /api/v1/resorts/:id/events (Admin Protected)
func (h *EventHandler) CreateEvent(c *fiber.Ctx) error {
	resortID := c.Params("id")
	var req EventCampaignRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Invalid request payload"})
	}
	if err := sanitizeAndValidateEventReq(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": err.Error()})
	}

	isActive := true
	if req.IsActive != nil {
		isActive = *req.IsActive
	}

	ev := models.EventCampaign{
		ID:           uuid.New().String(),
		ResortID:     resortID,
		Title:        req.Title,
		BadgeText:    req.BadgeText,
		Subtitle:     req.Subtitle,
		StartDate:    req.StartDate,
		EndDate:      req.EndDate,
		TargetForms:  req.TargetForms,
		TriggerMode:  req.TriggerMode,
		IsActive:     isActive,
		CustomFields: req.CustomFields,
	}

	if err := h.Store.CreateEventCampaign(&ev); err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "Failed to save event: " + err.Error()})
	}
	return c.Status(fiber.StatusCreated).JSON(ev)
}

// UpdateEvent handles PUT /api/v1/resorts/:id/events/:event_id (Admin Protected)
func (h *EventHandler) UpdateEvent(c *fiber.Ctx) error {
	resortID := c.Params("id")
	eventID := c.Params("event_id")

	ev, err := h.Store.GetEventCampaignByID(resortID, eventID)
	if err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "Event campaign not found"})
	}

	var req EventCampaignRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Invalid request payload"})
	}
	if err := sanitizeAndValidateEventReq(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": err.Error()})
	}

	ev.Title = req.Title
	ev.BadgeText = req.BadgeText
	ev.Subtitle = req.Subtitle
	ev.StartDate = req.StartDate
	ev.EndDate = req.EndDate
	ev.TargetForms = req.TargetForms
	ev.TriggerMode = req.TriggerMode
	if req.IsActive != nil {
		ev.IsActive = *req.IsActive
	}
	ev.CustomFields = req.CustomFields

	if err := h.Store.SaveEventCampaign(ev); err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "Failed to update event: " + err.Error()})
	}
	return c.JSON(ev)
}

// ToggleEventActive handles PATCH /api/v1/resorts/:id/events/:event_id/toggle (Admin Protected)
func (h *EventHandler) ToggleEventActive(c *fiber.Ctx) error {
	resortID := c.Params("id")
	eventID := c.Params("event_id")

	ev, err := h.Store.GetEventCampaignByID(resortID, eventID)
	if err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "Event campaign not found"})
	}

	var req struct {
		IsActive *bool `json:"is_active"`
	}
	_ = c.BodyParser(&req)
	if req.IsActive != nil {
		ev.IsActive = *req.IsActive
	} else {
		ev.IsActive = !ev.IsActive
	}

	if err := h.Store.SaveEventCampaign(ev); err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "Failed to toggle event status"})
	}
	return c.JSON(ev)
}

// DeleteEvent handles DELETE /api/v1/resorts/:id/events/:event_id (Admin Protected)
func (h *EventHandler) DeleteEvent(c *fiber.Ctx) error {
	resortID := c.Params("id")
	eventID := c.Params("event_id")

	if err := h.Store.DeleteEventCampaign(resortID, eventID); err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "Failed to delete event"})
	}
	return c.JSON(fiber.Map{"deleted": true})
}
