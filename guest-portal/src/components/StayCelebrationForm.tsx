'use client';

import { useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import SignatureCanvas from 'react-signature-canvas';
import {
  CAKE_FLAVOURS,
  CELEBRATION_TIME_SLOTS,
  CELEBRATION_VENUES,
  GOV_ID_TYPES,
  TC_VERSION,
} from '@/lib/booking-constants';
import {
  submitGuestBooking,
  updateGuestBookingByToken,
  type GuestBookingPayload,
  type GuestBookingRecord,
} from '@/lib/api';
import RoomCategorySelector from './RoomCategorySelector';
import TermsAndSignatureSection from './TermsAndSignatureSection';
import BookingConfirmationView from './BookingConfirmationView';

interface StayCelebrationFormProps {
  mode?: 'create' | 'edit';
  editToken?: string;
  initialBooking?: GuestBookingRecord;
}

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

  // 2. Contact Details & Email ID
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

  // 6. Food Preference – Veg / Non-Veg
  const [foodPreference, setFoodPreference] = useState<'Veg' | 'Non-Veg' | ''>(
    (initialBooking?.food_preference as 'Veg' | 'Non-Veg') ?? '',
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
    initialPhotoPref.startsWith('No')
      ? 'No'
      : initialPhotoPref
        ? 'Yes'
        : '',
  );
  const [photoVideoNotes, setPhotoVideoNotes] = useState(
    initialPhotoPref.includes('—') ? initialPhotoPref.split('—').slice(1).join('—').trim() : '',
  );

  // Terms & Signature
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [keepExistingSig, setKeepExistingSig] = useState(mode === 'edit' && !!initialBooking?.guest_signature_data);
  const sigCanvasRef = useRef<SignatureCanvas | null>(null);

  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [confirmation, setConfirmation] = useState<{
    bookingRef: string;
    submittedAt: string;
    editableUntil: string;
    editToken?: string;
    isUpdate: boolean;
  } | null>(null);

  const handleIdImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setError('Government ID image must be under 5 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onloadend = () => {
      setGovIdImage(reader.result as string);
      setError('');
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');

    const resolvedCakeFlavour =
      cakeFlavourSelect === 'Other' ? customCakeFlavour.trim() : cakeFlavourSelect.trim();

    if (!guestName.trim()) return setError('Please enter the Booking Name.');
    if (!govIdNumber.trim() && !govIdImage)
      return setError('Please enter your Government ID Number or upload an ID photo.');
    if (!contactNumber.trim() || contactNumber.replace(/\D/g, '').length < 10)
      return setError('Please enter a valid 10-digit Contact Number.');
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()))
      return setError('Please enter a valid Email ID.');
    if (!checkInDate || !checkOutDate)
      return setError('Please select both Check-in and Check-out dates.');
    if (checkOutDate < checkInDate)
      return setError('Check-out date cannot be earlier than Check-in date.');
    const adults = parseInt(adultsCount, 10);
    const children = parseInt(childrenCount || '0', 10);
    if (isNaN(adults) || adults < 1)
      return setError('Number of Adults must be at least 1.');
    if (isNaN(children) || children < 0)
      return setError('Number of Children cannot be negative.');
    if (!roomCategory.trim()) return setError('Please select a Room Category.');
    if (!foodPreference) return setError('Please select a Food Preference (Veg or Non-Veg).');
    if (!resolvedCakeFlavour) return setError('Please select or enter a Cake Flavour.');
    if (!nameOnCake.trim()) return setError('Please enter the Name on the Cake.');
    if (!celebrationDetails.trim()) return setError('Please enter Celebration Details.');
    if (!celebrationDate || !celebrationTimeSlot)
      return setError('Please select both Celebration Date and Time Slot.');
    if (!candlelightDinner) return setError('Please select Yes or No for Candlelight Dinner.');
    if (!paymentMode) return setError('Please select Mode of Payment (Cash or UPI).');
    const adv = parseFloat(advanceAmount === '' ? '0' : advanceAmount);
    const bal = parseFloat(balanceAmount === '' ? '0' : balanceAmount);
    if (advanceAmount === '' || isNaN(adv) || adv < 0)
      return setError('Please enter a valid Advance Amount (0 or more).');
    if (balanceAmount === '' || isNaN(bal) || bal < 0)
      return setError('Please enter a valid Balance Amount (0 or more).');
    if (!emergencyContact.trim() || emergencyContact.replace(/\D/g, '').length < 10)
      return setError('Please enter a valid Emergency Contact Number.');
    if (!photoVideoPref)
      return setError('Please select your preference for Mobile Photo and Video.');
    if (!termsAccepted)
      return setError('You must read and accept the Buddha Village Terms & Conditions.');

    let signatureData = '';
    if (mode === 'edit' && keepExistingSig && initialBooking?.guest_signature_data) {
      signatureData = initialBooking.guest_signature_data;
    } else {
      if (!sigCanvasRef.current || sigCanvasRef.current.isEmpty()) {
        return setError('Please draw your digital signature before submitting.');
      }
      signatureData = sigCanvasRef.current.getTrimmedCanvas().toDataURL('image/png');
    }

    const combinedMobilePhotoVideo = photoVideoNotes.trim()
      ? `${photoVideoPref} — ${photoVideoNotes.trim()}`
      : photoVideoPref;

    const payload: GuestBookingPayload = {
      booking_type: 'stay_celebration',
      guest_name: guestName.trim(),
      gov_id_type: govIdType,
      gov_id_number: govIdNumber.trim(),
      gov_id_image: govIdImage || undefined,
      contact_number: contactNumber.trim(),
      email: email.trim(),
      check_in_date: checkInDate,
      check_out_date: checkOutDate,
      adults_count: adults,
      children_count: children,
      room_category: roomCategory,
      room_names: roomNames,
      food_preference: foodPreference,
      cake_flavour: resolvedCakeFlavour,
      name_on_cake: nameOnCake.trim(),
      celebration_venue: celebrationVenue,
      celebration_details: celebrationDetails.trim(),
      celebration_date: celebrationDate,
      celebration_time_slot: celebrationTimeSlot,
      candlelight_dinner: candlelightDinner,
      special_requests: specialRequests.trim(),
      payment_mode: paymentMode,
      advance_amount: adv,
      balance_amount: bal,
      emergency_contact_number: emergencyContact.trim(),
      mobile_photo_video: combinedMobilePhotoVideo,
      terms_accepted: true,
      tc_version: TC_VERSION,
      form_version: 'form1-stay-celebration-v1.0',
      guest_signature_data: signatureData,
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
      } else {
        const res = await submitGuestBooking(payload);
        // Best-effort email confirmation with secure 24-hour edit link
        if (typeof window !== 'undefined') {
          fetch('/api/booking-confirmation', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              email: payload.email,
              guest_name: payload.guest_name,
              booking_ref: res.booking_ref,
              booking_type: 'stay_celebration',
              check_in_date: payload.check_in_date,
              check_out_date: payload.check_out_date,
              room_category: payload.room_category,
              edit_url: `${window.location.origin}/edit/${res.edit_token}`,
              editable_until: res.editable_until,
            }),
          }).catch(() => {});
        }
        setConfirmation({
          bookingRef: res.booking_ref,
          submittedAt: res.submitted_at,
          editableUntil: res.editable_until,
          editToken: res.edit_token,
          isUpdate: false,
        });
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Submission failed. Please try again.');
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
        submittedAt={confirmation.submittedAt}
        editableUntil={confirmation.editableUntil}
        editToken={confirmation.editToken}
        isUpdate={confirmation.isUpdate}
      />
    );
  }

  const labelClass =
    'block text-xs font-semibold text-foreground uppercase tracking-wider mb-2';
  const inputClass =
    'w-full px-4 py-3.5 bg-background-alt border border-surface rounded-xl text-foreground placeholder:text-foreground-muted/45 focus:outline-none focus:border-gold transition-colors text-sm';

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

          {error && (
            <div className="bg-red-500/10 border border-red-500/30 text-red-400 p-4 rounded-2xl mb-6 text-sm">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-7" noValidate>
            {/* 1. Booking Name & Government ID Details */}
            <div className="space-y-4">
              <label className={labelClass}>
                1. Booking Name &amp; Government ID Details <span className="text-gold">*</span>
              </label>
              <input
                type="text"
                value={guestName}
                onChange={(e) => setGuestName(e.target.value)}
                placeholder="Full Booking Name (e.g., Arjun Mehta)"
                autoComplete="name"
                className={inputClass}
                required
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <select
                  value={govIdType}
                  onChange={(e) => setGovIdType(e.target.value)}
                  className={inputClass}
                >
                  {GOV_ID_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={govIdNumber}
                  onChange={(e) => setGovIdNumber(e.target.value)}
                  placeholder="Government ID Number *"
                  className={inputClass}
                  required
                />
              </div>
              <div className="flex items-center justify-between flex-wrap gap-3 p-3.5 rounded-xl border border-dashed border-surface-hover bg-surface/25">
                <span className="text-xs text-foreground-muted">
                  {govIdImage ? (
                    <span className="text-emerald-400 font-medium">✓ Government ID Photo Attached</span>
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

            {/* 2. Contact Details & Email ID */}
            <div>
              <label className={labelClass}>
                2. Contact Details &amp; Email ID <span className="text-gold">*</span>
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="tel"
                  value={contactNumber}
                  onChange={(e) => setContactNumber(e.target.value)}
                  placeholder="Mobile / Contact Number (e.g. +91 9876543210)"
                  autoComplete="tel"
                  className={inputClass}
                  required
                />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Email Address (e.g. guest@example.com)"
                  autoComplete="email"
                  className={inputClass}
                  required
                />
              </div>
            </div>

            {/* 3. Date of Check-in / Check-out */}
            <div>
              <label className={labelClass}>
                3. Date of Check-in / Check-out <span className="text-gold">*</span>
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <span className="block text-[11px] text-foreground-muted mb-1">Check-in Date</span>
                  <input
                    type="date"
                    value={checkInDate}
                    onChange={(e) => setCheckInDate(e.target.value)}
                    className={inputClass}
                    required
                  />
                </div>
                <div>
                  <span className="block text-[11px] text-foreground-muted mb-1">Check-out Date</span>
                  <input
                    type="date"
                    value={checkOutDate}
                    min={checkInDate || undefined}
                    onChange={(e) => setCheckOutDate(e.target.value)}
                    className={inputClass}
                    required
                  />
                </div>
              </div>
            </div>

            {/* 4. Number of Pax (Adults / Children) */}
            <div>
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
                    onChange={(e) => setAdultsCount(e.target.value)}
                    className={inputClass}
                    required
                  />
                </div>
                <div>
                  <span className="block text-[11px] text-foreground-muted mb-1">Children</span>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={childrenCount}
                    onChange={(e) => setChildrenCount(e.target.value)}
                    className={inputClass}
                    required
                  />
                </div>
              </div>
            </div>

            {/* 5. Room Category */}
            <div>
              <label className={labelClass}>
                5. Room Category <span className="text-gold">*</span>
              </label>
              <RoomCategorySelector
                selectedCategory={roomCategory}
                selectedRooms={roomNames}
                onChange={(cat, rooms) => {
                  setRoomCategory(cat);
                  setRoomNames(rooms);
                }}
              />
            </div>

            {/* 6. Food Preference – Veg / Non-Veg */}
            <div>
              <label className={labelClass}>
                6. Food Preference – Veg / Non-Veg <span className="text-gold">*</span>
              </label>
              <div className="grid grid-cols-2 gap-3">
                {(['Veg', 'Non-Veg'] as const).map((pref) => {
                  const active = foodPreference === pref;
                  return (
                    <button
                      key={pref}
                      type="button"
                      onClick={() => setFoodPreference(pref)}
                      className={`py-3.5 px-4 rounded-xl border-2 text-sm font-medium flex items-center justify-center gap-2.5 transition-all ${
                        active
                          ? 'border-gold bg-gold/10 text-foreground'
                          : 'border-surface bg-background-alt text-foreground-muted hover:text-foreground'
                      }`}
                    >
                      <span
                        className={`w-3 h-3 rounded-sm border flex items-center justify-center ${
                          pref === 'Veg' ? 'border-emerald-500' : 'border-red-500'
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            pref === 'Veg' ? 'bg-emerald-500' : 'bg-red-500'
                          }`}
                        />
                      </span>
                      {pref}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 7. Cake Flavour */}
            <div className="space-y-3">
              <label className={labelClass}>
                7. Cake Flavour <span className="text-gold">*</span>
              </label>
              <select
                value={cakeFlavourSelect}
                onChange={(e) => setCakeFlavourSelect(e.target.value)}
                className={inputClass}
                required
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
                  onChange={(e) => setCustomCakeFlavour(e.target.value)}
                  placeholder="Enter requested cake flavour *"
                  className={inputClass}
                  required
                />
              )}
            </div>

            {/* 8. Name on the Cake */}
            <div>
              <label className={labelClass}>
                8. Name on the Cake <span className="text-gold">*</span>
              </label>
              <input
                type="text"
                value={nameOnCake}
                onChange={(e) => setNameOnCake(e.target.value)}
                placeholder='e.g. "Happy Birthday Priya" or "N/A"'
                className={inputClass}
                required
              />
            </div>

            {/* 9. Celebration Details */}
            <div className="space-y-3">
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
                onChange={(e) => setCelebrationDetails(e.target.value)}
                placeholder="Occasion (Birthday, Anniversary, Proposal, etc.) and celebration setup details *"
                className={inputClass}
                required
              />
            </div>

            {/* 10. Date & Time Slot */}
            <div>
              <label className={labelClass}>
                10. Date &amp; Time Slot <span className="text-gold">*</span>
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <span className="block text-[11px] text-foreground-muted mb-1">
                    Celebration Date
                  </span>
                  <input
                    type="date"
                    value={celebrationDate}
                    min={checkInDate || undefined}
                    onChange={(e) => setCelebrationDate(e.target.value)}
                    className={inputClass}
                    required
                  />
                </div>
                <div>
                  <span className="block text-[11px] text-foreground-muted mb-1">Time Slot</span>
                  <select
                    value={celebrationTimeSlot}
                    onChange={(e) => setCelebrationTimeSlot(e.target.value)}
                    className={inputClass}
                    required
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
            </div>

            {/* 11. Candlelight Dinner – Yes / No */}
            <div>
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
                      onClick={() => setCandlelightDinner(opt)}
                      className={`py-3.5 px-4 rounded-xl border-2 text-sm font-medium transition-all ${
                        active
                          ? 'border-gold bg-gold/10 text-foreground'
                          : 'border-surface bg-background-alt text-foreground-muted hover:text-foreground'
                      }`}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 12. Special Request / Attention (if any) */}
            <div>
              <label className={labelClass}>
                12. Special Request / Attention (if any)
              </label>
              <textarea
                rows={3}
                value={specialRequests}
                onChange={(e) => setSpecialRequests(e.target.value)}
                placeholder="Dietary restrictions, allergies, arrival time notes, or any special requests (optional)"
                className={inputClass}
              />
            </div>

            {/* 13. Mode of Payment – Cash / UPI */}
            <div>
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
                      onClick={() => setPaymentMode(modeOpt)}
                      className={`py-3.5 px-4 rounded-xl border-2 text-sm font-medium transition-all ${
                        active
                          ? 'border-gold bg-gold/10 text-foreground'
                          : 'border-surface bg-background-alt text-foreground-muted hover:text-foreground'
                      }`}
                    >
                      {modeOpt}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 14. Advance Amount */}
            <div>
              <label className={labelClass}>
                14. Advance Amount (₹) <span className="text-gold">*</span>
              </label>
              <input
                type="number"
                min={0}
                step="0.01"
                value={advanceAmount}
                onChange={(e) => setAdvanceAmount(e.target.value)}
                placeholder="Enter advance amount paid in ₹ (e.g. 5000)"
                className={inputClass}
                required
              />
            </div>

            {/* 15. Balance Amount */}
            <div>
              <label className={labelClass}>
                15. Balance Amount (₹) <span className="text-gold">*</span>
              </label>
              <input
                type="number"
                min={0}
                step="0.01"
                value={balanceAmount}
                onChange={(e) => setBalanceAmount(e.target.value)}
                placeholder="Enter remaining balance amount in ₹ (e.g. 3000)"
                className={inputClass}
                required
              />
            </div>

            {/* 16. Emergency Contact Number */}
            <div>
              <label className={labelClass}>
                16. Emergency Contact Number <span className="text-gold">*</span>
              </label>
              <input
                type="tel"
                value={emergencyContact}
                onChange={(e) => setEmergencyContact(e.target.value)}
                placeholder="Emergency Contact Phone Number (e.g. +91 9876543211)"
                className={inputClass}
                required
              />
            </div>

            {/* 17. Mobile Photo and Video */}
            <div className="space-y-3">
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
                      onClick={() => setPhotoVideoPref(opt.value)}
                      className={`py-3.5 px-4 rounded-xl border-2 text-sm font-medium transition-all ${
                        active
                          ? 'border-gold bg-gold/10 text-foreground'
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
                className={inputClass}
              />
            </div>

            {/* Attached Mandatory Terms & Conditions + Digital Signature */}
            <TermsAndSignatureSection
              termsAccepted={termsAccepted}
              onTermsAcceptedChange={setTermsAccepted}
              sigCanvasRef={sigCanvasRef}
              existingSignature={mode === 'edit' ? initialBooking?.guest_signature_data : undefined}
              keepExistingSignature={keepExistingSig}
              onToggleKeepExistingSignature={
                mode === 'edit' && initialBooking?.guest_signature_data
                  ? setKeepExistingSig
                  : undefined
              }
            />

            {error && (
              <div className="bg-red-500/10 border border-red-500/30 text-red-400 p-4 rounded-2xl text-sm">
                {error}
              </div>
            )}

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
