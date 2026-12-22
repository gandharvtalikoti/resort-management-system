'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { getActiveEvents, type EventCampaign } from '@/lib/api';

export default function HomePage() {
  const [portalEvents, setPortalEvents] = useState<EventCampaign[]>([]);

  useEffect(() => {
    getActiveEvents()
      .then((res) => {
        const activePortal = (res.events || []).filter(
          (ev) => ev.is_active && ev.trigger_mode === 'portal_dates',
        );
        setPortalEvents(activePortal);
      })
      .catch(() => {});
  }, []);

  const heroEvent = portalEvents[0] ?? null;
  const form1Event =
    portalEvents.find(
      (e) => e.target_forms === 'both' || e.target_forms === 'stay_celebration',
    ) ?? null;
  const form2Event =
    portalEvents.find((e) => e.target_forms === 'both' || e.target_forms === 'stay_only') ??
    null;

  return (
    <main className="min-h-screen flex items-center justify-center p-4 sm:p-6">
      <div className="glass-panel rounded-3xl p-6 sm:p-12 w-full max-w-2xl animate-fade-in my-6">
        {/* Buddha Village Branding */}
        <div className="text-center mb-8">
          <div className="flex justify-center mb-6">
            <img
              src="/logo.png"
              alt="Buddha Village Logo"
              className="h-20 sm:h-24 w-auto object-contain animate-pulse-glow"
              onError={(e) => {
                e.currentTarget.style.display = 'none';
              }}
            />
          </div>
          <span className="inline-block text-[10px] font-semibold uppercase tracking-[0.28em] text-gold mb-2">
            Buddha Village Resort · Chikaballapur
          </span>
          <h1 className="font-display text-2xl sm:text-3xl text-foreground">
            Guest Booking Registration
          </h1>
          <p className="text-foreground-muted text-sm leading-relaxed max-w-md mx-auto mt-2">
            Welcome to your sanctuary of serenity. Please select your booking type below to enter
            your stay details and sign the guest declaration.
          </p>
        </div>

        {/* Dynamic Seasonal / Festive Campaign Highlight Banner */}
        {heroEvent && (
          <div className="mb-8 rounded-2xl p-5 sm:p-6 border border-gold/45 bg-gradient-to-br from-gold/[0.14] via-gold/[0.05] to-background-alt/80 text-center relative overflow-hidden animate-slide-up shadow-lg">
            <span className="inline-block text-[10px] font-bold uppercase tracking-[0.24em] text-gold bg-gold/15 border border-gold/30 px-3.5 py-1 rounded-full mb-2.5">
              {heroEvent.badge_text || '✨ Special Event'}
            </span>
            <h2 className="font-display text-xl sm:text-2xl text-foreground tracking-wide">
              {heroEvent.title}
            </h2>
            {heroEvent.subtitle && (
              <p className="text-xs sm:text-sm text-foreground/80 mt-1.5 max-w-lg mx-auto leading-relaxed">
                {heroEvent.subtitle}
              </p>
            )}
          </div>
        )}

        {/* ONLY TWO BOOKING OPTIONS */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          {/* Option 1: Guest Stay & Celebration Booking */}
          <Link
            href="/book/stay-celebration"
            className="group rounded-3xl p-6 sm:p-7 border-2 border-gold/35 hover:border-gold bg-gold/[0.06] hover:bg-gold/[0.10] transition-all duration-300 flex flex-col justify-between active:scale-[0.99]"
          >
            <div>
              <div className="flex items-start justify-between gap-2 mb-5">
                <div className="w-12 h-12 rounded-2xl bg-gold/15 border border-gold/30 flex items-center justify-center text-2xl group-hover:scale-105 transition-transform">
                  ✨
                </div>
                {form1Event && (
                  <span className="text-[10px] font-semibold text-gold bg-gold/15 border border-gold/30 px-2.5 py-1 rounded-full text-right leading-tight">
                    ✦ {form1Event.title}
                  </span>
                )}
              </div>
              <span className="text-[10px] font-semibold uppercase tracking-[0.2em] text-gold">
                Option 1
              </span>
              <h2 className="font-display text-xl text-foreground mt-1 mb-2 leading-snug">
                Guest Stay &amp; Celebration Booking
              </h2>
              <p className="text-xs text-foreground-muted leading-relaxed">
                Complete your stay registration along with cake, candlelight dinner, venue, time
                slot, and celebration preferences.
              </p>
            </div>

            <div className="mt-6 pt-4 border-t border-gold/20">
              <span className="w-full py-3 px-4 rounded-xl bg-gold text-background font-bold text-xs uppercase tracking-[0.12em] flex items-center justify-center gap-2 group-hover:bg-gold-dark transition-colors">
                Open Celebration Form →
              </span>
            </div>
          </Link>

          {/* Option 2: Stay Booking Details */}
          <Link
            href="/book/stay-only"
            className="group rounded-3xl p-6 sm:p-7 border-2 border-surface-hover hover:border-gold/60 bg-background-alt/70 hover:bg-surface/60 transition-all duration-300 flex flex-col justify-between active:scale-[0.99]"
          >
            <div>
              <div className="flex items-start justify-between gap-2 mb-5">
                <div className="w-12 h-12 rounded-2xl bg-surface border border-surface-hover flex items-center justify-center text-2xl group-hover:scale-105 transition-transform">
                  🏡
                </div>
                {form2Event && (
                  <span className="text-[10px] font-semibold text-gold bg-gold/15 border border-gold/30 px-2.5 py-1 rounded-full text-right leading-tight">
                    ✦ {form2Event.title}
                  </span>
                )}
              </div>
              <span className="text-[10px] font-semibold uppercase tracking-[0.2em] text-foreground-muted group-hover:text-gold transition-colors">
                Option 2
              </span>
              <h2 className="font-display text-xl text-foreground mt-1 mb-2 leading-snug">
                Stay Booking Details
              </h2>
              <p className="text-xs text-foreground-muted leading-relaxed">
                Register your room stay details, guest count, food preference, payment mode, and
                signed guest declaration.
              </p>
            </div>

            <div className="mt-6 pt-4 border-t border-surface">
              <span className="w-full py-3 px-4 rounded-xl border border-gold text-gold font-bold text-xs uppercase tracking-[0.12em] flex items-center justify-center gap-2 group-hover:bg-gold/10 transition-colors">
                Open Stay Form →
              </span>
            </div>
          </Link>
        </div>

        {/* Footer Tagline */}
        <p className="mt-10 text-center text-[10px] text-foreground-muted/50 uppercase tracking-[0.2em]">
          Love · Live · Live
        </p>
      </div>
    </main>
  );
}
