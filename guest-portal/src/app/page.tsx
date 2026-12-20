'use client';

import Link from 'next/link';

export default function HomePage() {
  return (
    <main className="min-h-screen flex items-center justify-center p-4 sm:p-6">
      <div className="glass-panel rounded-3xl p-6 sm:p-12 w-full max-w-2xl animate-fade-in my-6">
        {/* Buddha Village Branding */}
        <div className="text-center mb-10">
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

        {/* ONLY TWO BOOKING OPTIONS */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          {/* Option 1: Guest Stay & Celebration Booking */}
          <Link
            href="/book/stay-celebration"
            className="group rounded-3xl p-6 sm:p-7 border-2 border-gold/35 hover:border-gold bg-gold/[0.06] hover:bg-gold/[0.10] transition-all duration-300 flex flex-col justify-between active:scale-[0.99]"
          >
            <div>
              <div className="w-12 h-12 rounded-2xl bg-gold/15 border border-gold/30 flex items-center justify-center mb-5 text-2xl group-hover:scale-105 transition-transform">
                ✨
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
              <div className="w-12 h-12 rounded-2xl bg-surface border border-surface-hover flex items-center justify-center mb-5 text-2xl group-hover:scale-105 transition-transform">
                🏡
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
