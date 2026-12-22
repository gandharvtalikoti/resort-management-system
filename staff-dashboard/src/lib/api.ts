import { Order, ServiceTicket, TaskStatus } from './types';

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

function getAuthHeader(): Record<string, string> {
  if (typeof window !== 'undefined') {
    const token = localStorage.getItem('token');
    if (token) {
      return { Authorization: `Bearer ${token}` };
    }
  }
  return {};
}

async function apiFetch<T>(path: string, options?: RequestInit, isGlobal: boolean = false): Promise<T> {
  const baseUrl = getBaseUrl();
  const url = isGlobal ? `${baseUrl}${path}` : `${baseUrl}/resorts/${RESORT_ID}${path}`;
  const res = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
      ...getAuthHeader(),
      ...options?.headers,
    },
    ...options,
  });

  if (!res.ok) {
    if (res.status === 401 && typeof window !== 'undefined') {
      localStorage.removeItem('token');
      localStorage.removeItem('role');
      window.location.reload();
    }
    const errorBody = await res.text().catch(() => 'Unknown error');
    throw new Error(`API Error ${res.status}: ${errorBody}`);
  }

  return res.json();
}

// --- Auth & Admin ---

export async function login(username: string, password: string):Promise<any> {
  return apiFetch('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username, password })
  }, true);
}

export async function getStaff(): Promise<any[]> {
  return apiFetch('/admin/staff', {}, true);
}

export async function createStaff(username: string, password: string, role: string): Promise<any> {
  return apiFetch('/admin/staff', {
    method: 'POST',
    body: JSON.stringify({ username, password, role })
  }, true);
}

export async function deleteStaff(id: string): Promise<any> {
  return apiFetch(`/admin/staff/${id}`, {
    method: 'DELETE',
  }, true);
}


// --- Menu Management ---

export async function getMenuItems(): Promise<any[]> {
  return apiFetch('/menu');
}

export async function createMenuItem(item: any): Promise<any> {
  return apiFetch('/admin/menu', {
    method: 'POST',
    body: JSON.stringify(item)
  }, true);
}

export async function updateMenuItem(id: string, item: any): Promise<any> {
  return apiFetch(`/admin/menu/${id}`, {
    method: 'PUT',
    body: JSON.stringify(item)
  }, true);
}

export async function deleteMenuItem(id: string): Promise<any> {
  const url = `${getBaseUrl()}/admin/menu/${id}`;
  const res = await fetch(url, {
    method: 'DELETE',
    headers: getAuthHeader()
  });
  if (!res.ok) {
    throw new Error(`API Error ${res.status}`);
  }
}

// --- Resort Data ---

export async function getOrders(): Promise<Order[]> {
  return apiFetch<Order[]>('/orders');
}

export async function getTickets(): Promise<ServiceTicket[]> {
  return apiFetch<ServiceTicket[]>('/tickets');
}

export async function getBill(roomId: string): Promise<any> {
  const [orders, tickets] = await Promise.all([
    apiFetch<Order[]>(`/orders?room_id=${encodeURIComponent(roomId)}`),
    apiFetch<ServiceTicket[]>(`/tickets?room_id=${encodeURIComponent(roomId)}`)
  ]);
  return { orders, tickets };
}

export async function updateOrderStatus(
  orderId: string,
  status: TaskStatus,
  assignee?: string
): Promise<Order> {
  return apiFetch<Order>(`/orders/${orderId}`, {
    method: 'PATCH',
    body: JSON.stringify({ status, ...(assignee && { assignee }) }),
  });
}

export async function updateTicketStatus(
  ticketId: string,
  status: TaskStatus,
  assignee?: string
): Promise<ServiceTicket> {
  return apiFetch<ServiceTicket>(`/tickets/${ticketId}`, {
    method: 'PATCH',
    body: JSON.stringify({ status, ...(assignee && { assignee }) }),
  });
}

export async function getAnalytics(): Promise<Record<string, unknown>> {
  return apiFetch<Record<string, unknown>>('/analytics');
}

// --- Consents & Sessions ---

export async function getConsents(): Promise<any[]> {
  return apiFetch<any[]>('/consents');
}

export async function getActiveSessions(): Promise<any[]> {
  return apiFetch<any[]>('/sessions');
}

export async function getBookings(): Promise<any[]> {
  return apiFetch<any[]>('/bookings');
}

export async function checkoutRoom(roomId: string): Promise<any> {
  return apiFetch<any>(`/sessions/${roomId}/checkout`, {
    method: 'POST'
  });
}

// --- Bills ---

export async function getBills(): Promise<any[]> {
  return apiFetch<any[]>('/bills');
}

export async function getLiveBill(roomId: string): Promise<any> {
  return apiFetch<any>(`/sessions/${roomId}/bill`);
}

// --- Guest Booking Submissions (Form 1 & Form 2) ---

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
  created_at?: string;
  updated_at?: string;
}

