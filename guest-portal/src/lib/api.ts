import { Order, OrderItem, ServiceTicket, AmenitySlot, MenuItem } from './types';

const PROD_FALLBACK_API_URL = 'https://d1vlw1sa61ytv6.cloudfront.net/api/v1';

function getBaseUrl(): string {
  if (process.env.NEXT_PUBLIC_API_URL) {
    return process.env.NEXT_PUBLIC_API_URL;
  }
  if (
    typeof window !== 'undefined' &&
    window.location.hostname !== 'localhost' &&
    window.location.hostname !== '127.0.0.1'
  ) {
    return PROD_FALLBACK_API_URL;
  }
  return 'http://localhost:8080/api/v1';
}

const RESORT_ID = 'buddha-village';

function resortUrl(path: string): string {
  return `${getBaseUrl()}/resorts/${RESORT_ID}/${path}`;
}

function getGuestName(roomId: string): string {
  if (typeof window !== 'undefined') {
    return localStorage.getItem(`guestName_${roomId}`) || 'Guest';
  }
  return 'Guest';
}

function getRoomNames(roomId: string): string[] {
  if (typeof window !== 'undefined') {
    const stored = localStorage.getItem(`roomNames_${roomId}`);
    if (stored) {
      try { return JSON.parse(stored); } catch { /* fall through */ }
    }
  }
  return [roomId];
}

function getSessionToken(roomId: string): string {
  if (typeof window !== 'undefined') {
    return localStorage.getItem(`session_${roomId}`) || '';
  }
  return '';
}

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options?.headers ?? {}),
    },
  });

  if (!res.ok) {
    const errorBody = await res.text().catch(() => 'Unknown error');
    throw new Error(`API ${res.status}: ${errorBody}`);
  }

  return res.json() as Promise<T>;
}

/* ── Menu ────────────────────────────────────────────────────────────── */

export async function getMenuItems(): Promise<MenuItem[]> {
  return request<MenuItem[]>(resortUrl('menu'));
}

/* ── Orders ──────────────────────────────────────────────────────────── */

export async function postOrder(
  roomId: string,
  items: Pick<OrderItem, 'menu_item_id' | 'name' | 'quantity' | 'price' | 'notes'>[],
): Promise<Order> {
  const token = getSessionToken(roomId);
  return request<Order>(resortUrl('orders'), {
    method: 'POST',
    headers: token ? { 'Authorization': `Bearer ${token}` } : undefined,
    body: JSON.stringify({
      room_names: getRoomNames(roomId),
      guest_name: getGuestName(roomId),
      items,
    }),
  });
}

export async function getOrders(roomId?: string): Promise<Order[]> {
  if (roomId) {
    const sessionId = getSessionToken(roomId);
    if (sessionId) {
      return request<Order[]>(resortUrl(`orders?session_id=${encodeURIComponent(sessionId)}`));
    }
  }
  return request<Order[]>(resortUrl('orders'));
}

export async function cancelOrder(orderId: string): Promise<Order> {
  return request<Order>(resortUrl(`orders/${orderId}`), {
    method: 'PATCH',
    body: JSON.stringify({ status: 'cancelled' }),
  });
}

/* ── Tickets ─────────────────────────────────────────────────────────── */

export async function postTicket(
  roomId: string,
  type: ServiceTicket['type'],
  priority: ServiceTicket['priority'] = 'normal',
  notes?: string,
): Promise<ServiceTicket> {
  const token = getSessionToken(roomId);
  return request<ServiceTicket>(resortUrl('tickets'), {
    method: 'POST',
    headers: token ? { 'Authorization': `Bearer ${token}` } : undefined,
    body: JSON.stringify({
      room_names: getRoomNames(roomId),
      guest_name: getGuestName(roomId),
      type,
      priority,
      notes: notes ?? '',
    }),
  });
}

export async function getTickets(roomId?: string): Promise<ServiceTicket[]> {
  if (roomId) {
    const sessionId = getSessionToken(roomId);
    if (sessionId) {
      return request<ServiceTicket[]>(resortUrl(`tickets?session_id=${encodeURIComponent(sessionId)}`));
    }
  }
  return request<ServiceTicket[]>(resortUrl('tickets'));
}

/* ── Amenities ───────────────────────────────────────────────────────── */

