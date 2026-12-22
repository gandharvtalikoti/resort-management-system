'use client';

import { useState } from 'react';
import Link from 'next/link';

interface BookingConfirmationViewProps {
  bookingRef: string;
  bookingType: 'stay_celebration' | 'stay_only';
  guestName: string;
  guestEmail?: string;
  emailStatus?: 'sending' | 'sent' | 'failed';
  submittedAt: string;
  editableUntil: string;
  editToken?: string;
  isUpdate?: boolean;
}

export default function BookingConfirmationView({
  bookingRef,
  bookingType,
  guestName,
  guestEmail,
  emailStatus,
  submittedAt,
  editableUntil,
  editToken,
  isUpdate = false,
}: BookingConfirmationViewProps) {
  const [copied, setCopied] = useState(false);

  const editUrl =
    typeof window !== 'undefined' && editToken
      ? `${window.location.origin}/edit/${editToken}`
      : editToken
        ? `/edit/${editToken}`
        : '';

  const typeLabel =
    bookingType === 'stay_celebration'
      ? 'Guest Stay & Celebration Booking'
      : 'Stay Booking Details';

  const handleCopy = async () => {
    if (!editUrl) return;
    try {
      await navigator.clipboard.writeText(editUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <main className="min-h-screen flex items-center justify-center p-4 sm:p-6">
      <div className="glass-panel-heavy rounded-3xl p-6 sm:p-10 w-full max-w-xl animate-slide-up my-6">
        <div className="text-center mb-8">
          <img
            src="/logo.png"
            alt="Buddha Village Logo"
            className="h-16 w-auto object-contain mx-auto mb-5"
            onError={(e) => {
              e.currentTarget.style.display = 'none';
            }}
          />
          <div className="w-16 h-16 rounded-full bg-gold/15 border border-gold/40 flex items-center justify-center mx-auto mb-4">
            <svg
              className="w-8 h-8 text-gold"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2.5}
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
            </svg>
          </div>
          <span className="text-[11px] uppercase tracking-[0.2em] text-gold font-semibold">
            {isUpdate ? 'Booking Updated Successfully' : 'Booking Submitted Successfully'}
          </span>
          <h1 className="font-display text-2xl sm:text-3xl text-foreground mt-1">
            Thank You, {guestName}
          </h1>
          <p className="text-sm text-foreground-muted mt-2">
            Your {typeLabel.toLowerCase()} details and signed declaration have been securely recorded.
          </p>
          {guestEmail && emailStatus && (
            <div className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs border bg-surface/60 border-gold/30 text-foreground">
              {emailStatus === 'sending' && (
                <>
                  <span className="w-3 h-3 border-2 border-gold/30 border-t-gold rounded-full animate-spin" />
                  <span>
                    Generating &amp; emailing PDF copy to <strong className="text-gold">{guestEmail}</strong>...
                  </span>
                </>
              )}
              {emailStatus === 'sent' && (
                <span className="text-emerald-400">
                  ✓ Signed booking PDF copy emailed to <strong>{guestEmail}</strong>
                </span>
              )}
              {emailStatus === 'failed' && (
                <span className="text-amber-300">
                  Booking saved — email copy could not be delivered to {guestEmail}
                </span>
              )}
            </div>
          )}
        </div>

        {/* Booking Reference Card */}
        <div className="bg-background-alt border border-gold/30 rounded-2xl p-5 mb-6 space-y-3">
          <div className="flex items-center justify-between flex-wrap gap-2 pb-3 border-b border-surface">
            <span className="text-xs uppercase tracking-widest text-foreground-muted">
              Booking Reference
            </span>
            <span className="font-mono text-lg font-bold text-gold tracking-wider">
              {bookingRef}
            </span>
          </div>
          <div className="flex items-center justify-between text-xs">
            <span className="text-foreground-muted">Booking Type</span>
            <span className="text-foreground font-medium">{typeLabel}</span>
          </div>
          <div className="flex items-center justify-between text-xs">
            <span className="text-foreground-muted">Original Submission</span>
            <span className="text-foreground">
              {new Date(submittedAt).toLocaleString('en-IN', {
                dateStyle: 'medium',
                timeStyle: 'short',
              })}
            </span>
          </div>
          <div className="flex items-center justify-between text-xs">
            <span className="text-foreground-muted">24-Hour Edit Window Until</span>
            <span className="text-gold font-medium">
              {new Date(editableUntil).toLocaleString('en-IN', {
                dateStyle: 'medium',
                timeStyle: 'short',
              })}
            </span>
          </div>
        </div>

        {/* 24-Hour Secure Edit Link */}
        {editToken && (
          <div className="bg-surface/60 border border-surface-hover rounded-2xl p-5 mb-6 space-y-3">
            <div className="flex items-center gap-2">
              <span className="text-gold text-base">🔐</span>
              <h2 className="text-sm font-semibold text-foreground uppercase tracking-wider">
                24-Hour Secure Editing Link
              </h2>
            </div>
            <p className="text-xs text-foreground-muted leading-relaxed">
              Save or bookmark this private link if you need to make any corrections within 24 hours
              of your original submission. After 24 hours, editing is automatically locked.
            </p>
            <div className="bg-background-alt border border-surface rounded-xl p-3 font-mono text-[11px] text-foreground/80 break-all">
              {editUrl}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <button
                type="button"
                onClick={handleCopy}
                className="w-full py-2.5 px-4 rounded-xl bg-gold text-background font-semibold text-xs uppercase tracking-wider hover:bg-gold-dark transition-colors"
              >
                {copied ? '✓ Edit Link Copied' : 'Copy Edit Link'}
              </button>
              <Link
                href={`/edit/${editToken}`}
                className="w-full py-2.5 px-4 rounded-xl border border-gold text-gold font-semibold text-xs uppercase tracking-wider text-center hover:bg-gold/10 transition-colors"
              >
                View / Edit Details
              </Link>
            </div>
          </div>
        )}

        <div className="text-center pt-2">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-xs text-foreground-muted hover:text-gold uppercase tracking-widest transition-colors"
          >
            ← Back to Buddha Village Booking Home
          </Link>
        </div>
      </div>
    </main>
  );
}