export interface GuestBookingSubmission {
  id: string;
  resort_id: string;
  booking_ref: string;
  booking_type: 'stay_celebration' | 'stay_only';
  edit_token?: string;
  guest_portal_origin?: string;
  event_id?: string;
  event_title?: string;
  event_answers?: CustomFieldAnswer[];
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
  food_preference: string;
  special_requests: string;
  payment_mode: string;
  emergency_contact_number: string;

  // Form 1 celebration & payment fields
  cake_flavour?: string;
  name_on_cake?: string;
  celebration_venue?: string;
  celebration_details?: string;
  celebration_date?: string;
  celebration_time_slot?: string;
  candlelight_dinner?: string;
  advance_amount?: number;
  balance_amount?: number;
  mobile_photo_video?: string;

  // Guest Terms & Signature
  terms_accepted: boolean;
  tc_version: string;
  form_version: string;
  guest_signature_data: string;
  agreed_at: string;
  ip_address: string;
  user_agent: string;

  // Audit timestamps
  submitted_at: string;
  editable_until: string;
  last_modified_at: string;
  edit_count: number;

  // Staff Declaration & Signature
  staff_signed: boolean;
  staff_name?: string;
  staff_username?: string;
  staff_declaration_text?: string;
  staff_signature_data?: string;
  staff_signed_at?: string;

  // Google Sheets Sync
  sheets_sync_status: string;
  sheets_row_number?: number;
  sheets_tab_name?: string;
  sheets_last_error?: string;
  sheets_synced_at?: string;
}

export interface SheetsSyncStatusSummary {
  configured: boolean;
  mode: string;
  synced_count: number;
  pending_count: number;
  failed_count: number;
}

export async function getGuestBookings(bookingType?: string): Promise<GuestBookingSubmission[]> {
  const query = bookingType ? `?booking_type=${encodeURIComponent(bookingType)}` : '';
  return apiFetch<GuestBookingSubmission[]>(`/guest-bookings${query}`);
}

export async function getGuestBookingDetail(bookingId: string): Promise<GuestBookingSubmission> {
  return apiFetch<GuestBookingSubmission>(`/guest-bookings/${encodeURIComponent(bookingId)}`);
}

export async function signGuestBookingAsStaff(
  bookingId: string,
  payload: {
    staff_name: string;
    staff_declaration_text: string;
    staff_signature_data: string;
  },
): Promise<GuestBookingSubmission> {
  return apiFetch<GuestBookingSubmission>(
    `/guest-bookings/${encodeURIComponent(bookingId)}/staff-sign`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  );
}

export async function retryGuestBookingSheetsSync(bookingId: string): Promise<{
  synced: boolean;
  sheets_configured: boolean;
  sheets_sync_status: string;
  error?: string;
  booking: GuestBookingSubmission;
}> {
  return apiFetch(`/guest-bookings/${encodeURIComponent(bookingId)}/retry-sync`, {
    method: 'POST',
  });
}

export async function retryAllGuestBookingsSheetsSync(): Promise<{
  attempted: number;
  synced: number;
  sheets_configured: boolean;
  mode: string;
  last_error?: string;
}> {
  return apiFetch('/guest-bookings/retry-sync-all', {
    method: 'POST',
  });
}

export async function getSheetsSyncStatusSummary(): Promise<SheetsSyncStatusSummary> {
  return apiFetch<SheetsSyncStatusSummary>('/guest-bookings-sync-status');
}

export async function sendStaffBookingPdfEmail(
  bookingId: string,
  pdfBase64: string,
  filename: string,
): Promise<{ sent: boolean; email: string }> {
  return apiFetch<{ sent: boolean; email: string }>(
    `/guest-bookings/${encodeURIComponent(bookingId)}/send-email`,
    {
      method: 'POST',
      body: JSON.stringify({
        pdf_base64: pdfBase64,
        filename,
      }),
    },
  );
}

// --- Seasonal Event & Dynamic Form Calendar ---

export type EventCampaignPayload = Omit<EventCampaign, 'id' | 'resort_id' | 'created_at' | 'updated_at'>;

export async function getEventCampaigns(): Promise<{
  today_ist: string;
  events: EventCampaign[];
}> {
  return apiFetch<{ today_ist: string; events: EventCampaign[] }>('/events');
}

export async function createEventCampaign(payload: EventCampaignPayload): Promise<EventCampaign> {
  return apiFetch<EventCampaign>('/events', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateEventCampaign(
  eventId: string,
  payload: EventCampaignPayload,
): Promise<EventCampaign> {
  return apiFetch<EventCampaign>(`/events/${encodeURIComponent(eventId)}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export async function toggleEventCampaignActive(
  eventId: string,
  isActive: boolean,
): Promise<EventCampaign> {
  return apiFetch<EventCampaign>(`/events/${encodeURIComponent(eventId)}/toggle`, {
    method: 'PATCH',
    body: JSON.stringify({ is_active: isActive }),
  });
}

export async function deleteEventCampaign(eventId: string): Promise<{ deleted: boolean }> {
  return apiFetch<{ deleted: boolean }>(`/events/${encodeURIComponent(eventId)}`, {
    method: 'DELETE',
  });
}