export async function getBookingCapacity(): Promise<AmenitySlot[]> {
  return request<AmenitySlot[]>(resortUrl('bookings/capacity'));
}

export interface BookingResponse {
  id: string;
  amenity_type: string;
  time_slot: string;
  room_names: string[];
  status: string;
}

export async function createBooking(
  roomId: string,
  amenityType: string,
  timeSlot: string,
  duration: number = 1
): Promise<BookingResponse> {
  const token = getSessionToken(roomId);
  return request<BookingResponse>(resortUrl('bookings'), {
    method: 'POST',
    headers: token ? { 'Authorization': `Bearer ${token}` } : undefined,
    body: JSON.stringify({
      room_names: getRoomNames(roomId),
      guest_name: getGuestName(roomId),
      amenity_type: amenityType,
      time_slot: timeSlot,
      duration,
    }),
  });
}

export async function getBookings(roomId?: string): Promise<BookingResponse[]> {
  if (roomId) {
    const sessionId = getSessionToken(roomId);
    if (sessionId) {
      return request<BookingResponse[]>(resortUrl(`bookings?session_id=${encodeURIComponent(sessionId)}`));
    }
  }
  return request<BookingResponse[]>(resortUrl('bookings'));
}

/* ── Billing ─────────────────────────────────────────────────────────── */

export interface BillResponse {
  orders: Order[];
  tickets: ServiceTicket[];
  bookings: BookingResponse[];
}

export async function getBill(roomId: string): Promise<BillResponse> {
  const [orders, tickets, bookings] = await Promise.all([
    getOrders(roomId),
    getTickets(roomId),
    getBookings(roomId)
  ]);
  return { orders, tickets, bookings };
}

/* ── Session & Consent ───────────────────────────────────────────────── */

export interface RoomSession {
  id: string;
  room_names: string[];
  guest_name: string;
  is_active: boolean;
}

export async function checkSession(roomId: string): Promise<{ active: boolean; session: RoomSession | null }> {
  return request<{ active: boolean; session: RoomSession | null }>(resortUrl(`sessions/${roomId}`));
}

export interface ConsentPayload {
  room_names: string[];
  guest_name: string;
  mobile_number: string;
  emergency_contact_name: string;
  emergency_contact_number: string;
  aadhaar_number: string;
  aadhaar_image?: string;
  signature_data: string;
  tc_version: string;
}

