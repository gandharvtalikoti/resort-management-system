'use client';

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { toast } from 'react-hot-toast';
import AuthGate from '@/app/components/AuthGate';
import {
  createEventCampaign,
  deleteEventCampaign,
  getEventCampaigns,
  toggleEventCampaignActive,
  updateEventCampaign,
  type CustomEventField,
  type EventCampaign,
  type EventCampaignPayload,
} from '@/lib/api';

interface DraftField {
  id: string;
  label: string;
  field_type: CustomEventField['field_type'];
  optionsText: string;
  placeholder: string;
  required: boolean;
}

const PRESETS: Array<{
  name: string;
  title: string;
  badge_text: string;
  subtitle: string;
  fields: DraftField[];
}> = [
  {
    name: "🎄 Christmas & New Year's Eve",
    title: "Christmas Eve & New Year's Eve",
    badge_text: '✨ Festive Season Special',
    subtitle:
      "Celebrate Christmas Eve & New Year's Eve amidst serene lakeside luxury at Buddha Village.",
    fields: [
      {
        id: 'festive_evening',
        label: 'Festive Occasion / Evening',
        field_type: 'radio',
        optionsText:
          "Christmas Eve, New Year's Eve, Both (Christmas & New Year's Eve), Regular Festive Stay",
        placeholder: '',
        required: true,
      },
      {
        id: 'festive_dinner_bonfire',
        label: 'Joining Special Festive Dinner & Bonfire?',
        field_type: 'yes_no',
        optionsText: '',
        placeholder: '',
        required: true,
      },
      {
        id: 'festive_notes',
        label: 'Festive Celebration Preferences (if any)',
        field_type: 'text',
        optionsText: '',
        placeholder: 'e.g., Couple / Family seating, midnight celebration request, etc.',
        required: false,
      },
    ],
  },
  {
    name: '🏖️ Long Weekend Getaway',
    title: 'Long Weekend Retreat Special',
    badge_text: '🌿 Long Weekend Escape',
    subtitle: 'Unwind by the lake during the extended holiday weekend at Buddha Village.',
    fields: [
      {
        id: 'weekend_activity',
        label: 'Preferred Weekend Experience',
        field_type: 'radio',
        optionsText: 'Lakeside Bonfire Evening, Kayaking & Sunrise Trail, Relaxed Stay Only',
        placeholder: '',
        required: true,
      },
      {
        id: 'arrival_slot',
        label: 'Expected Arrival Window',
        field_type: 'select',
        optionsText: '12:00 PM – 2:00 PM, 2:00 PM – 5:00 PM, After 5:00 PM',
        placeholder: '',
        required: false,
      },
    ],
  },
  {
    name: "❤️ Valentine's Retreat",
    title: "Valentine's Lakeside Celebration",
    badge_text: "❤️ Valentine's Special",
    subtitle: 'An intimate lakeside escape crafted for couples at Buddha Village.',
    fields: [
      {
        id: 'valentine_setup',
        label: 'Romantic Setup Preference',
        field_type: 'radio',
        optionsText: 'Lakeside Candlelight Setup, Private Gazebo Decor, Classic Stay',
        placeholder: '',
        required: true,
      },
      {
        id: 'couple_note',
        label: 'Personalized Message / Floral Note (if any)',
        field_type: 'text',
        optionsText: '',
        placeholder: 'Enter message card or floral preference',
        required: false,
      },
    ],
  },
];

function openNativeDatePicker(el: HTMLInputElement | null) {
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
}

