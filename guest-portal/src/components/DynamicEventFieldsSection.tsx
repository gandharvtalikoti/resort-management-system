'use client';

import type { EventCampaign } from '@/lib/api';

interface EventBannerHeaderProps {
  event: EventCampaign;
}

export function EventBannerHeader({ event }: EventBannerHeaderProps) {
  return (
    <div className="mb-7 rounded-2xl p-5 border border-gold/45 bg-gradient-to-br from-gold/[0.14] via-gold/[0.04] to-background-alt/80 text-center animate-fade-in">
      <span className="inline-block text-[10px] font-bold uppercase tracking-[0.22em] text-gold bg-gold/15 border border-gold/30 px-3 py-1 rounded-full mb-2">
        {event.badge_text || '✨ Special Event'}
      </span>
      <h2 className="font-display text-lg sm:text-xl text-foreground tracking-wide">
        {event.title}
      </h2>
      {event.subtitle && (
        <p className="text-xs text-foreground/80 mt-1 leading-relaxed max-w-lg mx-auto">
          {event.subtitle}
        </p>
      )}
    </div>
  );
}

interface DynamicEventFieldsSectionProps {
  event: EventCampaign;
  startFieldNumber: number;
  answers: Record<string, string>;
  fieldErrors: Record<string, string>;
  onChangeAnswer: (fieldId: string, value: string) => void;
}

export default function DynamicEventFieldsSection({
  event,
  startFieldNumber,
  answers,
  fieldErrors,
  onChangeAnswer,
}: DynamicEventFieldsSectionProps) {
  if (!event.custom_fields || event.custom_fields.length === 0) {
    return null;
  }

  return (
    <section className="pt-4 border-t border-gold/25 space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <span className="inline-block text-[10px] font-bold uppercase tracking-[0.22em] text-gold">
            {event.badge_text || '✨ Special Event Details'}
          </span>
          <h3 className="font-display text-lg sm:text-xl text-foreground mt-0.5">
            {event.title} — Preferences
          </h3>
        </div>
      </div>

      {event.custom_fields.map((field, idx) => {
        const errKey = `event_${field.id}`;
        const errMsg = fieldErrors[errKey];
        const currentVal = answers[field.id] ?? '';
        const fieldNum = startFieldNumber + idx;

        return (
          <div
            key={field.id}
            id={`field-${errKey}`}
            className={
              errMsg
                ? 'rounded-2xl p-4 -mx-4 border border-red-500/80 bg-red-500/[0.05] transition-all'
                : 'transition-all'
            }
          >
            <label className="block text-xs font-semibold text-foreground uppercase tracking-wider mb-2.5">
              {fieldNum}. {field.label}{' '}
              {field.required && <span className="text-gold">*</span>}
            </label>

            {field.field_type === 'radio' && field.options && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {field.options.map((opt) => {
                  const active = currentVal === opt;
                  return (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => onChangeAnswer(field.id, opt)}
                      className={`py-3.5 px-4 rounded-xl border-2 text-sm font-medium text-left transition-all ${
                        active
                          ? 'border-gold bg-gold/10 text-foreground'
                          : errMsg
                            ? 'border-red-500/70 bg-background-alt text-foreground-muted hover:text-foreground'
                            : 'border-surface bg-background-alt text-foreground-muted hover:text-foreground'
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <span
                          className={`w-3.5 h-3.5 rounded-full border-2 flex items-center justify-center flex-shrink-0 ${
                            active ? 'border-gold' : 'border-foreground-muted/50'
                          }`}
                        >
                          {active && <span className="w-1.5 h-1.5 rounded-full bg-gold" />}
                        </span>
                        <span>{opt}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {field.field_type === 'select' && field.options && (
              <select
                value={currentVal}
                onChange={(e) => onChangeAnswer(field.id, e.target.value)}
                className={`w-full px-4 py-3.5 bg-background-alt border rounded-xl text-foreground focus:outline-none transition-colors text-sm ${
                  errMsg ? 'border-red-500 focus:border-red-400' : 'border-surface focus:border-gold'
                }`}
              >
                <option value="" disabled>
                  Select an option
                </option>
                {field.options.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            )}

            {field.field_type === 'yes_no' && (
              <div className="grid grid-cols-2 gap-3">
                {(['Yes', 'No'] as const).map((opt) => {
                  const active = currentVal === opt;
                  return (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => onChangeAnswer(field.id, opt)}
                      className={`py-3.5 px-4 rounded-xl border-2 text-sm font-medium transition-all ${
                        active
                          ? 'border-gold bg-gold/10 text-foreground'
                          : errMsg
                            ? 'border-red-500/70 bg-background-alt text-foreground-muted hover:text-foreground'
                            : 'border-surface bg-background-alt text-foreground-muted hover:text-foreground'
                      }`}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>
            )}

            {field.field_type === 'number' && (
              <input
                type="number"
                min={0}
                value={currentVal}
                onChange={(e) => onChangeAnswer(field.id, e.target.value)}
                placeholder={field.placeholder || 'Enter number'}
                className={`w-full px-4 py-3.5 bg-background-alt border rounded-xl text-foreground placeholder:text-foreground-muted/45 focus:outline-none transition-colors text-sm ${
                  errMsg ? 'border-red-500 focus:border-red-400' : 'border-surface focus:border-gold'
                }`}
              />
            )}

            {(field.field_type === 'text' ||
              !['radio', 'select', 'yes_no', 'number'].includes(field.field_type)) && (
              <input
                type="text"
                value={currentVal}
                onChange={(e) => onChangeAnswer(field.id, e.target.value)}
                placeholder={field.placeholder || 'Enter your preference'}
                className={`w-full px-4 py-3.5 bg-background-alt border rounded-xl text-foreground placeholder:text-foreground-muted/45 focus:outline-none transition-colors text-sm ${
                  errMsg ? 'border-red-500 focus:border-red-400' : 'border-surface focus:border-gold'
                }`}
              />
            )}

            {errMsg && (
              <p className="mt-2 text-xs font-medium text-red-400 flex items-center gap-1.5">
                <span>⚠</span> {errMsg}
              </p>
            )}
          </div>
        );
      })}
    </section>
  );
}