export async function submitConsent(payload: ConsentPayload): Promise<{ consent: any; session_token: string }> {
  return request<{ consent: any; session_token: string }>(resortUrl('consents'), {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function joinSession(roomId: string, guestName: string): Promise<{ session_token: string }> {
  return request<{ session_token: string }>(resortUrl(`sessions/${roomId}/join`), {
    method: 'POST',
    body: JSON.stringify({ guest_name: guestName }),
  });
}

/* ── Guest Booking Submissions (Form 1 & Form 2) ─────────────────────── */

export type GuestBookingType = 'stay_celebration' | 'stay_only';

export interface CustomEventField {
  id: string;
  label: string;
  field_type: 'radio' | 'select' | 'yes_no' | 'text' | 'number';
  options?: string[];
  placeholder?: string;
  required: boolean;
}

export interface CustomFieldAnswer {
  field_id: string;
  label: string;
  answer: string;
}

export interface EventCampaign {
  id: string;
  resort_id: string;
  title: string;
  badge_text: string;
  subtitle: string;
  start_date: string;
  end_date: string;
  target_forms: 'both' | 'stay_celebration' | 'stay_only';
  trigger_mode: 'portal_dates' | 'stay_dates';
  is_active: boolean;
  custom_fields: CustomEventField[];
}

export interface GuestBookingPayload {
  booking_type: GuestBookingType;
  guest_name: string;
  gov_id_type: string;
  gov_id_number: string;
  gov_id_image?: string;
  contact_number: string;
  email: string;
  check_in_date: string;
  check_out_date: string;
  adults_count: number;
  children_count: number;
  room_category: string;
  room_names: string[];
  food_preference: 'Veg' | 'Non-Veg' | 'Both';
  special_requests: string;
  payment_mode: 'Cash' | 'UPI';
  emergency_contact_number: string;

  // Form 1 exclusive fields
  cake_flavour?: string;
  name_on_cake?: string;
  celebration_venue?: string;
  celebration_details?: string;
  celebration_date?: string;
  celebration_time_slot?: string;
  candlelight_dinner?: 'Yes' | 'No';
  advance_amount?: number;
  balance_amount?: number;
  mobile_photo_video?: string;

  // Mandatory Terms & Signature
  terms_accepted: boolean;
  tc_version: string;
  form_version: string;
  guest_signature_data: string;
  guest_portal_origin?: string;

  // Dynamic Seasonal Event Fields
  event_id?: string;
  event_title?: string;
  event_answers?: CustomFieldAnswer[];
}

export interface GuestBookingRecord extends GuestBookingPayload {
  id: string;
  resort_id: string;
  booking_ref: string;
  agreed_at: string;
  submitted_at: string;
  editable_until: string;
  last_modified_at: string;
  edit_count: number;
  sheets_sync_status: string;
}

export interface CreateGuestBookingResponse {
  booking_ref: string;
  booking_type: GuestBookingType;
  edit_token: string;
  submitted_at: string;
  editable_until: string;
  sheets_sync_status: string;
  booking: GuestBookingRecord;
}

export interface EditLookupResponse {
  can_edit: boolean;
  expired: boolean;
  submitted_at: string;
  editable_until: string;
  last_modified_at: string;
  remaining_seconds: number;
  booking: GuestBookingRecord;
}

async function parseApiError(err: unknown): Promise<string> {
  if (err instanceof Error) {
    const idx = err.message.indexOf('{');
    if (idx !== -1) {
      try {
        const parsed = JSON.parse(err.message.slice(idx));
        if (parsed.error) return parsed.error;
      } catch {
        // fall through
      }
    }
    return err.message;
  }
  return 'Request failed. Please try again.';
}

export async function submitGuestBooking(
  payload: GuestBookingPayload,
): Promise<CreateGuestBookingResponse> {
  try {
    return await request<CreateGuestBookingResponse>(resortUrl('guest-bookings'), {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  } catch (err) {
    throw new Error(await parseApiError(err));
  }
}

export async function getGuestBookingForEdit(token: string): Promise<EditLookupResponse> {
  try {
    return await request<EditLookupResponse>(
      resortUrl(`guest-bookings/edit/${encodeURIComponent(token)}`),
    );
  } catch (err) {
    throw new Error(await parseApiError(err));
  }
}

export async function updateGuestBookingByToken(
  token: string,
  payload: GuestBookingPayload,
): Promise<{
  message: string;
  booking_ref: string;
  submitted_at: string;
  last_modified_at: string;
  editable_until: string;
  sheets_sync_status: string;
  booking: GuestBookingRecord;
}> {
  try {
    return await request(resortUrl(`guest-bookings/edit/${encodeURIComponent(token)}`), {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  } catch (err) {
    throw new Error(await parseApiError(err));
  }
}

export async function sendGuestBookingPdfEmail(
  editToken: string,
  pdfBase64: string,
  filename: string,
  isUpdate: boolean = false,
): Promise<{ sent: boolean; email: string }> {
  try {
    return await request<{ sent: boolean; email: string }>(
      resortUrl(`guest-bookings/edit/${encodeURIComponent(editToken)}/send-pdf-email`),
      {
        method: 'POST',
        body: JSON.stringify({
          pdf_base64: pdfBase64,
          filename,
          is_update: isUpdate,
        }),
      },
    );
  } catch (err) {
    throw new Error(await parseApiError(err));
  }
}

export async function getActiveEvents(): Promise<{
  today_ist: string;
  events: EventCampaign[];
}> {
  return request<{ today_ist: string; events: EventCampaign[] }>(resortUrl('events/active'));
}

export function resolveMatchingEvent(
  events: EventCampaign[],
  formType: GuestBookingType,
  checkInDate?: string,
  checkOutDate?: string,
): EventCampaign | null {
  for (const ev of events) {
    if (!ev.is_active) continue;
    if (ev.target_forms !== 'both' && ev.target_forms !== formType) continue;
    if (ev.trigger_mode === 'portal_dates') {
      return ev;
    }
    if (ev.trigger_mode === 'stay_dates' && checkInDate && checkOutDate) {
      if (checkInDate <= ev.end_date && checkOutDate >= ev.start_date) {
        return ev;
      }
    }
  }
  return null;
}
