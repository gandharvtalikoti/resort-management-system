import jsPDF from 'jspdf';
import type { GuestBookingSubmission } from './api';

export const DEFAULT_STAFF_DECLARATION =
  'I, on behalf of Buddha Village Resort Management, hereby confirm that I have verified the guest booking details, government identification details, payment information, and the guest-signed Terms & Conditions declaration recorded in this document.';

export const TC_TEXT = `GUEST DECLARATION & UNDERTAKING

At Buddha Village, we believe in harmony with nature, respect for people, and mindful living. To help us maintain a safe, peaceful, and lawful environment for everyone, we request all guests to read and sign the following declaration.

TERMS & CONDITIONS

1. I shall maintain respectful behavior towards the property, natural surroundings, staff members, and fellow guests at all times.
2. Consumption, possession, or use of drugs, narcotics, alcohol, or any illegal substances is strictly prohibited within the premises.
3. Buddha Village shall not be held responsible for any illegal or unlawful activities carried out by any guest or member of their group.
4. Entering, swimming in, or going close to the lake is strictly prohibited. Any violation is entirely at the guest's own risk, and the management will not be liable for accidents, injuries, or loss.
5. Guests are fully responsible for any damage caused to the property, infrastructure, furnishings, or natural environment and shall bear the cost of repair or replacement.
6. The management reserves the right to deny services or ask any guest to vacate the premises without refund in case of any violation.
7. Pets are allowed only for the Day Pass package and are not permitted for overnight stays.
8. All guests must present a valid government-issued ID proof at check-in.
9. Full payment must be made in advance to confirm the booking.
10. Guests must check out on or before the designated check-out time.
11. Eating, drinking, and smoking are strictly prohibited inside the rooms.
12. Outside food and beverages are not allowed.
13. Visitors not included in the booking are not allowed without prior management approval.
14. Quiet hours are from 10:00 PM to 7:00 AM.
15. Bonfires and outdoor activities are subject to weather conditions and management approval.
16. Children using the swimming pool must be supervised by an adult. Glass items are prohibited around the pool.
17. Guests are responsible for their personal belongings and valuables.
18. Parents/guardians are responsible for their children, pets, and baggage.
19. Please conserve electricity and water and do not litter or damage plants or wildlife.
20. Fireworks, open flames, sky lanterns, and hazardous materials are prohibited unless approved by management.
21. Parking is at the owner's risk.
22. The management may enter rooms for housekeeping, maintenance, emergencies, or safety inspections.
23. Lost and found items will be retained for a limited period; shipping costs are borne by the guest.
24. Commercial photography, filming, or drone operations require prior permission.
25. Any emergency, accident, or injury must be reported immediately.
26. Guests participating in activities and games must follow all safety instructions provided by the management. Failure to follow these instructions will be at the participant's own risk. Wearing a life jacket while kayaking is mandatory. Any participant who fails to wear a life jacket will do so at their own risk, and the participant and/or group will bear full responsibility for any consequences arising from such non-compliance.
27. For individual or group bookings, the person making the booking assumes responsibility for ensuring appropriate conduct by all members included in the booking.
28. By signing this declaration, guests agree to abide by all the Terms & Conditions. Buddha Village, its owners, management, and staff shall not be held liable for any consequences arising from a guest's violation of these Terms & Conditions.`;

interface LoadedLogo {
  dataUrl: string;
  aspectRatio: number;
}

async function loadLogoWithAspectRatio(url: string): Promise<LoadedLogo | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const blob = await res.blob();
    const rawDataUrl: string | null = await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve((reader.result as string) || null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
    if (!rawDataUrl) return null;

    // Downscale the 6276x3172 master PNG onto an offscreen canvas (~800px wide = ~467 DPI at 43.5mm)
    // so the generated PDF stays ~60 KB instead of ~80 MB uncompressed RGBA.
    return await new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const nw = img.naturalWidth || 6276;
        const nh = img.naturalHeight || 3172;
        const aspectRatio = nw / nh;
        const targetW = Math.min(nw, 800);
        const targetH = Math.max(1, Math.round(targetW / aspectRatio));
        try {
          const canvas = document.createElement('canvas');
          canvas.width = targetW;
          canvas.height = targetH;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.imageSmoothingEnabled = true;
            ctx.imageSmoothingQuality = 'high';
            ctx.drawImage(img, 0, 0, targetW, targetH);
            resolve({
              dataUrl: canvas.toDataURL('image/png'),
              aspectRatio,
            });
            return;
          }
        } catch {
          // fall back to rawDataUrl if canvas fails
        }
        resolve({ dataUrl: rawDataUrl, aspectRatio });
      };
      img.onerror = () => resolve({ dataUrl: rawDataUrl, aspectRatio: 6276 / 3172 });
      img.src = rawDataUrl;
    });
  } catch {
    return null;
  }
}

