'use client';

import { useRef, useState } from 'react';
import SignatureCanvas from 'react-signature-canvas';
import { TC_CLAUSES, TC_VERSION } from '@/lib/booking-constants';

interface TermsAndSignatureSectionProps {
  termsAccepted: boolean;
  onTermsAcceptedChange: (accepted: boolean) => void;
  sigCanvasRef: React.RefObject<SignatureCanvas | null>;
  onSignatureBegin?: () => void;
  existingSignature?: string;
  keepExistingSignature?: boolean;
  onToggleKeepExistingSignature?: (keep: boolean) => void;
  termsError?: string;
  signatureError?: string;
}

export default function TermsAndSignatureSection({
  termsAccepted,
  onTermsAcceptedChange,
  sigCanvasRef,
  onSignatureBegin,
  existingSignature,
  keepExistingSignature = false,
  onToggleKeepExistingSignature,
  termsError,
  signatureError,
}: TermsAndSignatureSectionProps) {
  const [hasScrolled, setHasScrolled] = useState(false);
  const scrollBoxRef = useRef<HTMLDivElement>(null);

  const handleScroll = () => {
    if (!scrollBoxRef.current) return;
    const { scrollTop, scrollHeight, clientHeight } = scrollBoxRef.current;
    if (scrollTop + clientHeight >= scrollHeight - 60) {
      setHasScrolled(true);
    }
  };

  return (
    <section className="space-y-6 pt-6 border-t border-surface">
      {/* Section Heading */}
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <span className="inline-block text-[10px] font-semibold uppercase tracking-[0.2em] text-gold mb-1">
            Mandatory Before Submission · {TC_VERSION}
          </span>
          <h2 className="font-display text-xl sm:text-2xl text-foreground">
            Terms &amp; Conditions and Guest Signature
          </h2>
        </div>
        <img
          src="/logo.png"
          alt="Buddha Village"
          className="h-10 w-auto object-contain opacity-90"
          onError={(e) => {
            e.currentTarget.style.display = 'none';
          }}
        />
      </div>

      {/* Attached 28-Clause Buddha Village Guest Declaration & Terms */}
      <div
        ref={scrollBoxRef}
        onScroll={handleScroll}
        className="max-h-80 overflow-y-auto bg-background-alt border border-surface rounded-2xl p-5 sm:p-6 text-sm leading-relaxed shadow-inner"
      >
        <div className="text-center mb-5 pb-4 border-b border-surface">
          <h3 className="text-sm sm:text-base font-bold text-foreground tracking-wide uppercase">
            Guest Declaration &amp; Undertaking
          </h3>
          <p className="text-[11px] text-gold mt-1 tracking-wider uppercase">
            Buddha Village Resort, Chikaballapur
          </p>
        </div>

        <p className="text-foreground/75 mb-5 italic text-[13px] leading-relaxed">
          At Buddha Village, we believe in harmony with nature, respect for people, and mindful
          living. To help us maintain a safe, peaceful, and lawful environment for everyone, we
          request all guests to read and sign the following declaration.
        </p>

        <div className="flex items-center gap-2 mb-4">
          <div className="h-px flex-1 bg-gradient-to-r from-gold/40 to-transparent" />
          <h4 className="text-xs font-bold text-gold tracking-widest uppercase">
            Terms &amp; Conditions
          </h4>
          <div className="h-px flex-1 bg-gradient-to-l from-gold/40 to-transparent" />
        </div>

        <ol className="space-y-3">
          {TC_CLAUSES.map((clause, idx) => (
            <li key={idx} className="flex gap-3">
              <span className="flex-shrink-0 w-7 h-7 rounded-lg bg-surface flex items-center justify-center text-[11px] font-bold text-gold mt-0.5">
                {idx + 1}
              </span>
              <span className="text-foreground/80 text-[13px] leading-relaxed pt-0.5">
                {clause}
              </span>
            </li>
          ))}
        </ol>
      </div>

      {!hasScrolled && (
        <p className="text-[11px] text-gold/80 text-center">
          Please review all 28 clauses in the Terms &amp; Conditions box above before signing.
        </p>
      )}

      {/* Explicit Acceptance Checkbox */}
      <div
        id="field-terms"
        className={
          termsError
            ? 'rounded-2xl p-3 -mx-3 border border-red-500 bg-red-500/[0.06] transition-all'
            : ''
        }
      >
        <label
          htmlFor="accept-buddha-village-terms"
          className={`flex items-start gap-3.5 p-4 rounded-2xl border-2 cursor-pointer transition-all ${
            termsError
              ? 'border-red-500 bg-red-500/10'
              : termsAccepted
                ? 'border-gold bg-gold/10'
                : 'border-surface bg-background-alt/60 hover:border-surface-hover'
          }`}
        >
          <input
            id="accept-buddha-village-terms"
            type="checkbox"
            checked={termsAccepted}
            onChange={(e) => onTermsAcceptedChange(e.target.checked)}
            className="mt-1 h-5 w-5 accent-[#FFCB2B] rounded cursor-pointer flex-shrink-0"
          />
          <span className="text-xs sm:text-sm text-foreground leading-relaxed">
            <span className="font-semibold text-gold">Declaration Acceptance *</span> — I confirm
            that the booking details entered above are accurate, and I have read, understood, and
            agree to abide by all 28 clauses of the{' '}
            <span className="font-medium">Buddha Village Terms &amp; Conditions ({TC_VERSION})</span>.
          </span>
        </label>
        {termsError && (
          <p className="mt-2 text-xs font-medium text-red-400 flex items-center gap-1.5">
            <span>⚠</span> {termsError}
          </p>
        )}
      </div>

      {/* Digital Signature Pad */}
      <div
        id="field-signature"
        className={`space-y-3 ${
          signatureError
            ? 'rounded-2xl p-3.5 -mx-3.5 border border-red-500 bg-red-500/[0.06] transition-all'
            : ''
        }`}
      >
        <div className="flex items-center justify-between flex-wrap gap-2">
          <label className="block text-xs font-semibold text-foreground uppercase tracking-wider">
            Guest Digital Signature <span className="text-gold">*</span>
          </label>
          {existingSignature && onToggleKeepExistingSignature && (
            <button
              type="button"
              onClick={() => onToggleKeepExistingSignature(!keepExistingSignature)}
              className="text-xs text-gold hover:text-gold-dark underline underline-offset-4"
            >
              {keepExistingSignature ? 'Draw a new signature instead' : 'Keep previously submitted signature'}
            </button>
          )}
        </div>

        {existingSignature && keepExistingSignature ? (
          <div className="bg-white rounded-2xl p-4 border border-gold/40 flex flex-col items-center">
            <img
              src={existingSignature}
              alt="Existing Guest Signature"
              className="max-h-32 object-contain"
            />
            <span className="text-[11px] text-neutral-600 mt-2">
              Existing signature retained for this update
            </span>
          </div>
        ) : (
          <>
            <p className="text-xs text-foreground-muted">
              Sign inside the box below using your finger or mouse:
            </p>
            <div
              className={`bg-white rounded-2xl overflow-hidden border-2 shadow-inner ${
                signatureError ? 'border-red-500' : 'border-surface focus-within:border-gold'
              }`}
            >
              <SignatureCanvas
                ref={sigCanvasRef}
                penColor="black"
                onBegin={onSignatureBegin}
                canvasProps={{
                  className: 'w-full h-44 sm:h-52 cursor-crosshair touch-none',
                }}
              />
            </div>
            <div className="flex justify-between items-center px-1 text-xs text-foreground-muted">
              <div>
                <p>Date: {new Date().toLocaleDateString('en-IN')}</p>
                <p>Place: Buddha Village, Chikaballapur</p>
              </div>
              <button
                type="button"
                onClick={() => sigCanvasRef.current?.clear()}
                className="text-xs text-red-400 hover:text-red-300 px-3 py-1.5 rounded-lg border border-red-500/30 hover:bg-red-500/10 transition-colors"
              >
                Clear Signature
              </button>
            </div>
          </>
        )}
        {signatureError && (
          <p className="text-xs font-medium text-red-400 flex items-center gap-1.5">
            <span>⚠</span> {signatureError}
          </p>
        )}
      </div>
    </section>
  );
}
