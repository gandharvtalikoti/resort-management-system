'use client';

import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import SignatureCanvas from 'react-signature-canvas';
import {
  CAKE_FLAVOURS,
  CELEBRATION_TIME_SLOTS,
  CELEBRATION_VENUES,
  FOOD_PREFERENCES,
  GOV_ID_RULES,
  GOV_ID_TYPES,
  sanitizeGovIdInput,
  TC_VERSION,
  validateGovIdNumber,
  validatePhoneField,
  type FoodPreferenceOption,
} from '@/lib/booking-constants';
import {
  getActiveEvents,
  resolveMatchingEvent,
  sendGuestBookingPdfEmail,
  submitGuestBooking,
  updateGuestBookingByToken,
  type CustomFieldAnswer,
  type EventCampaign,
  type GuestBookingPayload,
  type GuestBookingRecord,
} from '@/lib/api';
import { buildGuestBookingPDF } from '@/lib/booking-pdf';
import RoomCategorySelector from './RoomCategorySelector';
import TermsAndSignatureSection from './TermsAndSignatureSection';
import BookingConfirmationView from './BookingConfirmationView';
import DatePickerInput from './DatePickerInput';
import DynamicEventFieldsSection, { EventBannerHeader } from './DynamicEventFieldsSection';

interface StayCelebrationFormProps {
  mode?: 'create' | 'edit';
  editToken?: string;
  initialBooking?: GuestBookingRecord;
}

const FIELD_ORDER = [
  'guestName',
  'govIdNumber',
  'whatsappNumber',
  'email',
  'dates',
  'pax',
  'roomCategory',
  'foodPreference',
  'cakeFlavour',
  'nameOnCake',
  'celebrationDetails',
  'celebrationSlot',
  'candlelightDinner',
  'paymentMode',
  'advanceAmount',
  'balanceAmount',
  'emergencyContact',
  'photoVideo',
  'terms',
  'signature',
] as const;