function fmtDateTime(iso?: string): string {
  if (!iso) return 'N/A';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

export async function buildBookingPDF(booking: GuestBookingSubmission): Promise<{
  doc: jsPDF;
  blob: Blob;
  pdfDataUri: string;
  filename: string;
}> {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 16;
  const contentWidth = pageWidth - margin * 2;

  const isCelebration = booking.booking_type === 'stay_celebration';
  const bookingTypeTitle = isCelebration
    ? 'BUDDHA VILLAGE - GUEST STAY AND CELEBRATION BOOKING DETAILS'
    : 'BUDDHA VILLAGE - STAY BOOKING DETAILS';
  const bookingTypeLabel = isCelebration
    ? 'Guest Stay & Celebration Booking'
    : 'Stay Booking Details';

  // ── Top Dark Branded Banner (Logo Only at Top-Left, Unstretched) ──
  const bannerHeight = 34;
  doc.setFillColor(18, 18, 18);
  doc.rect(0, 0, pageWidth, bannerHeight, 'F');
  doc.setFillColor(223, 169, 24);
  doc.rect(0, bannerHeight, pageWidth, 1.4, 'F');

  const loadedLogo = await loadLogoWithAspectRatio('/logo.png');
  if (loadedLogo) {
    try {
      const logoHeightMm = 22;
      const logoWidthMm = logoHeightMm * loadedLogo.aspectRatio;
      const logoY = (bannerHeight - logoHeightMm) / 2;
      doc.addImage(
        loadedLogo.dataUrl,
        'PNG',
        margin,
        logoY,
        logoWidthMm,
        logoHeightMm,
        undefined,
        'FAST',
      );
    } catch {
      // continue without logo if decoding fails
    }
  }

  // Right side reference & status badge in header
  doc.setTextColor(255, 203, 43);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(booking.booking_ref, pageWidth - margin, 13, { align: 'right' });

  doc.setTextColor(230, 230, 230);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.text(bookingTypeLabel, pageWidth - margin, 19.5, { align: 'right' });

  doc.setTextColor(185, 185, 185);
  doc.setFontSize(7.6);
  doc.text(`Submitted: ${fmtDateTime(booking.submitted_at)}`, pageWidth - margin, 25.5, {
    align: 'right',
  });

  let y = 44;

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > pageHeight - 18) {
      doc.addPage();
      y = 18;
    }
  };

  // Document Title Banner
  doc.setFillColor(248, 245, 235);
  doc.setDrawColor(223, 169, 24);
  doc.setLineWidth(0.35);
  doc.roundedRect(margin, y - 5, contentWidth, 10, 1.5, 1.5, 'FD');
  doc.setTextColor(30, 30, 30);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text(bookingTypeTitle, pageWidth / 2, y + 1.3, { align: 'center' });
  y += 11;

  const drawSectionHeader = (title: string) => {
    ensureSpace(14);
    doc.setFillColor(32, 32, 36);
    doc.rect(margin, y, contentWidth, 7, 'F');
    doc.setTextColor(255, 203, 43);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.text(title.toUpperCase(), margin + 3, y + 4.8);
    y += 10;
  };

  const drawFieldGrid = (rows: Array<[string, string, string?, string?]>) => {
    const colWidth = contentWidth / 2;
    rows.forEach(([l1, v1, l2, v2], idx) => {
      const val1Lines = doc.splitTextToSize(v1 || '-', l2 ? colWidth - 36 : contentWidth - 40);
      const val2Lines = l2 ? doc.splitTextToSize(v2 || '-', colWidth - 36) : [];
      const lineCount = Math.max(val1Lines.length, val2Lines.length, 1);
      const rowHeight = Math.max(7.5, lineCount * 4.3 + 3);

      ensureSpace(rowHeight + 2);

      if (idx % 2 === 0) {
        doc.setFillColor(250, 250, 250);
        doc.rect(margin, y - 3.5, contentWidth, rowHeight, 'F');
      }

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.2);
      doc.setTextColor(95, 95, 95);
      doc.text(`${l1}:`, margin + 2.5, y + 1);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.8);
      doc.setTextColor(20, 20, 20);
      doc.text(val1Lines, margin + 36, y + 1);

      if (l2) {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.2);
        doc.setTextColor(95, 95, 95);
        doc.text(`${l2}:`, margin + colWidth + 2.5, y + 1);

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.8);
        doc.setTextColor(20, 20, 20);
        doc.text(val2Lines, margin + colWidth + 36, y + 1);
      }

      y += rowHeight;
    });
    y += 3;
  };

  // ── 1. Guest & Identification Details ──
  drawSectionHeader('1. Guest & Contact Information');
  drawFieldGrid([
    ['Booking Ref', booking.booking_ref, 'Booking Type', bookingTypeLabel],
    ['Guest Name', booking.guest_name, 'WhatsApp No.', booking.contact_number],
    ['Email ID', booking.email, 'Emergency No.', booking.emergency_contact_number],
    [
      'Gov ID Type',
      booking.gov_id_type || 'Government ID',
      'Gov ID Number',
      booking.gov_id_number || (booking.gov_id_image ? 'Photo Attached' : 'N/A'),
    ],
  ]);

  // ── 2. Stay & Payment Details ──
  drawSectionHeader('2. Stay, Room & Payment Details');
  const roomsDisplay =
    booking.room_names && booking.room_names.length > 0
      ? `${booking.room_category} (${booking.room_names.join(', ')})`
      : booking.room_category;
  const paxDisplay = `${booking.adults_count} Adult(s), ${booking.children_count} Child(ren) (Total: ${
    (booking.adults_count || 0) + (booking.children_count || 0)
  })`;

  const stayRows: Array<[string, string, string?, string?]> = [
    ['Check-In Date', booking.check_in_date, 'Check-Out Date', booking.check_out_date],
    ['Room Category', roomsDisplay],
    ['No. of Guests', paxDisplay, 'Food Pref.', booking.food_preference],
    ['Payment Mode', booking.payment_mode],
  ];

  if (isCelebration) {
    stayRows.push([
      'Advance Paid',
      `Rs. ${(booking.advance_amount ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`,
      'Balance Due',
      `Rs. ${(booking.balance_amount ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`,
    ]);
  }
  if (booking.special_requests) {
    stayRows.push(['Special Request', booking.special_requests]);
  } else {
    stayRows.push(['Special Request', 'None']);
  }
  drawFieldGrid(stayRows);

  // ── 3. Celebration Information (Form 1 Only) ──
  if (isCelebration) {
    drawSectionHeader('3. Celebration & Experience Details');
    drawFieldGrid([
      ['Cake Flavour', booking.cake_flavour || '-', 'Name on Cake', booking.name_on_cake || '-'],
      [
        'Celebration Date',
        booking.celebration_date || '-',
        'Time Slot',
        booking.celebration_time_slot || '-',
      ],
      [
        'Venue',
        booking.celebration_venue || '-',
        'Candlelight Dinner',
        booking.candlelight_dinner || '-',
      ],
      ['Celebration Info', booking.celebration_details || '-'],
      ['Photo & Video', booking.mobile_photo_video || '-'],
    ]);
  }

  let sectionIdx = isCelebration ? 4 : 3;

  if (booking.event_title || (booking.event_answers && booking.event_answers.length > 0)) {
    drawSectionHeader(
      `${sectionIdx}. Seasonal Event Details${booking.event_title ? ` — ${booking.event_title}` : ''}`,
    );
    sectionIdx += 1;
    const eventRows: Array<[string, string, string?, string?]> = [];
    if (booking.event_title) {
      eventRows.push(['Event / Season', booking.event_title]);
    }
    for (const ans of booking.event_answers || []) {
      if (ans.answer) {
        eventRows.push([ans.label, ans.answer]);
      }
    }
    drawFieldGrid(eventRows);
  }

  // ── Attached Terms & Conditions ──
  drawSectionHeader(`${sectionIdx}. Accepted Buddha Village Terms & Conditions`);
  sectionIdx += 1;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.6);
  doc.setTextColor(45, 45, 45);

  const tcParagraphs = TC_TEXT.split('\n');
  for (const para of tcParagraphs) {
    const trimmed = para.trim();
    if (!trimmed) {
      y += 2;
      continue;
    }
    const isHeading =
      trimmed === 'GUEST DECLARATION & UNDERTAKING' || trimmed === 'TERMS & CONDITIONS';
    doc.setFont('helvetica', isHeading ? 'bold' : 'normal');
    const wrapped = doc.splitTextToSize(trimmed, contentWidth - 4);
    ensureSpace(wrapped.length * 3.6 + 2);
    doc.text(wrapped, margin + 2, y);
    y += wrapped.length * 3.5 + 1;
  }
  y += 4;

  // ── Signatures & Declarations Section ──
  ensureSpace(68);
  drawSectionHeader(`${sectionIdx}. Guest & Staff Digital Signatures`);

  const boxWidth = (contentWidth - 6) / 2;
  const boxHeight = 52;
  const leftX = margin;
  const rightX = margin + boxWidth + 6;

  // Guest Signature Box
  doc.setDrawColor(200, 200, 200);
  doc.setFillColor(252, 252, 252);
  doc.roundedRect(leftX, y, boxWidth, boxHeight, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(25, 25, 25);
  doc.text('GUEST DECLARATION & SIGNATURE', leftX + 4, y + 6);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.3);
  doc.setTextColor(80, 80, 80);
  const guestDeclLines = doc.splitTextToSize(
    `Accepted all 28 Terms & Conditions (${booking.tc_version || 'v1.0'}).`,
    boxWidth - 8,
  );
  doc.text(guestDeclLines, leftX + 4, y + 11);

  if (booking.guest_signature_data) {
    try {
      doc.setFillColor(255, 255, 255);
      doc.rect(leftX + 4, y + 16, boxWidth - 8, 20, 'F');
      doc.addImage(
        booking.guest_signature_data,
        'PNG',
        leftX + 6,
        y + 17,
        boxWidth - 12,
        18,
        undefined,
        'FAST',
      );
    } catch {
      doc.text('[Guest Signature Recorded]', leftX + 4, y + 26);
    }
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(25, 25, 25);
  doc.text(`Guest: ${booking.guest_name}`, leftX + 4, y + 42);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(95, 95, 95);
  doc.text(`Accepted At: ${fmtDateTime(booking.agreed_at)}`, leftX + 4, y + 47);

  // Staff Declaration & Signature Box
  doc.setDrawColor(booking.staff_signed ? 223 : 200, booking.staff_signed ? 169 : 200, booking.staff_signed ? 24 : 200);
  doc.setFillColor(252, 252, 252);
  doc.roundedRect(rightX, y, boxWidth, boxHeight, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(25, 25, 25);
  doc.text('STAFF DECLARATION & SIGNATURE', rightX + 4, y + 6);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(80, 80, 80);
  const staffDeclShort = doc.splitTextToSize(
    booking.staff_declaration_text || DEFAULT_STAFF_DECLARATION,
    boxWidth - 8,
  );
  doc.text(staffDeclShort.slice(0, 3), rightX + 4, y + 10.5);

  if (booking.staff_signed && booking.staff_signature_data) {
    try {
      doc.setFillColor(255, 255, 255);
      doc.rect(rightX + 4, y + 20, boxWidth - 8, 17, 'F');
      doc.addImage(
        booking.staff_signature_data,
        'PNG',
        rightX + 6,
        y + 20.5,
        boxWidth - 12,
        16,
        undefined,
        'FAST',
      );
    } catch {
      doc.text('[Staff Signature Recorded]', rightX + 4, y + 28);
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.8);
    doc.setTextColor(25, 25, 25);
    doc.text(`Verified By: ${booking.staff_name || 'Buddha Village Staff'}`, rightX + 4, y + 42);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(95, 95, 95);
    doc.text(`Signed At: ${fmtDateTime(booking.staff_signed_at)}`, rightX + 4, y + 47);
  } else {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8);
    doc.setTextColor(150, 120, 40);
    doc.text('Pending Staff Counter-Signature', rightX + 4, y + 31);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(120, 120, 120);
    doc.text('Guest submission copy (unsigned by staff)', rightX + 4, y + 45);
  }

  y += boxHeight + 8;

  // Footer on every page
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setDrawColor(223, 169, 24);
    doc.setLineWidth(0.25);
    doc.line(margin, pageHeight - 12, pageWidth - margin, pageHeight - 12);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(120, 120, 120);
    doc.text(
      `Buddha Village Resort, Chikaballapur  |  Ref: ${booking.booking_ref}  |  Form: ${booking.form_version || booking.tc_version}`,
      margin,
      pageHeight - 7.5,
    );
    doc.text(`Page ${p} of ${totalPages}`, pageWidth - margin, pageHeight - 7.5, {
      align: 'right',
    });
  }

  const safeGuest = (booking.guest_name || 'Guest').replace(/[^a-zA-Z0-9]+/g, '_');
  const suffix = booking.staff_signed ? 'Signed' : 'GuestCopy';
  const filename = `BuddhaVillage_${booking.booking_ref}_${safeGuest}_${suffix}.pdf`;
  const blob = doc.output('blob');
  const pdfDataUri = doc.output('datauristring');

  return { doc, blob, pdfDataUri, filename };
}
