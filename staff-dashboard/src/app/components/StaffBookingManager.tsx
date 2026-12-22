'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { toast } from 'react-hot-toast';
import {
  getGuestBookingDetail,
  getGuestBookings,
  getSheetsSyncStatusSummary,
  retryAllGuestBookingsSheetsSync,
  retryGuestBookingSheetsSync,
  sendStaffBookingPdfEmail,
  signGuestBookingAsStaff,
  type GuestBookingSubmission,
  type SheetsSyncStatusSummary,
} from '@/lib/api';
import {
  buildBookingPDF,
  DEFAULT_STAFF_DECLARATION,
  TC_TEXT,
} from '@/lib/booking-pdf';
import { useWebSocket } from '@/lib/websocket';
import LiveIndicator from './LiveIndicator';
import SignaturePad, { type SignaturePadHandle } from './SignaturePad';

type FilterTab = 'all' | 'stay_celebration' | 'stay_only';

export default function StaffBookingManager() {
  const [bookings, setBookings] = useState<GuestBookingSubmission[]>([]);
  const [syncSummary, setSyncSummary] = useState<SheetsSyncStatusSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [filterTab, setFilterTab] = useState<FilterTab>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [selectedBooking, setSelectedBooking] = useState<GuestBookingSubmission | null>(null);
  const [loadingDetailId, setLoadingDetailId] = useState<string | null>(null);
  const [generatingPdfId, setGeneratingPdfId] = useState<string | null>(null);
  const [sendingEmailId, setSendingEmailId] = useState<string | null>(null);
  const [retryingSyncId, setRetryingSyncId] = useState<string | null>(null);
  const [retryingAllSync, setRetryingAllSync] = useState(false);

  // Staff Declaration Signing Form State
  const [staffName, setStaffName] = useState('');
  const [staffDeclAccepted, setStaffDeclAccepted] = useState(false);
  const [isSavingStaffSign, setIsSavingStaffSign] = useState(false);
  const [showResignPad, setShowResignPad] = useState(false);
  const [showFullTermsInModal, setShowFullTermsInModal] = useState(false);
  const sigPadRef = useRef<SignaturePadHandle | null>(null);

  const [userRole, setUserRole] = useState<string>('');
  const { messages, isConnected } = useWebSocket();
  const lastWsKeyRef = useRef<string>('');

  const loadAll = useCallback(async () => {
    try {
      const [list, summary] = await Promise.all([
        getGuestBookings(),
        getSheetsSyncStatusSummary().catch(() => null),
      ]);
      setBookings(list);
      if (summary) setSyncSummary(summary);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load guest bookings');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      setUserRole(localStorage.getItem('role') || '');
      setStaffName(localStorage.getItem('username') || '');
    }
    loadAll();
  }, [loadAll]);

  // Real-time WebSocket updates for new/edited/signed bookings
  useEffect(() => {
    if (messages.length === 0) return;
    const last = messages[messages.length - 1];
    const key = `${last.type}_${last.payload?.id || ''}_${last.timestamp}`;
    if (lastWsKeyRef.current === key) return;
    lastWsKeyRef.current = key;

    if (last.type === 'new_guest_booking') {
      const incoming = last.payload as GuestBookingSubmission;
      toast.success(`New booking submitted: ${incoming.guest_name} (${incoming.booking_ref})`);
      setBookings((prev) => {
        if (prev.some((b) => b.id === incoming.id)) return prev;
        return [incoming, ...prev];
      });
      getSheetsSyncStatusSummary().then(setSyncSummary).catch(() => {});
    } else if (
      last.type === 'updated_guest_booking' ||
      last.type === 'staff_signed_guest_booking'
    ) {
      const updated = last.payload as GuestBookingSubmission;
      if (last.type === 'updated_guest_booking') {
        toast.success(`Guest updated booking ${updated.booking_ref}`);
      }
      setBookings((prev) => prev.map((b) => (b.id === updated.id ? { ...b, ...updated } : b)));
      setSelectedBooking((curr) =>
        curr && curr.id === updated.id ? { ...curr, ...updated } : curr,
      );
      getSheetsSyncStatusSummary().then(setSyncSummary).catch(() => {});
    }
  }, [messages]);

  const filteredBookings = useMemo(() => {
    return bookings.filter((b) => {
      if (filterTab !== 'all' && b.booking_type !== filterTab) return false;
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      return (
        b.booking_ref.toLowerCase().includes(q) ||
        b.guest_name.toLowerCase().includes(q) ||
        b.contact_number.toLowerCase().includes(q) ||
        b.email.toLowerCase().includes(q) ||
        b.room_category.toLowerCase().includes(q)
      );
    });
  }, [bookings, filterTab, searchQuery]);

  const openBookingDetail = async (bookingId: string) => {
    setLoadingDetailId(bookingId);
    setStaffDeclAccepted(false);
    setShowResignPad(false);
    setShowFullTermsInModal(false);
    try {
      const full = await getGuestBookingDetail(bookingId);
      setSelectedBooking(full);
      if (full.staff_name) {
        setStaffName(full.staff_name);
      } else if (typeof window !== 'undefined') {
        setStaffName(localStorage.getItem('username') || '');
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to open booking details');
    } finally {
      setLoadingDetailId(null);
    }
  };

  const handleDownloadPdf = async (bookingSummary: GuestBookingSubmission) => {
    setGeneratingPdfId(bookingSummary.id);
    try {
      const full =
        selectedBooking && selectedBooking.id === bookingSummary.id
          ? selectedBooking
          : await getGuestBookingDetail(bookingSummary.id);
      const { doc, filename } = await buildBookingPDF(full);
      doc.save(filename);
      toast.success(`Downloaded ${filename}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to generate PDF');
    } finally {
      setGeneratingPdfId(null);
    }
  };

  const handleSendEmailDirect = async (bookingSummary: GuestBookingSubmission) => {
    setSendingEmailId(bookingSummary.id);
    try {
      const full =
        selectedBooking && selectedBooking.id === bookingSummary.id
          ? selectedBooking
          : await getGuestBookingDetail(bookingSummary.id);
      const { pdfDataUri, filename } = await buildBookingPDF(full);
      const res = await sendStaffBookingPdfEmail(full.id, pdfDataUri, filename);
      toast.success(`Booking PDF emailed directly to ${res.email}`);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'Direct email failed — opening email client fallback.',
      );
      window.location.href = buildMailtoHref(bookingSummary);
    } finally {
      setSendingEmailId(null);
    }
  };

  const normalizeWhatsAppDigits = (rawPhone?: string): string => {
    const trimmed = (rawPhone || '').trim();
    if (!trimmed) return '';
    if (trimmed.startsWith('+')) {
      return trimmed.replace(/\D/g, '');
    }
    let digits = trimmed.replace(/\D/g, '');
    if (digits.length === 11 && digits.startsWith('0')) {
      digits = digits.slice(1);
    }
    if (!digits.startsWith('91') || digits.length === 10) {
      digits = `91${digits}`;
    }
    return digits;
  };

  const formatWhatsAppDisplay = (rawPhone?: string): string => {
    const trimmed = (rawPhone || '').trim();
    if (!trimmed) return '-';
    if (trimmed.startsWith('+')) return trimmed;
    let digits = trimmed.replace(/\D/g, '');
    if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
    if (digits.length === 10) return `+91 ${digits}`;
    if (digits.length === 12 && digits.startsWith('91')) {
      return `+${digits.slice(0, 2)} ${digits.slice(2)}`;
    }
    return `+91 ${trimmed}`;
  };

  const getGuestEditLink = (booking: GuestBookingSubmission): string => {
    if (!booking.edit_token) return '';
    const fallbackOrigin =
      process.env.NEXT_PUBLIC_GUEST_PORTAL_URL ||
      (typeof window !== 'undefined' &&
      (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
        ? 'http://localhost:3000'
        : 'https://master-2.d2445lotdqxfrk.amplifyapp.com');
    const origin = (booking.guest_portal_origin || fallbackOrigin).replace(/\/+$/, '');
    return `${origin}/edit/${booking.edit_token}`;
  };

  const buildWhatsAppHref = (booking: GuestBookingSubmission): string => {
    const digits = normalizeWhatsAppDigits(booking.contact_number);
    const typeLabel =
      booking.booking_type === 'stay_celebration'
        ? 'Guest Stay & Celebration Booking'
        : 'Stay Booking Details';
    const editLink = getGuestEditLink(booking);
    const editSection = editLink
      ? `\n\nYou can view your submitted form and edit your details within 24 hours here:\n${editLink}`
      : '';
    const msg = `Namaste ${booking.guest_name},\n\nThank you for choosing *Buddha Village Resort*. Your *${typeLabel}* (Ref: *${booking.booking_ref}*) for ${booking.check_in_date} to ${booking.check_out_date} (${booking.room_category}) has been verified and counter-signed by our team.${editSection}`;
    return `https://wa.me/${digits}?text=${encodeURIComponent(msg)}`;
  };

  const buildMailtoHref = (booking: GuestBookingSubmission): string => {
    const typeLabel =
      booking.booking_type === 'stay_celebration'
        ? 'Guest Stay & Celebration Booking'
        : 'Stay Booking Details';
    const roomsLine =
      booking.room_names && booking.room_names.length > 0
        ? `${booking.room_category} (${booking.room_names.join(', ')})`
        : booking.room_category;
    const paxLine = `${booking.adults_count} Adult(s), ${booking.children_count} Child(ren)`;
    const editLink = getGuestEditLink(booking);
    const editParagraph = editLink
      ? `\nYou can also view your submitted form and edit your details within 24 hours of submission using this link:\n${editLink}\n`
      : '';

    const subject = `Buddha Village Resort — Confirmed Booking Details (${booking.booking_ref})`;
    const body = `Namaste ${booking.guest_name},

Thank you for choosing Buddha Village Resort, Chikaballapur. We are delighted to host you!

Your ${typeLabel} has been verified and counter-signed by our team. Here is a summary of your booking:

• Booking Reference: ${booking.booking_ref}
• Booking Type: ${typeLabel}
• Check-In Date: ${booking.check_in_date}
• Check-Out Date: ${booking.check_out_date}
• Room Category: ${roomsLine}
• Guests: ${paxLine}
• Food Preference: ${booking.food_preference}
${editParagraph}
Please find your signed Buddha Village booking confirmation PDF attached to this email for your records.

If you need any assistance before your arrival, please feel free to reply to this email or reach out to us on WhatsApp.

Warm regards,
Team Buddha Village Resort
Chikaballapur
Love · Live · Live`;

    return `mailto:${encodeURIComponent(booking.email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  };

  const handleStaffSignSubmit = async () => {
    if (!selectedBooking) return;
    if (!staffName.trim()) {
      toast.error('Please enter the verifying staff member name.');
      return;
    }
    if (!staffDeclAccepted) {
      toast.error('Please accept the Staff Declaration checkbox.');
      return;
    }
    if (!sigPadRef.current || sigPadRef.current.isEmpty()) {
      toast.error('Please draw your staff digital signature.');
      return;
    }

    setIsSavingStaffSign(true);
    try {
      const signatureData = sigPadRef.current.toDataURL();
      const updated = await signGuestBookingAsStaff(selectedBooking.id, {
        staff_name: staffName.trim(),
        staff_declaration_text: DEFAULT_STAFF_DECLARATION,
        staff_signature_data: signatureData,
      });
      setSelectedBooking(updated);
      setBookings((prev) => prev.map((b) => (b.id === updated.id ? { ...b, ...updated } : b)));
      setShowResignPad(false);
      toast.success('Staff declaration signed and saved!');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save staff signature');
    } finally {
      setIsSavingStaffSign(false);
    }
  };

  const handleRetrySingleSync = async (bookingId: string) => {
    setRetryingSyncId(bookingId);
    try {
      const res = await retryGuestBookingSheetsSync(bookingId);
      if (res.synced) {
        toast.success('Synchronised with Google Sheets!');
      } else {
        toast.error(res.error || 'Google Sheets sync not configured yet.');
      }
      if (res.booking) {
        setBookings((prev) =>
          prev.map((b) => (b.id === res.booking.id ? { ...b, ...res.booking } : b)),
        );
        if (selectedBooking?.id === res.booking.id) {
          setSelectedBooking(res.booking);
        }
      }
      getSheetsSyncStatusSummary().then(setSyncSummary).catch(() => {});
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to retry sync');
    } finally {
      setRetryingSyncId(null);
    }
  };

  const handleRetryAllSync = async () => {
    setRetryingAllSync(true);
    try {
      const res = await retryAllGuestBookingsSheetsSync();
      if (!res.sheets_configured) {
        toast.error('Google Sheets credentials are not configured on the backend yet.');
      } else {
        toast.success(`Synchronised ${res.synced} of ${res.attempted} pending booking(s).`);
      }
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Retry sync failed');
    } finally {
      setRetryingAllSync(false);
    }
  };

  const handleSignOut = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('role');
    localStorage.removeItem('username');
    window.location.reload();
  };

  const renderTypeBadge = (type: GuestBookingSubmission['booking_type']) => {
    if (type === 'stay_celebration') {
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-gold/15 text-gold border border-gold/35">
          ✨ Guest Stay &amp; Celebration
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-surface-hover text-foreground border border-border">
        🏡 Stay Booking Details
      </span>
    );
  };

  const renderSheetsBadge = (status: string) => {
    if (status === 'synced') {
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-400 bg-emerald-500/10 border border-emerald-500/25 px-2.5 py-0.5 rounded-full">
          ✓ Sheets Synced
        </span>
      );
    }
    if (status === 'failed') {
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-red-400 bg-red-500/10 border border-red-500/25 px-2.5 py-0.5 rounded-full">
          ✕ Sync Failed
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-300 bg-amber-500/10 border border-amber-500/25 px-2.5 py-0.5 rounded-full">
        ⏳ Sheets Pending
      </span>
    );
  };

  const celebrationCount = bookings.filter((b) => b.booking_type === 'stay_celebration').length;
  const stayOnlyCount = bookings.filter((b) => b.booking_type === 'stay_only').length;

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      {/* ── Top Branded Header ── */}
      <header className="border-b border-surface bg-background-alt/90 backdrop-blur-md sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <img
              src="/logo.png"
              alt="Buddha Village Logo"
              className="h-12 sm:h-14 w-auto object-contain"
              onError={(e) => {
                e.currentTarget.style.display = 'none';
              }}
            />
            <div>
              <h1 className="font-display text-xl sm:text-2xl text-foreground">
                Guest Booking Submissions
              </h1>
              <div className="flex items-center gap-3 mt-0.5">
                <LiveIndicator isConnected={isConnected} />
                {syncSummary && (
                  <span className="text-xs text-foreground-muted">
                    Google Sheets:{' '}
                    {syncSummary.configured ? (
                      <span className="text-emerald-400 font-medium">
                        Connected ({syncSummary.synced_count} synced)
                      </span>
                    ) : (
                      <span className="text-amber-300">
                        Awaiting Credentials ({syncSummary.pending_count + syncSummary.failed_count}{' '}
                        queued in DB)
                      </span>
                    )}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {syncSummary && (syncSummary.pending_count > 0 || syncSummary.failed_count > 0) && (
              <button
                type="button"
                onClick={handleRetryAllSync}
                disabled={retryingAllSync}
                className="px-3.5 py-2 rounded-xl border border-gold/40 text-gold hover:bg-gold/10 text-xs font-semibold transition-colors disabled:opacity-50"
              >
                {retryingAllSync ? 'Syncing...' : '↻ Retry Sheets Sync'}
              </button>
            )}
            {userRole === 'ADMIN' && (
              <>
                <Link
                  href="/admin/events"
                  className="px-3.5 py-2 rounded-xl bg-gold/15 border border-gold/40 hover:bg-gold/25 text-xs font-semibold text-gold transition-colors"
                >
                  📅 Event &amp; Form Calendar
                </Link>
                <Link
                  href="/admin/staff"
                  className="px-3.5 py-2 rounded-xl bg-surface hover:bg-surface-hover text-xs font-medium text-foreground transition-colors"
                >
                  👥 Staff Accounts
                </Link>
              </>
            )}
            <button
              type="button"
              onClick={handleSignOut}
              className="px-3.5 py-2 rounded-xl border border-surface-hover hover:border-red-500/40 text-xs text-foreground-muted hover:text-red-400 transition-colors"
            >
              Sign Out
            </button>
          </div>
        </div>
      </header>

      {/* ── Main Content ── */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-8 py-6 sm:py-8 space-y-6">
        {/* Filter Tabs & Search */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex flex-wrap gap-2">
            {(
              [
                { id: 'all', label: `All Bookings (${bookings.length})` },
                {
                  id: 'stay_celebration',
                  label: `✨ Stay & Celebration (${celebrationCount})`,
                },
                { id: 'stay_only', label: `🏡 Stay Booking Details (${stayOnlyCount})` },
              ] as const
            ).map((tab) => {
              const active = filterTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilterTab(tab.id)}
                  className={`px-4 py-2.5 rounded-xl text-xs sm:text-sm font-medium transition-all ${
                    active
                      ? 'bg-gold text-background font-semibold shadow-sm'
                      : 'bg-surface text-foreground-muted hover:text-foreground hover:bg-surface-hover'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="w-full md:w-80">
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search ref, guest name, phone, room..."
              className="w-full px-4 py-2.5 bg-background-alt border border-surface rounded-xl text-sm text-foreground placeholder:text-foreground-muted/50 focus:outline-none focus:border-gold"
            />
          </div>
        </div>

        {/* Bookings Table / List */}
        {loading ? (
          <div className="glass-panel p-16 text-center space-y-3">
            <div className="w-8 h-8 border-2 border-gold/30 border-t-gold rounded-full animate-spin mx-auto" />
            <p className="text-sm text-foreground-muted">Loading guest booking submissions...</p>
          </div>
        ) : filteredBookings.length === 0 ? (
          <div className="glass-panel p-14 text-center space-y-3">
            <span className="text-4xl block">📋</span>
            <h2 className="font-display text-2xl text-foreground">No Booking Submissions Found</h2>
            <p className="text-sm text-foreground-muted max-w-md mx-auto">
              When guests scan the Buddha Village QR code and submit either booking form, their
              details and signed declarations appear here automatically.
            </p>
          </div>
        ) : (
          <div className="glass-panel overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-surface/80 text-foreground-muted text-xs uppercase tracking-wider border-b border-surface">
                  <tr>
                    <th className="px-5 py-4 font-semibold">Reference &amp; Type</th>
                    <th className="px-5 py-4 font-semibold">Guest &amp; Contact</th>
                    <th className="px-5 py-4 font-semibold">Stay &amp; Room Category</th>
                    <th className="px-5 py-4 font-semibold">Verification &amp; Sync</th>
                    <th className="px-5 py-4 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-surface/70">
                  {filteredBookings.map((booking) => (
                    <tr
                      key={booking.id}
                      className="hover:bg-white/[0.02] transition-colors align-top"
                    >
                      <td className="px-5 py-4 space-y-1.5">
                        <div className="font-mono font-bold text-gold text-sm">
                          {booking.booking_ref}
                        </div>
                        <div>{renderTypeBadge(booking.booking_type)}</div>
                        {booking.event_title && (
                          <div>
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-amber-500/15 text-gold border border-gold/30">
                              ✦ {booking.event_title}
                            </span>
                          </div>
                        )}
                        <div className="text-[11px] text-foreground-muted">
                          Submitted:{' '}
                          {new Date(booking.submitted_at).toLocaleString('en-IN', {
                            dateStyle: 'medium',
                            timeStyle: 'short',
                          })}
                        </div>
                      </td>

                      <td className="px-5 py-4 space-y-1">
                        <div className="font-semibold text-foreground text-base">
                          {booking.guest_name}
                        </div>
                        <div className="text-xs text-emerald-400/90 font-mono">
                          WA: {formatWhatsAppDisplay(booking.contact_number)}
                        </div>
                        <div className="text-xs text-foreground-muted">{booking.email}</div>
                      </td>

                      <td className="px-5 py-4 space-y-1">
                        <div className="text-foreground font-medium">{booking.room_category}</div>
                        {booking.room_names && booking.room_names.length > 0 && (
                          <div className="text-xs text-gold">
                            Rooms: {booking.room_names.join(', ')}
                          </div>
                        )}
                        <div className="text-xs text-foreground-muted">
                          {booking.check_in_date} → {booking.check_out_date}
                        </div>
                        <div className="text-xs text-foreground-muted">
                          {booking.adults_count} Adult(s), {booking.children_count} Child(ren) ·{' '}
                          {booking.food_preference} · {booking.payment_mode}
                        </div>
                      </td>

                      <td className="px-5 py-4 space-y-2">
                        <div>
                          {booking.staff_signed ? (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-400 bg-emerald-500/10 border border-emerald-500/30 px-2.5 py-1 rounded-full">
                              ✓ Staff Signed ({booking.staff_name})
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-xs font-medium text-gold bg-gold/10 border border-gold/30 px-2.5 py-1 rounded-full">
                              ✍️ Needs Staff Signature
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          {renderSheetsBadge(booking.sheets_sync_status)}
                          {booking.sheets_sync_status !== 'synced' && (
                            <button
                              type="button"
                              onClick={() => handleRetrySingleSync(booking.id)}
                              disabled={retryingSyncId === booking.id}
                              className="text-[11px] text-gold hover:underline disabled:opacity-50"
                            >
                              {retryingSyncId === booking.id ? '...' : 'Retry'}
                            </button>
                          )}
                        </div>
                      </td>

                      <td className="px-5 py-4 text-right">
                        <div className="flex items-center justify-end gap-2 flex-wrap">
                          <button
                            type="button"
                            onClick={() => openBookingDetail(booking.id)}
                            disabled={loadingDetailId === booking.id}
                            className="px-3.5 py-2 rounded-xl bg-gold text-background font-semibold text-xs uppercase tracking-wider hover:bg-gold-dark transition-colors disabled:opacity-50"
                          >
                            {loadingDetailId === booking.id
                              ? 'Opening...'
                              : booking.staff_signed
                                ? 'View / Share'
                                : 'Open & Sign'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDownloadPdf(booking)}
                            disabled={generatingPdfId === booking.id}
                            className="px-3.5 py-2 rounded-xl border border-gold/40 text-gold hover:bg-gold/10 font-semibold text-xs uppercase tracking-wider transition-colors disabled:opacity-50"
                          >
                            {generatingPdfId === booking.id ? 'PDF...' : '↓ PDF'}
                          </button>
                          <a
                            href={buildWhatsAppHref(booking)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-3.5 py-2 rounded-xl bg-emerald-600/20 border border-emerald-500/40 text-emerald-300 hover:bg-emerald-600/30 font-semibold text-xs uppercase tracking-wider transition-colors"
                          >
                            💬 Send WhatsApp
                          </a>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </main>

      {/* ── Complete Booking Detail, Staff Signature & PDF Share Modal ── */}
      {selectedBooking && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
          <div className="bg-background-alt border border-surface-hover rounded-3xl w-full max-w-4xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden">
            {/* Modal Header */}
            <div className="px-6 py-5 border-b border-surface flex items-start justify-between gap-4 bg-surface/40">
              <div className="space-y-1.5">
                <div className="flex items-center gap-3 flex-wrap">
                  <span className="font-mono text-lg font-bold text-gold">
                    {selectedBooking.booking_ref}
                  </span>
                  {renderTypeBadge(selectedBooking.booking_type)}
                  {renderSheetsBadge(selectedBooking.sheets_sync_status)}
                </div>
                <h2 className="font-display text-xl sm:text-2xl text-foreground">
                  {selectedBooking.guest_name}
                </h2>
                <p className="text-xs text-foreground-muted">
                  Submitted: {new Date(selectedBooking.submitted_at).toLocaleString('en-IN')}
                  {selectedBooking.edit_count > 0 && (
                    <>
                      {' '}
                      · Last Edited ({selectedBooking.edit_count}x):{' '}
                      {new Date(selectedBooking.last_modified_at).toLocaleString('en-IN')}
                    </>
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedBooking(null)}
                className="p-2 rounded-full text-foreground-muted hover:text-foreground hover:bg-surface transition-colors text-lg"
              >
                ✕
              </button>
            </div>

            {/* Modal Scrollable Body */}
            <div className="flex-1 overflow-y-auto p-6 space-y-8">
              {/* 1. Guest & Stay Details Grid */}
              <section>
                <h3 className="text-xs font-bold uppercase tracking-[0.2em] text-gold mb-4">
                  Guest &amp; Stay Information (Read-Only Guest Submission)
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 bg-surface/40 border border-surface rounded-2xl p-5 text-sm">
                  <div>
                    <span className="text-xs text-foreground-muted block">Booking Name</span>
                    <span className="text-foreground font-medium">{selectedBooking.guest_name}</span>
                  </div>
                  <div>
                    <span className="text-xs text-foreground-muted block">Government ID</span>
                    <span className="text-foreground font-mono">
                      {selectedBooking.gov_id_type}: {selectedBooking.gov_id_number || 'See Photo'}
                    </span>
                  </div>
                  <div>
                    <span className="text-xs text-foreground-muted block">WhatsApp Number</span>
                    <span className="text-foreground font-mono">
                      {formatWhatsAppDisplay(selectedBooking.contact_number)}
                    </span>
                  </div>
                  <div>
                    <span className="text-xs text-foreground-muted block">Email ID</span>
                    <span className="text-foreground break-all">{selectedBooking.email}</span>
                  </div>
                  <div>
                    <span className="text-xs text-foreground-muted block">Emergency Contact</span>
                    <span className="text-foreground">
                      {selectedBooking.emergency_contact_number}
                    </span>
                  </div>
                  <div>
                    <span className="text-xs text-foreground-muted block">Check-In → Check-Out</span>
                    <span className="text-foreground font-medium">
                      {selectedBooking.check_in_date} → {selectedBooking.check_out_date}
                    </span>
                  </div>
                  <div>
                    <span className="text-xs text-foreground-muted block">Number of Pax</span>
                    <span className="text-foreground">
                      {selectedBooking.adults_count} Adult(s), {selectedBooking.children_count}{' '}
                      Child(ren)
                    </span>
                  </div>
                  <div>
                    <span className="text-xs text-foreground-muted block">Room Category</span>
                    <span className="text-gold font-medium">
                      {selectedBooking.room_category}
                      {selectedBooking.room_names?.length
                        ? ` (${selectedBooking.room_names.join(', ')})`
                        : ''}
                    </span>
                  </div>
                  <div>
                    <span className="text-xs text-foreground-muted block">
                      Food Preference &amp; Payment
                    </span>
                    <span className="text-foreground">
                      {selectedBooking.food_preference} · {selectedBooking.payment_mode}
                    </span>
                  </div>
                  {selectedBooking.booking_type === 'stay_celebration' && (
                    <>
                      <div>
                        <span className="text-xs text-foreground-muted block">Advance Amount</span>
                        <span className="text-foreground font-semibold">
                          ₹{(selectedBooking.advance_amount ?? 0).toLocaleString('en-IN')}
                        </span>
                      </div>
                      <div>
                        <span className="text-xs text-foreground-muted block">Balance Amount</span>
                        <span className="text-gold font-semibold">
                          ₹{(selectedBooking.balance_amount ?? 0).toLocaleString('en-IN')}
                        </span>
                      </div>
                    </>
                  )}
                  <div className="sm:col-span-2 lg:col-span-3">
                    <span className="text-xs text-foreground-muted block">
                      Special Request / Attention
                    </span>
                    <span className="text-foreground">
                      {selectedBooking.special_requests || 'None'}
                    </span>
                  </div>
                </div>
              </section>

              {/* 2. Celebration Information (Form 1 Only) */}
              {selectedBooking.booking_type === 'stay_celebration' && (
                <section>
                  <h3 className="text-xs font-bold uppercase tracking-[0.2em] text-gold mb-4">
                    Celebration Booking Details
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 bg-gold/[0.04] border border-gold/25 rounded-2xl p-5 text-sm">
                    <div>
                      <span className="text-xs text-foreground-muted block">Cake Flavour</span>
                      <span className="text-foreground font-medium">
                        {selectedBooking.cake_flavour}
                      </span>
                    </div>
                    <div>
                      <span className="text-xs text-foreground-muted block">Name on the Cake</span>
                      <span className="text-foreground font-medium">
                        {selectedBooking.name_on_cake}
                      </span>
                    </div>
                    <div>
                      <span className="text-xs text-foreground-muted block">
                        Celebration Date &amp; Slot
                      </span>
                      <span className="text-gold font-medium">
                        {selectedBooking.celebration_date} at {selectedBooking.celebration_time_slot}
                      </span>
                    </div>
                    <div>
                      <span className="text-xs text-foreground-muted block">Celebration Venue</span>
                      <span className="text-foreground">
                        {selectedBooking.celebration_venue || '-'}
                      </span>
                    </div>
                    <div>
                      <span className="text-xs text-foreground-muted block">
                        Candlelight Dinner
                      </span>
                      <span className="text-foreground font-medium">
                        {selectedBooking.candlelight_dinner}
                      </span>
                    </div>
                    <div>
                      <span className="text-xs text-foreground-muted block">
                        Mobile Photo &amp; Video
                      </span>
                      <span className="text-foreground">{selectedBooking.mobile_photo_video}</span>
                    </div>
                    <div className="sm:col-span-2 lg:col-span-3">
                      <span className="text-xs text-foreground-muted block">
                        Celebration Details
                      </span>
                      <span className="text-foreground">{selectedBooking.celebration_details}</span>
                    </div>
                  </div>
                </section>
              )}

              {/* Seasonal Event / Festive Answers (when submitted during an Event Campaign) */}
              {(selectedBooking.event_title ||
                (selectedBooking.event_answers && selectedBooking.event_answers.length > 0)) && (
                <section>
                  <h3 className="text-xs font-bold uppercase tracking-[0.2em] text-gold mb-4">
                    Seasonal Event / Festive Details
                    {selectedBooking.event_title ? ` — ${selectedBooking.event_title}` : ''}
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-gold/[0.05] border border-gold/30 rounded-2xl p-5 text-sm">
                    {selectedBooking.event_title && (
                      <div>
                        <span className="text-xs text-foreground-muted block">Event Campaign</span>
                        <span className="text-gold font-semibold">
                          ✦ {selectedBooking.event_title}
                        </span>
                      </div>
                    )}
                    {(selectedBooking.event_answers || []).map((ans) => (
                      <div key={ans.field_id}>
                        <span className="text-xs text-foreground-muted block">{ans.label}</span>
                        <span className="text-foreground font-medium">{ans.answer}</span>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Optional Uploaded Gov ID Photo */}
              {selectedBooking.gov_id_image && (
                <section>
                  <h3 className="text-xs font-bold uppercase tracking-[0.2em] text-gold mb-3">
                    Uploaded Government ID Proof
                  </h3>
                  <div className="bg-black/40 border border-surface rounded-2xl p-4 inline-block">
                    <img
                      src={selectedBooking.gov_id_image}
                      alt="Government ID"
                      className="max-h-56 rounded-lg object-contain"
                    />
                  </div>
                </section>
              )}

              {/* 3. Guest Terms Acceptance & Signature */}
              <section className="space-y-4">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <h3 className="text-xs font-bold uppercase tracking-[0.2em] text-gold">
                    Guest Accepted Terms &amp; Digital Signature
                  </h3>
                  <button
                    type="button"
                    onClick={() => setShowFullTermsInModal(!showFullTermsInModal)}
                    className="text-xs text-gold hover:underline"
                  >
                    {showFullTermsInModal
                      ? 'Hide 28-Point Terms & Conditions'
                      : 'View Attached 28-Point Terms & Conditions'}
                  </button>
                </div>

                {showFullTermsInModal && (
                  <div className="max-h-56 overflow-y-auto bg-background border border-surface rounded-2xl p-4 text-xs text-foreground/80 whitespace-pre-line leading-relaxed">
                    {TC_TEXT}
                  </div>
                )}

                <div className="bg-surface/40 border border-surface rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
                  <div className="space-y-1 text-xs text-foreground-muted">
                    <p className="text-emerald-400 font-semibold text-sm">
                      ✓ Guest Accepted All 28 Clauses ({selectedBooking.tc_version})
                    </p>
                    <p>
                      Accepted Timestamp:{' '}
                      <span className="text-foreground">
                        {new Date(selectedBooking.agreed_at).toLocaleString('en-IN')}
                      </span>
                    </p>
                    <p>
                      Form Version:{' '}
                      <span className="text-foreground font-mono">
                        {selectedBooking.form_version}
                      </span>
                    </p>
                    <p>
                      Client IP:{' '}
                      <span className="text-foreground font-mono">
                        {selectedBooking.ip_address}
                      </span>
                    </p>
                  </div>

                  {selectedBooking.guest_signature_data && (
                    <div className="bg-white rounded-xl p-3 self-start">
                      <img
                        src={selectedBooking.guest_signature_data}
                        alt="Guest Signature"
                        className="h-20 w-auto object-contain"
                      />
                    </div>
                  )}
                </div>
              </section>

              {/* 4. Staff Declaration & Counter-Signature (Stored Separately from Guest Submission) */}
              <section className="pt-4 border-t border-surface space-y-4">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <h3 className="text-xs font-bold uppercase tracking-[0.2em] text-gold">
                    Staff Declaration &amp; Counter-Signature
                  </h3>
                  {selectedBooking.staff_signed && !showResignPad && (
                    <button
                      type="button"
                      onClick={() => setShowResignPad(true)}
                      className="text-xs text-foreground-muted hover:text-gold underline"
                    >
                      Update Staff Signature
                    </button>
                  )}
                </div>

                {selectedBooking.staff_signed && !showResignPad ? (
                  <div className="bg-emerald-500/[0.06] border border-emerald-500/30 rounded-2xl p-5 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="space-y-1.5 text-xs">
                        <p className="text-emerald-400 font-semibold text-sm">
                          ✓ Counter-Signed by {selectedBooking.staff_name}
                        </p>
                        <p className="text-foreground/80 leading-relaxed max-w-xl">
                          {selectedBooking.staff_declaration_text || DEFAULT_STAFF_DECLARATION}
                        </p>
                        <p className="text-foreground-muted">
                          Signed Timestamp:{' '}
                          <span className="text-foreground">
                            {selectedBooking.staff_signed_at
                              ? new Date(selectedBooking.staff_signed_at).toLocaleString('en-IN')
                              : 'Recorded'}
                          </span>
                        </p>
                      </div>
                      {selectedBooking.staff_signature_data && (
                        <div className="bg-white rounded-xl p-3 self-start">
                          <img
                            src={selectedBooking.staff_signature_data}
                            alt="Staff Signature"
                            className="h-20 w-auto object-contain"
                          />
                        </div>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="bg-surface/50 border border-gold/30 rounded-2xl p-5 space-y-4">
                    <div>
                      <label className="block text-xs font-semibold uppercase tracking-wider text-foreground mb-2">
                        Verifying Staff Member Name *
                      </label>
                      <input
                        type="text"
                        value={staffName}
                        onChange={(e) => setStaffName(e.target.value)}
                        placeholder="Enter your full name (e.g. Reception Manager)"
                        className="w-full sm:max-w-sm px-4 py-2.5 bg-background-alt border border-surface rounded-xl text-sm text-foreground focus:outline-none focus:border-gold"
                      />
                    </div>

                    <label className="flex items-start gap-3 p-3.5 rounded-xl bg-background-alt border border-surface cursor-pointer">
                      <input
                        type="checkbox"
                        checked={staffDeclAccepted}
                        onChange={(e) => setStaffDeclAccepted(e.target.checked)}
                        className="mt-1 h-4 w-4 accent-[#FFCB2B]"
                      />
                      <span className="text-xs text-foreground/90 leading-relaxed">
                        <strong className="text-gold">Staff Declaration:</strong>{' '}
                        {DEFAULT_STAFF_DECLARATION}
                      </span>
                    </label>

                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold uppercase tracking-wider text-foreground">
                          Draw Staff Signature *
                        </span>
                        <button
                          type="button"
                          onClick={() => sigPadRef.current?.clear()}
                          className="text-xs text-red-400 hover:text-red-300 px-2.5 py-1 rounded border border-red-500/25"
                        >
                          Clear
                        </button>
                      </div>
                      <SignaturePad ref={sigPadRef} />
                    </div>

                    <div className="flex items-center gap-3 pt-1">
                      <button
                        type="button"
                        onClick={handleStaffSignSubmit}
                        disabled={isSavingStaffSign}
                        className="px-5 py-3 rounded-xl bg-gold text-background font-bold text-xs uppercase tracking-wider hover:bg-gold-dark transition-colors disabled:opacity-50"
                      >
                        {isSavingStaffSign
                          ? 'Saving Staff Signature...'
                          : 'Sign & Save Staff Declaration'}
                      </button>
                      {showResignPad && (
                        <button
                          type="button"
                          onClick={() => setShowResignPad(false)}
                          className="px-4 py-3 rounded-xl border border-surface text-xs text-foreground-muted hover:text-foreground"
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </section>

              {/* 5. Download & Share PDF Section */}
              <section className="pt-4 border-t border-surface space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-[0.2em] text-gold">
                  Download &amp; Share Completed PDF with Guest
                </h3>
                <p className="text-xs text-foreground-muted">
                  Download the branded Buddha Village PDF (includes all guest details, 28-point
                  Terms &amp; Conditions, guest signature, and staff counter-signature) and share it
                  via the guest&apos;s preferred channel:
                </p>
                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => handleDownloadPdf(selectedBooking)}
                    disabled={generatingPdfId === selectedBooking.id}
                    className="px-5 py-3 rounded-xl bg-gold text-background font-bold text-xs uppercase tracking-wider hover:bg-gold-dark transition-colors disabled:opacity-50"
                  >
                    {generatingPdfId === selectedBooking.id
                      ? 'Generating PDF...'
                      : selectedBooking.staff_signed
                        ? '↓ Download Final Signed PDF'
                        : '↓ Download Guest Booking PDF'}
                  </button>

                  <a
                    href={buildWhatsAppHref(selectedBooking)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-4 py-3 rounded-xl bg-emerald-600/20 border border-emerald-500/40 text-emerald-300 hover:bg-emerald-600/30 font-semibold text-xs uppercase tracking-wider transition-colors"
                  >
                    💬 Send WhatsApp
                  </a>

                  <button
                    type="button"
                    onClick={() => handleSendEmailDirect(selectedBooking)}
                    disabled={sendingEmailId === selectedBooking.id}
                    className="px-4 py-3 rounded-xl bg-surface border border-surface-hover text-foreground hover:border-gold/50 font-semibold text-xs uppercase tracking-wider transition-colors disabled:opacity-50"
                  >
                    {sendingEmailId === selectedBooking.id
                      ? '✉️ Sending PDF Email...'
                      : '✉️ Send on Email'}
                  </button>
                </div>
              </section>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