export default function StayCelebrationForm({
  mode = 'create',
  editToken,
  initialBooking,
}: StayCelebrationFormProps) {
  // 1. Booking Name & Government ID Details
  const [guestName, setGuestName] = useState(initialBooking?.guest_name ?? '');
  const [govIdType, setGovIdType] = useState(initialBooking?.gov_id_type ?? 'Aadhaar Card');
  const [govIdNumber, setGovIdNumber] = useState(initialBooking?.gov_id_number ?? '');
  const [govIdImage, setGovIdImage] = useState(initialBooking?.gov_id_image ?? '');

  // 2. WhatsApp Number & Email ID
  const [contactNumber, setContactNumber] = useState(initialBooking?.contact_number ?? '');
  const [email, setEmail] = useState(initialBooking?.email ?? '');

  // 3. Date of Check-in / Check-out
  const [checkInDate, setCheckInDate] = useState(initialBooking?.check_in_date ?? '');
  const [checkOutDate, setCheckOutDate] = useState(initialBooking?.check_out_date ?? '');

  // 4. Number of Pax (Adults / Children)
  const [adultsCount, setAdultsCount] = useState(String(initialBooking?.adults_count ?? 2));
  const [childrenCount, setChildrenCount] = useState(String(initialBooking?.children_count ?? 0));

  // 5. Room Category
  const [roomCategory, setRoomCategory] = useState(initialBooking?.room_category ?? '');
  const [roomNames, setRoomNames] = useState<string[]>(initialBooking?.room_names ?? []);

  // 6. Food Preference – Veg / Non-Veg / Both
  const [foodPreference, setFoodPreference] = useState<FoodPreferenceOption | ''>(
    (initialBooking?.food_preference as FoodPreferenceOption) ?? '',
  );

  // 7. Cake Flavour
  const initialCakeInPreset = initialBooking?.cake_flavour
    ? (CAKE_FLAVOURS as readonly string[]).includes(initialBooking.cake_flavour)
    : true;
  const [cakeFlavourSelect, setCakeFlavourSelect] = useState(
    initialBooking?.cake_flavour
      ? initialCakeInPreset
        ? initialBooking.cake_flavour
        : 'Other'
      : '',
  );
  const [customCakeFlavour, setCustomCakeFlavour] = useState(
    initialBooking?.cake_flavour && !initialCakeInPreset ? initialBooking.cake_flavour : '',
  );

  // 8. Name on the Cake
  const [nameOnCake, setNameOnCake] = useState(initialBooking?.name_on_cake ?? '');

  // 9. Celebration Details
  const [celebrationVenue, setCelebrationVenue] = useState(
    initialBooking?.celebration_venue ?? 'Lake Side',
  );
  const [celebrationDetails, setCelebrationDetails] = useState(
    initialBooking?.celebration_details ?? '',
  );

  // 10. Date & Time Slot
  const [celebrationDate, setCelebrationDate] = useState(initialBooking?.celebration_date ?? '');
  const [celebrationTimeSlot, setCelebrationTimeSlot] = useState(
    initialBooking?.celebration_time_slot ?? '',
  );

  // 11. Candlelight Dinner – Yes / No
  const [candlelightDinner, setCandlelightDinner] = useState<'Yes' | 'No' | ''>(
    (initialBooking?.candlelight_dinner as 'Yes' | 'No') ?? '',
  );

  // 12. Special Request / Attention (if any)
  const [specialRequests, setSpecialRequests] = useState(initialBooking?.special_requests ?? '');

  // 13. Mode of Payment – Cash / UPI
  const [paymentMode, setPaymentMode] = useState<'Cash' | 'UPI' | ''>(
    (initialBooking?.payment_mode as 'Cash' | 'UPI') ?? '',
  );

  // 14. Advance Amount & 15. Balance Amount
  const [advanceAmount, setAdvanceAmount] = useState(
    initialBooking?.advance_amount !== undefined ? String(initialBooking.advance_amount) : '',
  );
  const [balanceAmount, setBalanceAmount] = useState(
    initialBooking?.balance_amount !== undefined ? String(initialBooking.balance_amount) : '',
  );

  // 16. Emergency Contact Number
  const [emergencyContact, setEmergencyContact] = useState(
    initialBooking?.emergency_contact_number ?? '',
  );

  // 17. Mobile Photo and Video
  const initialPhotoPref = initialBooking?.mobile_photo_video ?? '';
  const [photoVideoPref, setPhotoVideoPref] = useState<'Yes' | 'No' | ''>(
    initialPhotoPref.startsWith('No') ? 'No' : initialPhotoPref ? 'Yes' : '',
  );
  const [photoVideoNotes, setPhotoVideoNotes] = useState(
    initialPhotoPref.includes('—') ? initialPhotoPref.split('—').slice(1).join('—').trim() : '',
  );

  // Dynamic Seasonal Event State
  const [availableEvents, setAvailableEvents] = useState<EventCampaign[]>([]);
  const [eventAnswers, setEventAnswers] = useState<Record<string, string>>(() => {
    const map: Record<string, string> = {};
    for (const item of initialBooking?.event_answers ?? []) {
      map[item.field_id] = item.answer;
    }
    return map;
  });

  useEffect(() => {
    getActiveEvents()
      .then((res) => setAvailableEvents(res.events || []))
      .catch(() => {});
  }, []);

  const activeEvent = useMemo(
    () => resolveMatchingEvent(availableEvents, 'stay_celebration', checkInDate, checkOutDate),
    [availableEvents, checkInDate, checkOutDate],
  );

  // Terms & Signature
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [keepExistingSig, setKeepExistingSig] = useState(
    mode === 'edit' && !!initialBooking?.guest_signature_data,
  );
  const sigCanvasRef = useRef<SignatureCanvas | null>(null);

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [emailStatus, setEmailStatus] = useState<'sending' | 'sent' | 'failed' | undefined>(
    undefined,
  );
  const [confirmation, setConfirmation] = useState<{
    bookingRef: string;
    submittedAt: string;
    editableUntil: string;
    editToken?: string;
    isUpdate: boolean;
  } | null>(null);

  const clearFieldError = (key: string) => {
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const scrollToFirstInvalidField = (
    errors: Record<string, string>,
    dynamicFieldKeys: string[],
  ) => {
    const baseBeforeTerms = FIELD_ORDER.filter((k) => k !== 'terms' && k !== 'signature');
    const orderedKeys: string[] = [
      ...baseBeforeTerms,
      ...dynamicFieldKeys,
      'terms',
      'signature',
    ];
    const firstKey = orderedKeys.find((k) => Boolean(errors[k])) || Object.keys(errors)[0];
    if (!firstKey || typeof document === 'undefined') return;
    const container = document.getElementById(`field-${firstKey}`);
    if (container) {
      container.scrollIntoView({ behavior: 'smooth', block: 'center' });
      const focusable = container.querySelector<HTMLElement>('input, select, textarea');
      if (focusable) {
        setTimeout(() => focusable.focus({ preventScroll: true }), 320);
      }
    }
  };

  const handleIdImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setFieldErrors((prev) => ({
        ...prev,
        govIdNumber: 'Government ID photo must be under 5 MB.',
      }));
      return;
    }
    const reader = new FileReader();
    reader.onloadend = () => {
      setGovIdImage(reader.result as string);
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitError('');

    const errors: Record<string, string> = {};
    const resolvedCakeFlavour =
      cakeFlavourSelect === 'Other' ? customCakeFlavour.trim() : cakeFlavourSelect.trim();

    if (!guestName.trim()) {
      errors.guestName = 'Booking Name is required.';
    }
    const govErr = validateGovIdNumber(govIdType, govIdNumber);
    if (govErr) {
      errors.govIdNumber = govErr;
    }
    const waErr = validatePhoneField('WhatsApp Number', contactNumber);
    if (waErr) {
      errors.whatsappNumber = waErr;
    }
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      errors.email = 'Please enter a valid Email ID.';
    }
    if (!checkInDate || !checkOutDate) {
      errors.dates = 'Please select both Check-in and Check-out dates.';
    } else if (checkOutDate < checkInDate) {
      errors.dates = 'Check-out date cannot be earlier than Check-in date.';
    }

    const adults = parseInt(adultsCount, 10);
    const children = parseInt(childrenCount || '0', 10);
    if (isNaN(adults) || adults < 1) {
      errors.pax = 'Number of Adults must be at least 1.';
    } else if (isNaN(children) || children < 0) {
      errors.pax = 'Number of Children cannot be negative.';
    }

    if (!roomCategory.trim()) {
      errors.roomCategory = 'Please select a Room Category.';
    }
    if (!foodPreference) {
      errors.foodPreference = 'Please select a Food Preference (Veg, Non-Veg, or Both).';
    }
    if (!resolvedCakeFlavour) {
      errors.cakeFlavour = 'Please select or enter a Cake Flavour.';
    }
    if (!nameOnCake.trim()) {
      errors.nameOnCake = 'Please enter the Name on the Cake.';
    }
    if (!celebrationDetails.trim()) {
      errors.celebrationDetails = 'Please enter Celebration Details.';
    }
    if (!celebrationDate || !celebrationTimeSlot) {
      errors.celebrationSlot = 'Please select both Celebration Date and Time Slot.';
    }
    if (!candlelightDinner) {
      errors.candlelightDinner = 'Please select Yes or No for Candlelight Dinner.';
    }
    if (!paymentMode) {
      errors.paymentMode = 'Please select Mode of Payment (Cash or UPI).';
    }

    const adv = parseFloat(advanceAmount === '' ? 'NaN' : advanceAmount);
    const bal = parseFloat(balanceAmount === '' ? 'NaN' : balanceAmount);
    if (advanceAmount === '' || isNaN(adv) || adv < 0) {
      errors.advanceAmount = 'Please enter a valid Advance Amount (0 or more).';
    }
    if (balanceAmount === '' || isNaN(bal) || bal < 0) {
      errors.balanceAmount = 'Please enter a valid Balance Amount (0 or more).';
    }

    const ecErr = validatePhoneField('Emergency Contact Number', emergencyContact);
    if (ecErr) {
      errors.emergencyContact = ecErr;
    }
    if (!photoVideoPref) {
      errors.photoVideo = 'Please select your preference for Mobile Photo and Video.';
    }

    const dynamicKeys: string[] = [];
    if (activeEvent && activeEvent.custom_fields) {
      for (const cf of activeEvent.custom_fields) {
        const k = `event_${cf.id}`;
        dynamicKeys.push(k);
        if (cf.required && !(eventAnswers[cf.id] ?? '').trim()) {
          errors[k] = `Please complete "${cf.label}".`;
        }
      }
    }

    if (!termsAccepted) {
      errors.terms = 'You must read and accept the Buddha Village Terms & Conditions.';
    }

    let signatureData = '';
    if (mode === 'edit' && keepExistingSig && initialBooking?.guest_signature_data) {
      signatureData = initialBooking.guest_signature_data;
    } else if (!sigCanvasRef.current || sigCanvasRef.current.isEmpty()) {
      errors.signature = 'Please draw your digital signature in the box above.';
    } else {
      signatureData = sigCanvasRef.current.getTrimmedCanvas().toDataURL('image/png');
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      scrollToFirstInvalidField(errors, dynamicKeys);
      return;
    }

    setFieldErrors({});
    const combinedMobilePhotoVideo = photoVideoNotes.trim()
      ? `${photoVideoPref} — ${photoVideoNotes.trim()}`
      : photoVideoPref;

    const compiledEventAnswers: CustomFieldAnswer[] | undefined = activeEvent
      ? (activeEvent.custom_fields || [])
          .map((cf) => ({
            field_id: cf.id,
            label: cf.label,
            answer: (eventAnswers[cf.id] ?? '').trim(),
          }))
          .filter((a) => a.answer !== '')
      : initialBooking?.event_answers;

    const payload: GuestBookingPayload = {
      booking_type: 'stay_celebration',
      guest_name: guestName.trim(),
      gov_id_type: govIdType,
      gov_id_number: govIdNumber.trim().toUpperCase(),
      gov_id_image: govIdImage || undefined,
      contact_number: contactNumber.trim(),
      email: email.trim(),
      check_in_date: checkInDate,
      check_out_date: checkOutDate,
      adults_count: adults,
      children_count: children,
      room_category: roomCategory,
      room_names: roomNames,
      food_preference: foodPreference as FoodPreferenceOption,
      cake_flavour: resolvedCakeFlavour,
      name_on_cake: nameOnCake.trim(),
      celebration_venue: celebrationVenue,
      celebration_details: celebrationDetails.trim(),
      celebration_date: celebrationDate,
      celebration_time_slot: celebrationTimeSlot,
      candlelight_dinner: candlelightDinner as 'Yes' | 'No',
      special_requests: specialRequests.trim(),
      payment_mode: paymentMode as 'Cash' | 'UPI',
      advance_amount: adv,
      balance_amount: bal,
      emergency_contact_number: emergencyContact.trim(),
      mobile_photo_video: combinedMobilePhotoVideo,
      terms_accepted: true,
      tc_version: TC_VERSION,
      form_version: 'form1-stay-celebration-v1.0',
      guest_signature_data: signatureData,
      guest_portal_origin: typeof window !== 'undefined' ? window.location.origin : undefined,
      event_id: activeEvent?.id ?? initialBooking?.event_id,
      event_title: activeEvent?.title ?? initialBooking?.event_title,
      event_answers: compiledEventAnswers,
    };

    const dispatchBackgroundPdfEmail = (
      record: GuestBookingRecord,
      token: string,
      isUpd: boolean,
    ) => {
      setEmailStatus('sending');
      void (async () => {
        try {
          const fullRecord: GuestBookingRecord = {
            ...record,
            guest_signature_data: record.guest_signature_data || signatureData,
          };
          const { pdfDataUri, filename } = await buildGuestBookingPDF(fullRecord);
          await sendGuestBookingPdfEmail(token, pdfDataUri, filename, isUpd);
          setEmailStatus('sent');
        } catch (e) {
          console.error('Background PDF email failed:', e);
          setEmailStatus('failed');
        }
      })();
    };

    setIsSubmitting(true);
    try {
      if (mode === 'edit' && editToken) {
        const res = await updateGuestBookingByToken(editToken, payload);
        setConfirmation({
          bookingRef: res.booking_ref,
          submittedAt: res.submitted_at,
          editableUntil: res.editable_until,
          editToken,
          isUpdate: true,
        });
        dispatchBackgroundPdfEmail(res.booking, editToken, true);
      } else {
        const res = await submitGuestBooking(payload);
        setConfirmation({
          bookingRef: res.booking_ref,
          submittedAt: res.submitted_at,
          editableUntil: res.editable_until,
          editToken: res.edit_token,
          isUpdate: false,
        });
        dispatchBackgroundPdfEmail(res.booking, res.edit_token, false);
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Submission failed. Please try again.');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setIsSubmitting(false);
    }
  };

  if (confirmation) {
    return (
      <BookingConfirmationView
        bookingRef={confirmation.bookingRef}
        bookingType="stay_celebration"
        guestName={guestName.trim()}
        guestEmail={email.trim()}
        emailStatus={emailStatus}
        submittedAt={confirmation.submittedAt}
        editableUntil={confirmation.editableUntil}
        editToken={confirmation.editToken}
        isUpdate={confirmation.isUpdate}
      />
    );
  }

  const labelClass = 'block text-xs font-semibold text-foreground uppercase tracking-wider mb-2';
  const inputClass = (hasErr?: boolean) =>
    `w-full px-4 py-3.5 bg-background-alt border rounded-xl text-foreground placeholder:text-foreground-muted/45 focus:outline-none transition-colors text-sm ${
      hasErr ? 'border-red-500 focus:border-red-400' : 'border-surface focus:border-gold'
    }`;
  const fieldBlockClass = (hasErr?: boolean) =>
    hasErr
      ? 'rounded-2xl p-4 -mx-4 border border-red-500/80 bg-red-500/[0.05] transition-all'
      : 'transition-all';
  const renderFieldError = (msg?: string) =>
    msg ? (
      <p className="mt-2 text-xs font-medium text-red-400 flex items-center gap-1.5">
        <span>⚠</span> {msg}
      </p>
    ) : null;

  const currentIdRule = GOV_ID_RULES[govIdType] ?? GOV_ID_RULES['Aadhaar Card'];

  return (
    <main className="min-h-screen py-6 sm:py-10 px-4">
      <div className="max-w-2xl mx-auto">
        {/* Top Bar */}
        <div className="flex items-center justify-between mb-6">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-xs text-foreground-muted hover:text-gold uppercase tracking-widest transition-colors"
          >
            ← Back to Options
          </Link>
          {mode === 'edit' && initialBooking && (
            <span className="text-xs font-mono text-gold bg-gold/10 border border-gold/30 px-3 py-1 rounded-full">
              Editing {initialBooking.booking_ref}
            </span>
          )}
        </div>

        <div className="glass-panel rounded-3xl p-6 sm:p-10 animate-fade-in">
          {/* Branding & Form Heading */}
          <div className="text-center mb-8 pb-6 border-b border-surface">
            <img
              src="/logo.png"
              alt="Buddha Village Logo"
              className="h-16 sm:h-20 w-auto object-contain mx-auto mb-4 animate-pulse-glow"
              onError={(e) => {
                e.currentTarget.style.display = 'none';
              }}
            />
            <span className="inline-block text-[10px] font-semibold uppercase tracking-[0.25em] text-gold mb-2">
              Option 1 · Celebration &amp; Stay
            </span>
            <h1 className="font-display text-xl sm:text-2xl text-foreground tracking-wide uppercase leading-snug">
              BUDDHA VILLAGE – GUEST STAY AND CELEBRATION BOOKING DETAILS
            </h1>
            <p className="text-xs text-foreground-muted mt-2">
              Fields marked with <span className="text-gold font-bold">*</span> are mandatory.
            </p>
          </div>

          {activeEvent && <EventBannerHeader event={activeEvent} />}

          {submitError && (
            <div className="bg-red-500/10 border border-red-500/40 text-red-400 p-4 rounded-2xl mb-6 text-sm">
              {submitError}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-7" noValidate>
            {/* 1. Booking Name & Government ID Details */}
            <div
              id="field-guestName"
              className={fieldBlockClass(
                Boolean(fieldErrors.guestName || fieldErrors.govIdNumber),
              )}
            >
              <label className={labelClass}>
                1. Booking Name &amp; Government ID Details <span className="text-gold">*</span>
              </label>
              <div className="space-y-3">
                <div>
                  <input
                    type="text"
                    value={guestName}
                    onChange={(e) => {
                      setGuestName(e.target.value);
                      clearFieldError('guestName');
                    }}
                    placeholder="Full Booking Name (e.g., Arjun Mehta) *"
                    autoComplete="name"
                    className={inputClass(Boolean(fieldErrors.guestName))}
                  />
                  {renderFieldError(fieldErrors.guestName)}
                </div>

                <div id="field-govIdNumber" className="space-y-2">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <select
                      value={govIdType}
                      onChange={(e) => {
                        const nextType = e.target.value;
                        setGovIdType(nextType);
                        setGovIdNumber((curr) => sanitizeGovIdInput(nextType, curr));
                        clearFieldError('govIdNumber');
                      }}
                      className={inputClass(false)}
                    >
                      {GOV_ID_TYPES.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      inputMode={currentIdRule.inputMode}
                      maxLength={currentIdRule.maxLength}
                      value={govIdNumber}
                      onChange={(e) => {
                        setGovIdNumber(sanitizeGovIdInput(govIdType, e.target.value));
                        clearFieldError('govIdNumber');
                      }}
                      placeholder={`${currentIdRule.placeholder} *`}
                      className={inputClass(Boolean(fieldErrors.govIdNumber))}
                    />
                  </div>
                  <p className="text-[11px] text-foreground-muted">{currentIdRule.hint}</p>
                  {renderFieldError(fieldErrors.govIdNumber)}
                </div>

                <div className="flex items-center justify-between flex-wrap gap-3 p-3.5 rounded-xl border border-dashed border-surface-hover bg-surface/25">
                  <span className="text-xs text-foreground-muted">
                    {govIdImage ? (
                      <span className="text-emerald-400 font-medium">
                        ✓ Government ID Photo Attached
                      </span>
                    ) : (
                      'Optional: Attach photo of Government ID (max 5 MB)'
                    )}
                  </span>
                  <label className="cursor-pointer bg-background-alt hover:bg-surface border border-surface px-4 py-2 rounded-xl text-xs font-medium text-foreground transition-colors">
                    📷 {govIdImage ? 'Replace Photo' : 'Upload ID Photo'}
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleIdImageUpload}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>
            </div>

            {/* 2. Contact Details (WhatsApp Number & Email ID) */}
            <div
              id="field-whatsappNumber"
              className={fieldBlockClass(
                Boolean(fieldErrors.whatsappNumber || fieldErrors.email),
              )}
            >
              <label className={labelClass}>
                2. Contact Details (WhatsApp Number &amp; Email ID){' '}
                <span className="text-gold">*</span>
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <span className="block text-[11px] text-foreground-muted mb-1">
                    WhatsApp Number *
                  </span>
                  <input
                    type="tel"
                    inputMode="tel"
                    value={contactNumber}
                    onChange={(e) => {
                      setContactNumber(e.target.value);
                      clearFieldError('whatsappNumber');
                    }}
                    placeholder="e.g. 9876543210 or +91 9876543210"
                    autoComplete="tel"
                    className={inputClass(Boolean(fieldErrors.whatsappNumber))}
                  />
                  {renderFieldError(fieldErrors.whatsappNumber)}
                </div>
                <div id="field-email">
                  <span className="block text-[11px] text-foreground-muted mb-1">Email ID *</span>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      clearFieldError('email');
                    }}
                    placeholder="e.g. guest@example.com"
                    autoComplete="email"
                    className={inputClass(Boolean(fieldErrors.email))}
                  />
                  {renderFieldError(fieldErrors.email)}
                </div>
              </div>
            </div>

            {/* 3. Date of Check-in / Check-out */}
            <div id="field-dates" className={fieldBlockClass(Boolean(fieldErrors.dates))}>
              <label className={labelClass}>
                3. Date of Check-in / Check-out <span className="text-gold">*</span>
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <span className="block text-[11px] text-foreground-muted mb-1">
                    Check-in Date *
                  </span>
                  <DatePickerInput
                    value={checkInDate}
                    hasError={Boolean(fieldErrors.dates)}
                    onChange={(v) => {
                      setCheckInDate(v);
                      clearFieldError('dates');
                    }}
                  />
                </div>
                <div>
                  <span className="block text-[11px] text-foreground-muted mb-1">
                    Check-out Date *
                  </span>
                  <DatePickerInput
                    value={checkOutDate}
                    min={checkInDate || undefined}
                    hasError={Boolean(fieldErrors.dates)}
                    onChange={(v) => {
                      setCheckOutDate(v);
                      clearFieldError('dates');
                    }}
                  />
                </div>
              </div>
              {renderFieldError(fieldErrors.dates)}
            </div>

            {/* 4. Number of Pax (Adults / Children) */}
            <div id="field-pax" className={fieldBlockClass(Boolean(fieldErrors.pax))}>
              <label className={labelClass}>
                4. Number of Pax (Adults / Children) <span className="text-gold">*</span>
              </label>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <span className="block text-[11px] text-foreground-muted mb-1">Adults *</span>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={adultsCount}
                    onChange={(e) => {
                      setAdultsCount(e.target.value);
                      clearFieldError('pax');
                    }}
                    className={inputClass(Boolean(fieldErrors.pax))}
                  />
                </div>
                <div>
                  <span className="block text-[11px] text-foreground-muted mb-1">Children</span>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={childrenCount}
                    onChange={(e) => {
                      setChildrenCount(e.target.value);
                      clearFieldError('pax');
                    }}
                    className={inputClass(Boolean(fieldErrors.pax))}
                  />
                </div>
              </div>
              {renderFieldError(fieldErrors.pax)}
            </div>

            {/* 5. Room Category */}
            <div
              id="field-roomCategory"
              className={fieldBlockClass(Boolean(fieldErrors.roomCategory))}
            >
              <label className={labelClass}>
                5. Room Category <span className="text-gold">*</span>
              </label>
              <RoomCategorySelector
                selectedCategory={roomCategory}
                selectedRooms={roomNames}
                onChange={(cat, rooms) => {
                  setRoomCategory(cat);
                  setRoomNames(rooms);
                  if (cat) clearFieldError('roomCategory');
                }}
              />
              {renderFieldError(fieldErrors.roomCategory)}
            </div>

            {/* 6. Food Preference – Veg / Non-Veg / Both */}
            <div
              id="field-foodPreference"
              className={fieldBlockClass(Boolean(fieldErrors.foodPreference))}
            >
              <label className={labelClass}>
                6. Food Preference – Veg / Non-Veg / Both <span className="text-gold">*</span>
              </label>
              <div className="grid grid-cols-3 gap-3">
                {FOOD_PREFERENCES.map((pref) => {
                  const active = foodPreference === pref;
                  return (
                    <button
                      key={pref}
                      type="button"
                      onClick={() => {
                        setFoodPreference(pref);
                        clearFieldError('foodPreference');
                      }}
                      className={`py-3.5 px-3 rounded-xl border-2 text-sm font-medium flex items-center justify-center gap-2 transition-all ${
                        active
                          ? 'border-gold bg-gold/10 text-foreground'
                          : fieldErrors.foodPreference
                            ? 'border-red-500/70 bg-background-alt text-foreground-muted hover:text-foreground'
                            : 'border-surface bg-background-alt text-foreground-muted hover:text-foreground'
                      }`}
                    >
                      {pref === 'Veg' && (
                        <span className="w-3 h-3 rounded-sm border border-emerald-500 flex items-center justify-center">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                        </span>
                      )}
                      {pref === 'Non-Veg' && (
                        <span className="w-3 h-3 rounded-sm border border-red-500 flex items-center justify-center">
                          <span className="w-1.5 h-1.5 rounded-full bg-red-500" />
                        </span>
                      )}
                      {pref === 'Both' && (
                        <span className="flex items-center gap-1">
                          <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                          <span className="w-2.5 h-2.5 rounded-full bg-red-500" />
                        </span>
                      )}
                      <span>{pref}</span>
                    </button>
                  );
                })}
              </div>
              {renderFieldError(fieldErrors.foodPreference)}
            </div>

            {/* 7. Cake Flavour */}
            <div
              id="field-cakeFlavour"
              className={`space-y-3 ${fieldBlockClass(Boolean(fieldErrors.cakeFlavour))}`}
            >
              <label className={labelClass}>
                7. Cake Flavour <span className="text-gold">*</span>
              </label>
              <select
                value={cakeFlavourSelect}
                onChange={(e) => {
                  setCakeFlavourSelect(e.target.value);
                  clearFieldError('cakeFlavour');
                }}
                className={inputClass(Boolean(fieldErrors.cakeFlavour))}
              >
                <option value="" disabled>
                  Select Cake Flavour
                </option>
                {CAKE_FLAVOURS.map((flavour) => (
                  <option key={flavour} value={flavour}>
                    {flavour}
                  </option>
                ))}
              </select>
              {cakeFlavourSelect === 'Other' && (
                <input
                  type="text"
                  value={customCakeFlavour}
                  onChange={(e) => {
                    setCustomCakeFlavour(e.target.value);
                    clearFieldError('cakeFlavour');
                  }}
                  placeholder="Enter requested cake flavour *"
                  className={inputClass(Boolean(fieldErrors.cakeFlavour))}
                />
              )}
              {renderFieldError(fieldErrors.cakeFlavour)}
            </div>

            {/* 8. Name on the Cake */}
            <div
              id="field-nameOnCake"
              className={fieldBlockClass(Boolean(fieldErrors.nameOnCake))}
            >
              <label className={labelClass}>
                8. Name on the Cake <span className="text-gold">*</span>
              </label>
              <input
                type="text"
                value={nameOnCake}
                onChange={(e) => {
                  setNameOnCake(e.target.value);
                  clearFieldError('nameOnCake');
                }}
                placeholder='e.g. "Happy Birthday Priya" or "N/A"'
                className={inputClass(Boolean(fieldErrors.nameOnCake))}
              />
              {renderFieldError(fieldErrors.nameOnCake)}
            </div>

            {/* 9. Celebration Details */}
            <div
              id="field-celebrationDetails"
              className={`space-y-3 ${fieldBlockClass(Boolean(fieldErrors.celebrationDetails))}`}
            >
              <label className={labelClass}>
                9. Celebration Details <span className="text-gold">*</span>
              </label>
              <div className="grid grid-cols-3 gap-2">
                {CELEBRATION_VENUES.map((venue) => {
                  const active = celebrationVenue === venue;
                  return (
                    <button
                      key={venue}
                      type="button"
                      onClick={() => setCelebrationVenue(venue)}
                      className={`py-2.5 px-3 rounded-xl border text-xs font-medium transition-all ${
                        active
                          ? 'border-gold bg-gold/10 text-gold'
                          : 'border-surface bg-background-alt text-foreground-muted hover:text-foreground'
                      }`}
                    >
                      {venue}
                    </button>
                  );
                })}
              </div>
              <textarea
                rows={3}
                value={celebrationDetails}
                onChange={(e) => {
                  setCelebrationDetails(e.target.value);
                  clearFieldError('celebrationDetails');
                }}
                placeholder="Occasion (Birthday, Anniversary, Proposal, etc.) and celebration setup details *"
                className={inputClass(Boolean(fieldErrors.celebrationDetails))}
              />
              {renderFieldError(fieldErrors.celebrationDetails)}
            </div>

            {/* 10. Date & Time Slot */}
            <div
              id="field-celebrationSlot"
              className={fieldBlockClass(Boolean(fieldErrors.celebrationSlot))}
            >
              <label className={labelClass}>
                10. Date &amp; Time Slot <span className="text-gold">*</span>
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <span className="block text-[11px] text-foreground-muted mb-1">
                    Celebration Date *
                  </span>
                  <DatePickerInput
                    value={celebrationDate}
                    min={checkInDate || undefined}
                    hasError={Boolean(fieldErrors.celebrationSlot)}
                    onChange={(v) => {
                      setCelebrationDate(v);
                      clearFieldError('celebrationSlot');
                    }}
                  />
                </div>
                <div>
                  <span className="block text-[11px] text-foreground-muted mb-1">Time Slot *</span>
                  <select
                    value={celebrationTimeSlot}
                    onChange={(e) => {
                      setCelebrationTimeSlot(e.target.value);
                      clearFieldError('celebrationSlot');
                    }}
                    className={inputClass(Boolean(fieldErrors.celebrationSlot))}
                  >
                    <option value="" disabled>
                      Select Time Slot
                    </option>
                    {CELEBRATION_TIME_SLOTS.map((slot) => (
                      <option key={slot} value={slot}>
                        {slot}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              {renderFieldError(fieldErrors.celebrationSlot)}
            </div>

            {/* 11. Candlelight Dinner – Yes / No */}
            <div
              id="field-candlelightDinner"
              className={fieldBlockClass(Boolean(fieldErrors.candlelightDinner))}
            >
              <label className={labelClass}>
                11. Candlelight Dinner – Yes / No <span className="text-gold">*</span>
              </label>
              <div className="grid grid-cols-2 gap-3">
                {(['Yes', 'No'] as const).map((opt) => {
                  const active = candlelightDinner === opt;
                  return (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => {
                        setCandlelightDinner(opt);
                        clearFieldError('candlelightDinner');
                      }}
                      className={`py-3.5 px-4 rounded-xl border-2 text-sm font-medium transition-all ${
                        active
                          ? 'border-gold bg-gold/10 text-foreground'
                          : fieldErrors.candlelightDinner
                            ? 'border-red-500/70 bg-background-alt text-foreground-muted hover:text-foreground'
                            : 'border-surface bg-background-alt text-foreground-muted hover:text-foreground'
                      }`}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>
              {renderFieldError(fieldErrors.candlelightDinner)}
            </div>

            {/* 12. Special Request / Attention (if any) */}
            <div>
              <label className={labelClass}>12. Special Request / Attention (if any)</label>
              <textarea
                rows={3}
                value={specialRequests}
                onChange={(e) => setSpecialRequests(e.target.value)}
                placeholder="Dietary restrictions, allergies, arrival time notes, or any special requests (optional)"
                className={inputClass(false)}
              />
            </div>

            {/* 13. Mode of Payment – Cash / UPI */}
            <div
              id="field-paymentMode"
              className={fieldBlockClass(Boolean(fieldErrors.paymentMode))}
            >
              <label className={labelClass}>
                13. Mode of Payment – Cash / UPI <span className="text-gold">*</span>
              </label>
              <div className="grid grid-cols-2 gap-3">
                {(['Cash', 'UPI'] as const).map((modeOpt) => {
                  const active = paymentMode === modeOpt;
                  return (
                    <button
                      key={modeOpt}
                      type="button"
                      onClick={() => {
                        setPaymentMode(modeOpt);
                        clearFieldError('paymentMode');
                      }}
                      className={`py-3.5 px-4 rounded-xl border-2 text-sm font-medium transition-all ${
                        active
                          ? 'border-gold bg-gold/10 text-foreground'
                          : fieldErrors.paymentMode
                            ? 'border-red-500/70 bg-background-alt text-foreground-muted hover:text-foreground'
                            : 'border-surface bg-background-alt text-foreground-muted hover:text-foreground'
                      }`}
                    >
                      {modeOpt}
                    </button>
                  );
                })}
              </div>
              {renderFieldError(fieldErrors.paymentMode)}
            </div>

            {/* 14. Advance Amount */}
            <div
              id="field-advanceAmount"
              className={fieldBlockClass(Boolean(fieldErrors.advanceAmount))}
            >
              <label className={labelClass}>
                14. Advance Amount (₹) <span className="text-gold">*</span>
              </label>
              <input
                type="number"
                min={0}
                step="0.01"
                value={advanceAmount}
                onChange={(e) => {
                  setAdvanceAmount(e.target.value);
                  clearFieldError('advanceAmount');
                }}
                placeholder="Enter advance amount paid in ₹ (e.g. 5000)"
                className={inputClass(Boolean(fieldErrors.advanceAmount))}
              />
              {renderFieldError(fieldErrors.advanceAmount)}
            </div>

            {/* 15. Balance Amount */}
            <div
              id="field-balanceAmount"
              className={fieldBlockClass(Boolean(fieldErrors.balanceAmount))}
            >
              <label className={labelClass}>
                15. Balance Amount (₹) <span className="text-gold">*</span>
              </label>
              <input
                type="number"
                min={0}
                step="0.01"
                value={balanceAmount}
                onChange={(e) => {
                  setBalanceAmount(e.target.value);
                  clearFieldError('balanceAmount');
                }}
                placeholder="Enter remaining balance amount in ₹ (e.g. 3000)"
                className={inputClass(Boolean(fieldErrors.balanceAmount))}
              />
              {renderFieldError(fieldErrors.balanceAmount)}
            </div>

            {/* 16. Emergency Contact Number */}
            <div
              id="field-emergencyContact"
              className={fieldBlockClass(Boolean(fieldErrors.emergencyContact))}
            >
              <label className={labelClass}>
                16. Emergency Contact Number <span className="text-gold">*</span>
              </label>
              <input
                type="tel"
                inputMode="tel"
                value={emergencyContact}
                onChange={(e) => {
                  setEmergencyContact(e.target.value);
                  clearFieldError('emergencyContact');
                }}
                placeholder="Emergency Contact Phone Number (e.g. 9876543211)"
                className={inputClass(Boolean(fieldErrors.emergencyContact))}
              />
              {renderFieldError(fieldErrors.emergencyContact)}
            </div>

            {/* 17. Mobile Photo and Video */}
            <div
              id="field-photoVideo"
              className={`space-y-3 ${fieldBlockClass(Boolean(fieldErrors.photoVideo))}`}
            >
              <label className={labelClass}>
                17. Mobile Photo and Video <span className="text-gold">*</span>
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {(
                  [
                    { value: 'Yes', label: 'Yes — Capture Photo & Video' },
                    { value: 'No', label: 'No — Not Required' },
                  ] as const
                ).map((opt) => {
                  const active = photoVideoPref === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => {
                        setPhotoVideoPref(opt.value);
                        clearFieldError('photoVideo');
                      }}
                      className={`py-3.5 px-4 rounded-xl border-2 text-sm font-medium transition-all ${
                        active
                          ? 'border-gold bg-gold/10 text-foreground'
                          : fieldErrors.photoVideo
                            ? 'border-red-500/70 bg-background-alt text-foreground-muted hover:text-foreground'
                            : 'border-surface bg-background-alt text-foreground-muted hover:text-foreground'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
              <input
                type="text"
                value={photoVideoNotes}
                onChange={(e) => setPhotoVideoNotes(e.target.value)}
                placeholder="Optional preference/details (e.g., consent for social media, specific moments to capture)"
                className={inputClass(false)}
              />
              {renderFieldError(fieldErrors.photoVideo)}
            </div>

            {/* Dynamic Seasonal Event Inputs (when an event campaign is active) */}
            {activeEvent && (
              <DynamicEventFieldsSection
                event={activeEvent}
                startFieldNumber={18}
                answers={eventAnswers}
                fieldErrors={fieldErrors}
                onChangeAnswer={(fId, val) => {
                  setEventAnswers((prev) => ({ ...prev, [fId]: val }));
                  clearFieldError(`event_${fId}`);
                }}
              />
            )}

            {/* Attached Mandatory Terms & Conditions + Digital Signature */}
            <TermsAndSignatureSection
              termsAccepted={termsAccepted}
              onTermsAcceptedChange={(checked) => {
                setTermsAccepted(checked);
                if (checked) clearFieldError('terms');
              }}
              sigCanvasRef={sigCanvasRef}
              onSignatureBegin={() => clearFieldError('signature')}
              existingSignature={
                mode === 'edit' ? initialBooking?.guest_signature_data : undefined
              }
              keepExistingSignature={keepExistingSig}
              onToggleKeepExistingSignature={
                mode === 'edit' && initialBooking?.guest_signature_data
                  ? (keep) => {
                      setKeepExistingSig(keep);
                      clearFieldError('signature');
                    }
                  : undefined
              }
              termsError={fieldErrors.terms}
              signatureError={fieldErrors.signature}
            />

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full py-4 rounded-2xl bg-gold text-background font-bold text-sm uppercase tracking-[0.12em] hover:bg-gold-dark transition-all shadow-lg disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isSubmitting
                ? 'Saving Booking & Declaration...'
                : mode === 'edit'
                  ? 'Save Updated Booking Details'
                  : 'Accept & Submit Stay + Celebration Booking'}
            </button>
          </form>
        </div>

        <p className="mt-8 text-center text-[10px] text-foreground-muted/50 uppercase tracking-[0.2em]">
          Buddha Village Resort · Love · Live · Live
        </p>
      </div>
    </main>
  );
}
