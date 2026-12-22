'use client';

import { useRef } from 'react';

interface DatePickerInputProps {
  value: string;
  min?: string;
  hasError?: boolean;
  onChange: (nextValue: string) => void;
  id?: string;
}

export default function DatePickerInput({
  value,
  min,
  hasError = false,
  onChange,
  id,
}: DatePickerInputProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);

  const openPicker = () => {
    const el = inputRef.current;
    if (!el) return;
    try {
      const pickerEl = el as HTMLInputElement & { showPicker?: () => void };
      if (typeof pickerEl.showPicker === 'function') {
        pickerEl.showPicker();
      } else {
        el.focus();
      }
    } catch {
      el.focus();
    }
  };

  return (
    <div className="relative" onClick={openPicker}>
      <input
        ref={inputRef}
        id={id}
        type="date"
        value={value}
        min={min || undefined}
        onClick={(e) => {
          e.stopPropagation();
          openPicker();
        }}
        onChange={(e) => onChange(e.target.value)}
        className={`w-full px-4 py-3.5 pr-10 bg-background-alt border rounded-xl text-foreground focus:outline-none transition-colors text-sm cursor-pointer ${
          hasError ? 'border-red-500 focus:border-red-400' : 'border-surface focus:border-gold'
        }`}
      />
      <button
        type="button"
        tabIndex={-1}
        aria-label="Open calendar"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          openPicker();
        }}
        className="absolute right-3 top-1/2 -translate-y-1/2 text-gold/80 hover:text-gold pointer-events-auto"
      >
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"
          />
        </svg>
      </button>
    </div>
  );
}
