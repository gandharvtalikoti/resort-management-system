'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { getGuestBookingForEdit, type EditLookupResponse } from '@/lib/api';
import StayCelebrationForm from '@/components/StayCelebrationForm';
import StayOnlyForm from '@/components/StayOnlyForm';

export default function EditGuestBookingPage() {
  const params = useParams<{ token: string }>();
  const token = typeof params?.token === 'string' ? params.token : '';

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [data, setData] = useState<EditLookupResponse | null>(null);

  useEffect(() => {
    if (!token) return;
    let active = true;
    async function load() {
      try {
        const res = await getGuestBookingForEdit(token);
        if (active) setData(res);
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Unable to load booking record.');
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [token]);

  if (loading) {
    return (
      <main className="min-h-screen flex items-center justify-center p-6">
        <div className="text-center space-y-4">
          <div className="w-10 h-10 border-2 border-gold/30 border-t-gold rounded-full animate-spin mx-auto" />
          <p className="text-xs uppercase tracking-widest text-foreground-muted">
            Verifying Secure Booking Link...
          </p>
        </div>
      </main>
    );
  }

  if (error || !data) {
    return (
      <main className="min-h-screen flex items-center justify-center p-6">
        <div className="glass-panel rounded-3xl p-8 max-w-md w-full text-center space-y-4">
          <img
            src="/logo.png"
            alt="Buddha Village Logo"
            className="h-14 w-auto object-contain mx-auto"
          />
          <h1 className="font-display text-2xl text-foreground">Invalid or Expired Link</h1>
          <p className="text-sm text-foreground-muted">
            {error || 'We could not locate a booking for this link.'}
          </p>
          <Link
            href="/"
            className="inline-block mt-4 py-3 px-6 rounded-xl bg-gold text-background font-bold text-xs uppercase tracking-wider"
          >
            Return to Booking Home
          </Link>
        </div>
      </main>
    );
  }

  // After 24 hours, editing is strictly blocked on both backend and UI
  if (!data.can_edit || data.expired) {
    return (
      <main className="min-h-screen flex items-center justify-center p-6">
        <div className="glass-panel-heavy rounded-3xl p-8 max-w-lg w-full text-center space-y-5">
          <img
            src="/logo.png"
            alt="Buddha Village Logo"
            className="h-16 w-auto object-contain mx-auto"
          />
          <div className="w-14 h-14 rounded-full bg-amber-500/15 border border-amber-500/40 flex items-center justify-center mx-auto text-2xl">
            🔒
          </div>
          <div>
            <span className="text-[10px] font-semibold uppercase tracking-[0.22em] text-gold">
              Editing Locked
            </span>
            <h1 className="font-display text-2xl text-foreground mt-1">
              24-Hour Editing Window Closed
            </h1>
            <p className="text-sm text-foreground-muted mt-2 leading-relaxed">
              Guest booking submissions can only be modified within 24 hours of the original
              submission. Please contact Buddha Village reception if you need any assistance.
            </p>
          </div>

          <div className="bg-background-alt border border-surface rounded-2xl p-4 text-left text-xs space-y-2">
            <div className="flex justify-between">
              <span className="text-foreground-muted">Booking Reference</span>
              <span className="font-mono font-bold text-gold">{data.booking.booking_ref}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-foreground-muted">Booking Name</span>
              <span className="text-foreground">{data.booking.guest_name}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-foreground-muted">Submitted On</span>
              <span className="text-foreground">
                {new Date(data.submitted_at).toLocaleString('en-IN')}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-foreground-muted">Edit Window Closed On</span>
              <span className="text-foreground">
                {new Date(data.editable_until).toLocaleString('en-IN')}
              </span>
            </div>
          </div>

          <Link
            href="/"
            className="inline-block py-3 px-6 rounded-xl border border-gold text-gold font-bold text-xs uppercase tracking-wider hover:bg-gold/10 transition-colors"
          >
            Back to Buddha Village Home
          </Link>
        </div>
      </main>
    );
  }

  const hoursLeft = Math.max(0, Math.floor(data.remaining_seconds / 3600));
  const minsLeft = Math.max(0, Math.floor((data.remaining_seconds % 3600) / 60));

  return (
    <div>
      {/* Top 24h Window Banner */}
      <div className="bg-gold/10 border-b border-gold/30 py-2.5 px-4 text-center text-xs text-foreground">
        <span className="font-semibold text-gold">24-Hour Edit Window Active</span> · Reference{' '}
        <span className="font-mono font-bold text-gold">{data.booking.booking_ref}</span> ·{' '}
        <span>
          {hoursLeft}h {minsLeft}m remaining (until{' '}
          {new Date(data.editable_until).toLocaleString('en-IN', {
            dateStyle: 'short',
            timeStyle: 'short',
          })}
          )
        </span>
      </div>

      {data.booking.booking_type === 'stay_celebration' ? (
        <StayCelebrationForm
          mode="edit"
          editToken={token}
          initialBooking={data.booking}
        />
      ) : (
        <StayOnlyForm mode="edit" editToken={token} initialBooking={data.booking} />
      )}
    </div>
  );
}