function EventCalendarManagerInner() {
  const [events, setEvents] = useState<EventCampaign[]>([]);
  const [todayIst, setTodayIst] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [loading, setLoading] = useState(true);

  // Calendar month cursor
  const [viewMonth, setViewMonth] = useState<Date>(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });

  // Builder Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [title, setTitle] = useState('');
  const [badgeText, setBadgeText] = useState('✨ Festive Season Special');
  const [subtitle, setSubtitle] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [targetForms, setTargetForms] = useState<'both' | 'stay_celebration' | 'stay_only'>('both');
  const [triggerMode, setTriggerMode] = useState<'portal_dates' | 'stay_dates'>('portal_dates');
  const [isActive, setIsActive] = useState(true);
  const [draftFields, setDraftFields] = useState<DraftField[]>([]);

  const loadEvents = useCallback(async () => {
    try {
      const res = await getEventCampaigns();
      setEvents(res.events || []);
      if (res.today_ist) setTodayIst(res.today_ist);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load event calendar');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadEvents();
  }, [loadEvents]);

  const openCreateModal = (prefillDate?: string) => {
    setEditingId(null);
    setTitle('');
    setBadgeText('✨ Festive Season Special');
    setSubtitle('');
    setStartDate(prefillDate || todayIst);
    setEndDate(prefillDate || todayIst);
    setTargetForms('both');
    setTriggerMode('portal_dates');
    setIsActive(true);
    setDraftFields([
      {
        id: `field_${Date.now()}`,
        label: '',
        field_type: 'radio',
        optionsText: '',
        placeholder: '',
        required: true,
      },
    ]);
    setIsModalOpen(true);
  };

  const openEditModal = (ev: EventCampaign) => {
    setEditingId(ev.id);
    setTitle(ev.title);
    setBadgeText(ev.badge_text || '✨ Special Event');
    setSubtitle(ev.subtitle || '');
    setStartDate(ev.start_date);
    setEndDate(ev.end_date);
    setTargetForms(ev.target_forms || 'both');
    setTriggerMode(ev.trigger_mode || 'portal_dates');
    setIsActive(ev.is_active);
    setDraftFields(
      (ev.custom_fields || []).map((f) => ({
        id: f.id,
        label: f.label,
        field_type: f.field_type,
        optionsText: (f.options || []).join(', '),
        placeholder: f.placeholder || '',
        required: f.required,
      })),
    );
    setIsModalOpen(true);
  };

  const applyPreset = (preset: (typeof PRESETS)[number]) => {
    setTitle(preset.title);
    setBadgeText(preset.badge_text);
    setSubtitle(preset.subtitle);
    setDraftFields(preset.fields.map((f) => ({ ...f })));
  };

  const addDraftField = () => {
    setDraftFields((prev) => [
      ...prev,
      {
        id: `field_${Date.now()}_${prev.length + 1}`,
        label: '',
        field_type: 'text',
        optionsText: '',
        placeholder: '',
        required: false,
      },
    ]);
  };

  const updateDraftField = (idx: number, patch: Partial<DraftField>) => {
    setDraftFields((prev) => prev.map((f, i) => (i === idx ? { ...f, ...patch } : f)));
  };

  const moveDraftField = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= draftFields.length) return;
    setDraftFields((prev) => {
      const copy = [...prev];
      const tmp = copy[idx];
      copy[idx] = copy[target];
      copy[target] = tmp;
      return copy;
    });
  };

  const removeDraftField = (idx: number) => {
    setDraftFields((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSaveCampaign = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      toast.error('Please enter an Event Title.');
      return;
    }
    if (!startDate || !endDate) {
      toast.error('Please select Start Date and End Date.');
      return;
    }
    if (endDate < startDate) {
      toast.error('End Date cannot be earlier than Start Date.');
      return;
    }

    const compiledFields: CustomEventField[] = [];
    for (const df of draftFields) {
      if (!df.label.trim()) continue;
      const opts =
        df.field_type === 'radio' || df.field_type === 'select'
          ? df.optionsText
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean)
          : undefined;
      if ((df.field_type === 'radio' || df.field_type === 'select') && (!opts || opts.length === 0)) {
        toast.error(`Please enter comma-separated choices for "${df.label}".`);
        return;
      }
      compiledFields.push({
        id: df.id,
        label: df.label.trim(),
        field_type: df.field_type,
        options: opts,
        placeholder: df.placeholder.trim() || undefined,
        required: df.required,
      });
    }

    const payload: EventCampaignPayload = {
      title: title.trim(),
      badge_text: badgeText.trim() || '✨ Special Event',
      subtitle: subtitle.trim(),
      start_date: startDate,
      end_date: endDate,
      target_forms: targetForms,
      trigger_mode: triggerMode,
      is_active: isActive,
      custom_fields: compiledFields,
    };

    setSaving(true);
    try {
      if (editingId) {
        await updateEventCampaign(editingId, payload);
        toast.success('Seasonal event & dynamic form updated!');
      } else {
        await createEventCampaign(payload);
        toast.success('New seasonal event scheduled!');
      }
      setIsModalOpen(false);
      await loadEvents();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save event');
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (ev: EventCampaign) => {
    try {
      const updated = await toggleEventCampaignActive(ev.id, !ev.is_active);
      setEvents((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      toast.success(
        updated.is_active ? `"${updated.title}" is now ENABLED` : `"${updated.title}" paused`,
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to toggle event');
    }
  };

  const handleDelete = async (ev: EventCampaign) => {
    if (!window.confirm(`Delete event campaign "${ev.title}"? Past bookings are preserved.`)) {
      return;
    }
    try {
      await deleteEventCampaign(ev.id);
      setEvents((prev) => prev.filter((item) => item.id !== ev.id));
      toast.success('Event campaign deleted');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete event');
    }
  };

  const getCampaignStatus = (ev: EventCampaign) => {
    if (!ev.is_active) {
      return {
        label: 'PAUSED',
        cls: 'bg-surface text-foreground-muted border-border',
      };
    }
    if (ev.end_date < todayIst) {
      return {
        label: 'ENDED',
        cls: 'bg-surface/60 text-foreground-muted/70 border-surface',
      };
    }
    if (ev.start_date <= todayIst && ev.end_date >= todayIst) {
      return {
        label: '● LIVE NOW',
        cls: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/40',
      };
    }
    return {
      label: 'SCHEDULED UPCOMING',
      cls: 'bg-gold/15 text-gold border-gold/40',
    };
  };

  // Build Calendar Grid for viewMonth
  const calendarDays = useMemo(() => {
    const year = viewMonth.getFullYear();
    const month = viewMonth.getMonth();
    const firstWeekday = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    const cells: Array<{ dateStr: string | null; dayNum: number | null; dayEvents: EventCampaign[] }> = [];
    for (let i = 0; i < firstWeekday; i++) {
      cells.push({ dateStr: null, dayNum: null, dayEvents: [] });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const mm = String(month + 1).padStart(2, '0');
      const dd = String(d).padStart(2, '0');
      const dateStr = `${year}-${mm}-${dd}`;
      const dayEvents = events.filter(
        (ev) => ev.start_date <= dateStr && ev.end_date >= dateStr,
      );
      cells.push({ dateStr, dayNum: d, dayEvents });
    }
    return cells;
  }, [viewMonth, events]);

  const monthTitle = viewMonth.toLocaleDateString('en-IN', {
    month: 'long',
    year: 'numeric',
  });

  return (
    <div className="min-h-screen bg-background text-foreground p-4 sm:p-8">
      <div className="max-w-7xl mx-auto space-y-8">
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4 pb-6 border-b border-surface">
          <div className="flex items-center gap-4">
            <img
              src="/logo.png"
              alt="Buddha Village"
              className="h-12 w-auto object-contain"
              onError={(e) => {
                e.currentTarget.style.display = 'none';
              }}
            />
            <div>
              <span className="text-[10px] font-bold uppercase tracking-[0.22em] text-gold">
                Dynamic Seasonal Form Builder
              </span>
              <h1 className="font-display text-2xl sm:text-3xl text-foreground">
                Event &amp; Form Calendar
              </h1>
              <p className="text-xs text-foreground-muted mt-0.5">
                Schedule festive banners and custom booking questions (Christmas, New Year&apos;s Eve,
                Long Weekends) — updates Guest Portal, PDFs, Emails &amp; Google Sheets automatically.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="px-4 py-2.5 rounded-xl border border-surface-hover text-xs text-foreground-muted hover:text-foreground transition-colors"
            >
              ← Back to Bookings
            </Link>
            <button
              type="button"
              onClick={() => openCreateModal()}
              className="px-5 py-2.5 rounded-xl bg-gold text-background font-bold text-xs uppercase tracking-wider hover:bg-gold-dark transition-colors shadow-lg"
            >
              + Schedule New Event
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left: Visual Monthly Event Calendar */}
          <div className="lg:col-span-5 glass-panel p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() =>
                  setViewMonth((m) => new Date(m.getFullYear(), m.getMonth() - 1, 1))
                }
                className="px-3 py-1.5 rounded-lg bg-surface hover:bg-surface-hover text-xs text-foreground"
              >
                ←
              </button>
              <h2 className="font-display text-lg text-foreground">{monthTitle}</h2>
              <button
                type="button"
                onClick={() =>
                  setViewMonth((m) => new Date(m.getFullYear(), m.getMonth() + 1, 1))
                }
                className="px-3 py-1.5 rounded-lg bg-surface hover:bg-surface-hover text-xs text-foreground"
              >
                →
              </button>
            </div>

            <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-semibold uppercase tracking-wider text-foreground-muted pb-1 border-b border-surface">
              {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
                <div key={d}>{d}</div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1.5">
              {calendarDays.map((cell, idx) => {
                if (!cell.dateStr || !cell.dayNum) {
                  return <div key={`empty_${idx}`} className="h-14" />;
                }
                const isToday = cell.dateStr === todayIst;
                const activeOnDay = cell.dayEvents.filter((e) => e.is_active);
                const hasActive = activeOnDay.length > 0;

                return (
                  <button
                    key={cell.dateStr}
                    type="button"
                    onClick={() => {
                      if (cell.dayEvents.length > 0) {
                        openEditModal(cell.dayEvents[0]);
                      } else {
                        openCreateModal(cell.dateStr!);
                      }
                    }}
                    title={
                      cell.dayEvents.length > 0
                        ? cell.dayEvents.map((e) => e.title).join(', ')
                        : `Click to schedule event on ${cell.dateStr}`
                    }
                    className={`h-14 rounded-xl p-1.5 flex flex-col justify-between text-left border transition-all ${
                      hasActive
                        ? 'bg-gold/15 border-gold/50 hover:border-gold'
                        : isToday
                          ? 'bg-surface border-foreground/40'
                          : 'bg-background-alt/60 border-surface hover:border-surface-hover'
                    }`}
                  >
                    <span
                      className={`text-xs font-semibold ${
                        isToday ? 'text-gold' : 'text-foreground'
                      }`}
                    >
                      {cell.dayNum}
                    </span>
                    {cell.dayEvents.length > 0 && (
                      <span className="text-[9px] leading-tight text-gold truncate w-full font-medium">
                        {cell.dayEvents[0].title}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <p className="text-[11px] text-foreground-muted pt-1">
              Tip: Click any highlighted date to edit that event, or click an empty date to schedule a
              new holiday / long-weekend campaign.
            </p>
          </div>

          {/* Right: Campaign Timeline Cards */}
          <div className="lg:col-span-7 space-y-4">
            <h2 className="font-display text-xl text-foreground">
              Scheduled &amp; Active Event Campaigns ({events.length})
            </h2>

            {loading ? (
              <div className="glass-panel p-12 text-center text-sm text-foreground-muted">
                Loading event calendar...
              </div>
            ) : events.length === 0 ? (
              <div className="glass-panel p-12 text-center space-y-3">
                <span className="text-3xl block">📅</span>
                <p className="text-foreground font-medium">No Seasonal Events Scheduled</p>
                <p className="text-xs text-foreground-muted max-w-md mx-auto">
                  Guest forms currently show the standard Buddha Village fields. Click &quot;+ Schedule
                  New Event&quot; whenever a festival or long weekend is coming up.
                </p>
              </div>
            ) : (
              events.map((ev) => {
                const st = getCampaignStatus(ev);
                const formScopeLabel =
                  ev.target_forms === 'both'
                    ? 'Both Forms (Option 1 & Option 2)'
                    : ev.target_forms === 'stay_celebration'
                      ? 'Option 1: Stay & Celebration Only'
                      : 'Option 2: Stay Booking Only';

                return (
                  <div
                    key={ev.id}
                    className="glass-panel p-5 sm:p-6 space-y-4 border border-surface-hover"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span
                            className={`text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full border ${st.cls}`}
                          >
                            {st.label}
                          </span>
                          <span className="text-[11px] text-gold font-medium">
                            {ev.badge_text}
                          </span>
                        </div>
                        <h3 className="font-display text-xl text-foreground">{ev.title}</h3>
                        {ev.subtitle && (
                          <p className="text-xs text-foreground-muted">{ev.subtitle}</p>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleToggle(ev)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                            ev.is_active
                              ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/25'
                              : 'bg-surface border-border text-foreground-muted hover:text-foreground'
                          }`}
                        >
                          {ev.is_active ? 'Active: ON' : 'Active: OFF'}
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(ev)}
                          className="px-3.5 py-1.5 rounded-xl bg-gold text-background font-semibold text-xs hover:bg-gold-dark transition-colors"
                        >
                          Edit Form
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(ev)}
                          className="px-2.5 py-1.5 rounded-xl border border-red-500/30 text-red-400 hover:bg-red-500/10 text-xs transition-colors"
                        >
                          Delete
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-background-alt/70 border border-surface rounded-xl p-3.5 text-xs">
                      <div>
                        <span className="text-foreground-muted block">Schedule Window</span>
                        <span className="text-foreground font-medium">
                          {ev.start_date} → {ev.end_date}
                        </span>
                      </div>
                      <div>
                        <span className="text-foreground-muted block">Shown On</span>
                        <span className="text-foreground font-medium">{formScopeLabel}</span>
                      </div>
                      <div>
                        <span className="text-foreground-muted block">Display Rule</span>
                        <span className="text-foreground font-medium">
                          {ev.trigger_mode === 'stay_dates'
                            ? 'Match Guest Check-In Dates'
                            : 'All Portal Visitors in Window'}
                        </span>
                      </div>
                    </div>

                    {/* Preview of Dynamic Questions */}
                    {ev.custom_fields && ev.custom_fields.length > 0 && (
                      <div className="space-y-1.5">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-gold">
                          Extra Form Inputs ({ev.custom_fields.length})
                        </span>
                        <div className="space-y-1.5">
                          {ev.custom_fields.map((cf, i) => (
                            <div
                              key={cf.id}
                              className="flex items-center justify-between gap-2 text-xs bg-surface/50 px-3.5 py-2 rounded-lg"
                            >
                              <span className="text-foreground">
                                {i + 1}. {cf.label}{' '}
                                {cf.required && <span className="text-gold font-bold">*</span>}
                              </span>
                              <span className="text-[11px] text-foreground-muted font-mono">
                                {cf.field_type}
                                {cf.options?.length ? ` (${cf.options.length} choices)` : ''}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* ── Create / Edit Seasonal Event & Dynamic Form Modal ── */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
          <div className="bg-background-alt border border-surface-hover rounded-3xl w-full max-w-3xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden">
            <div className="px-6 py-5 border-b border-surface flex items-center justify-between bg-surface/40">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-gold">
                  {editingId ? 'Update Event Campaign' : 'New Seasonal Event Campaign'}
                </span>
                <h2 className="font-display text-xl text-foreground">
                  {editingId ? 'Edit Event & Extra Form Inputs' : 'Schedule Event & Extra Form Inputs'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-2 rounded-full text-foreground-muted hover:text-foreground"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveCampaign} className="flex-1 overflow-y-auto p-6 space-y-6">
              {/* Quick Presets */}
              <div>
                <span className="block text-[11px] font-semibold uppercase tracking-wider text-foreground-muted mb-2">
                  Quick-Fill Festival Template (Optional)
                </span>
                <div className="flex flex-wrap gap-2">
                  {PRESETS.map((p) => (
                    <button
                      key={p.name}
                      type="button"
                      onClick={() => applyPreset(p)}
                      className="px-3 py-1.5 rounded-xl bg-surface hover:bg-surface-hover border border-gold/25 text-xs text-foreground transition-colors"
                    >
                      {p.name}
                    </button>
                  ))}
                </div>
              </div>

              {/* Event Heading & Banner */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-foreground mb-1.5">
                    Event Title (Shown on Portal &amp; PDF) *
                  </label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. Christmas Eve & New Year's Eve"
                    className="w-full px-4 py-3 bg-background border border-surface rounded-xl text-sm text-foreground focus:outline-none focus:border-gold"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-foreground mb-1.5">
                    Top Gold Pill Badge
                  </label>
                  <input
                    type="text"
                    value={badgeText}
                    onChange={(e) => setBadgeText(e.target.value)}
                    placeholder="e.g. ✨ Festive Season Special"
                    className="w-full px-4 py-3 bg-background border border-surface rounded-xl text-sm text-foreground focus:outline-none focus:border-gold"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold uppercase tracking-wider text-foreground mb-1.5">
                    Festive Welcome Line / Subtitle
                  </label>
                  <input
                    type="text"
                    value={subtitle}
                    onChange={(e) => setSubtitle(e.target.value)}
                    placeholder="Short description shown under the event heading on the Guest Portal"
                    className="w-full px-4 py-3 bg-background border border-surface rounded-xl text-sm text-foreground focus:outline-none focus:border-gold"
                  />
                </div>
              </div>

              {/* Schedule Window & Targeting */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-foreground mb-1.5">
                    Start Date *
                  </label>
                  <input
                    type="date"
                    value={startDate}
                    onClick={(e) => openNativeDatePicker(e.currentTarget)}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full px-4 py-3 bg-background border border-surface rounded-xl text-sm text-foreground focus:outline-none focus:border-gold"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-foreground mb-1.5">
                    End Date (Auto-Hides After This Date) *
                  </label>
                  <input
                    type="date"
                    value={endDate}
                    min={startDate || undefined}
                    onClick={(e) => openNativeDatePicker(e.currentTarget)}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full px-4 py-3 bg-background border border-surface rounded-xl text-sm text-foreground focus:outline-none focus:border-gold"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-foreground mb-1.5">
                    Apply to Which Booking Form(s)?
                  </label>
                  <select
                    value={targetForms}
                    onChange={(e) => setTargetForms(e.target.value as typeof targetForms)}
                    className="w-full px-4 py-3 bg-background border border-surface rounded-xl text-sm text-foreground focus:outline-none focus:border-gold"
                  >
                    <option value="both">Both Forms (Option 1 &amp; Option 2)</option>
                    <option value="stay_celebration">Option 1: Stay &amp; Celebration Only</option>
                    <option value="stay_only">Option 2: Stay Booking Details Only</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-foreground mb-1.5">
                    When to Display Extra Questions?
                  </label>
                  <select
                    value={triggerMode}
                    onChange={(e) => setTriggerMode(e.target.value as typeof triggerMode)}
                    className="w-full px-4 py-3 bg-background border border-surface rounded-xl text-sm text-foreground focus:outline-none focus:border-gold"
                  >
                    <option value="portal_dates">
                      All visitors opening portal between Start &amp; End Date
                    </option>
                    <option value="stay_dates">
                      Only when guest&apos;s Check-In / Check-Out overlaps Start–End Date
                    </option>
                  </select>
                </div>
              </div>

              {/* Dynamic Extra Form Questions Builder */}
              <div className="pt-4 border-t border-surface space-y-4">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div>
                    <h3 className="text-sm font-bold uppercase tracking-wider text-gold">
                      Extra Form Questions for This Event ({draftFields.length})
                    </h3>
                    <p className="text-xs text-foreground-muted">
                      Add 1–5 custom inputs that appear automatically inside the booking form.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={addDraftField}
                    className="px-3.5 py-2 rounded-xl border border-gold text-gold hover:bg-gold/10 text-xs font-semibold transition-colors"
                  >
                    + Add Form Question
                  </button>
                </div>

                {draftFields.length === 0 ? (
                  <p className="text-xs text-foreground-muted italic">
                    No extra inputs added — only the festive welcome banner will be displayed.
                  </p>
                ) : (
                  <div className="space-y-4">
                    {draftFields.map((df, idx) => (
                      <div
                        key={df.id}
                        className="p-4 rounded-2xl bg-surface/50 border border-surface-hover space-y-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-gold">
                            Extra Input #{idx + 1}
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => moveDraftField(idx, -1)}
                              disabled={idx === 0}
                              className="px-2 py-1 rounded bg-background text-xs disabled:opacity-30"
                            >
                              ↑
                            </button>
                            <button
                              type="button"
                              onClick={() => moveDraftField(idx, 1)}
                              disabled={idx === draftFields.length - 1}
                              className="px-2 py-1 rounded bg-background text-xs disabled:opacity-30"
                            >
                              ↓
                            </button>
                            <button
                              type="button"
                              onClick={() => removeDraftField(idx)}
                              className="px-2.5 py-1 rounded bg-red-500/15 text-red-400 text-xs hover:bg-red-500/25"
                            >
                              Remove
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div className="sm:col-span-2">
                            <label className="block text-[11px] text-foreground-muted mb-1">
                              Question Label *
                            </label>
                            <input
                              type="text"
                              value={df.label}
                              onChange={(e) => updateDraftField(idx, { label: e.target.value })}
                              placeholder="e.g. Which Festive Evening Are You Attending?"
                              className="w-full px-3.5 py-2.5 bg-background border border-surface rounded-xl text-xs text-foreground focus:outline-none focus:border-gold"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] text-foreground-muted mb-1">
                              Input Type
                            </label>
                            <select
                              value={df.field_type}
                              onChange={(e) =>
                                updateDraftField(idx, {
                                  field_type: e.target.value as CustomEventField['field_type'],
                                })
                              }
                              className="w-full px-3.5 py-2.5 bg-background border border-surface rounded-xl text-xs text-foreground focus:outline-none focus:border-gold"
                            >
                              <option value="radio">Choice Buttons</option>
                              <option value="select">Dropdown Menu</option>
                              <option value="yes_no">Yes / No Buttons</option>
                              <option value="text">Short Text Box</option>
                              <option value="number">Number Input</option>
                            </select>
                          </div>
                        </div>

                        {(df.field_type === 'radio' || df.field_type === 'select') && (
                          <div>
                            <label className="block text-[11px] text-foreground-muted mb-1">
                              Choices (comma-separated) *
                            </label>
                            <input
                              type="text"
                              value={df.optionsText}
                              onChange={(e) =>
                                updateDraftField(idx, { optionsText: e.target.value })
                              }
                              placeholder="e.g. Christmas Eve, New Year's Eve, Both"
                              className="w-full px-3.5 py-2.5 bg-background border border-surface rounded-xl text-xs text-foreground focus:outline-none focus:border-gold"
                            />
                          </div>
                        )}

                        {(df.field_type === 'text' || df.field_type === 'number') && (
                          <div>
                            <label className="block text-[11px] text-foreground-muted mb-1">
                              Helper Placeholder (Optional)
                            </label>
                            <input
                              type="text"
                              value={df.placeholder}
                              onChange={(e) =>
                                updateDraftField(idx, { placeholder: e.target.value })
                              }
                              placeholder="e.g. Enter your seating or celebration preference"
                              className="w-full px-3.5 py-2.5 bg-background border border-surface rounded-xl text-xs text-foreground focus:outline-none focus:border-gold"
                            />
                          </div>
                        )}

                        <label className="inline-flex items-center gap-2 text-xs text-foreground cursor-pointer">
                          <input
                            type="checkbox"
                            checked={df.required}
                            onChange={(e) =>
                              updateDraftField(idx, { required: e.target.checked })
                            }
                            className="h-4 w-4 accent-[#FFCB2B]"
                          />
                          <span>Mandatory field (guest must answer before submitting)</span>
                        </label>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="pt-4 border-t border-surface flex items-center justify-between gap-3">
                <label className="inline-flex items-center gap-2.5 text-xs text-foreground cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isActive}
                    onChange={(e) => setIsActive(e.target.checked)}
                    className="h-4 w-4 accent-[#FFCB2B]"
                  />
                  <span>Enable this campaign automatically during its date window</span>
                </label>

                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="px-4 py-2.5 rounded-xl border border-surface text-xs text-foreground-muted hover:text-foreground"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-6 py-2.5 rounded-xl bg-gold text-background font-bold text-xs uppercase tracking-wider hover:bg-gold-dark transition-colors disabled:opacity-50"
                  >
                    {saving ? 'Saving...' : editingId ? 'Save Changes' : 'Create Event Campaign'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default function EventCalendarAdminPage() {
  return (
    <AuthGate>
      <EventCalendarManagerInner />
    </AuthGate>
  );
}
