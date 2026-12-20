import { NextResponse } from 'next/server';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const {
      email,
      guest_name,
      booking_ref,
      booking_type,
      check_in_date,
      check_out_date,
      room_category,
      edit_url,
      editable_until,
    } = body;

    if (!email || !booking_ref || !edit_url) {
      return NextResponse.json({ sent: false, reason: 'missing_fields' }, { status: 400 });
    }

    const apiKey = process.env.RESEND_API_KEY;
    if (!apiKey) {
      return NextResponse.json({ sent: false, reason: 'email_not_configured' });
    }

    const typeLabel =
      booking_type === 'stay_celebration'
        ? 'Guest Stay & Celebration Booking'
        : 'Stay Booking Details';

    const expiryDisplay = editable_until
      ? new Date(editable_until).toLocaleString('en-IN', {
          dateStyle: 'medium',
          timeStyle: 'short',
        })
      : '24 hours from submission';

    const htmlContent = `
      <div style="font-family: 'Helvetica Neue', Arial, sans-serif; max-width: 600px; margin: 0 auto; background: #0A0A0A; color: #FFFFFF; border-radius: 16px; overflow: hidden; border: 1px solid #333;">
        <div style="padding: 28px 32px; border-bottom: 1px solid #262626; text-align: center;">
          <h1 style="margin: 0; color: #FFCB2B; font-weight: 500; letter-spacing: 1px;">Buddha Village Resort</h1>
          <p style="margin: 6px 0 0; color: #A0A0A0; font-size: 13px;">Booking Information Confirmation</p>
        </div>
        <div style="padding: 28px 32px;">
          <p style="color: #E5E5E5; font-size: 15px;">Dear <strong>${guest_name || 'Guest'}</strong>,</p>
          <p style="color: #A0A0A0; font-size: 14px; line-height: 1.6;">
            Thank you for submitting your booking details to Buddha Village Resort. Your submission has been recorded.
          </p>
          <div style="background: #1C1C1C; border: 1px solid rgba(255, 203, 43, 0.25); border-radius: 12px; padding: 18px 20px; margin: 20px 0;">
            <p style="margin: 4px 0; font-size: 13px; color: #A0A0A0;">Booking Reference: <strong style="color: #FFCB2B; font-family: monospace; font-size: 15px;">${booking_ref}</strong></p>
            <p style="margin: 4px 0; font-size: 13px; color: #A0A0A0;">Booking Type: <strong style="color: #FFFFFF;">${typeLabel}</strong></p>
            <p style="margin: 4px 0; font-size: 13px; color: #A0A0A0;">Room Category: <strong style="color: #FFFFFF;">${room_category || '-'}</strong></p>
            <p style="margin: 4px 0; font-size: 13px; color: #A0A0A0;">Stay Dates: <strong style="color: #FFFFFF;">${check_in_date || '-'} to ${check_out_date || '-'}</strong></p>
          </div>
          <p style="color: #A0A0A0; font-size: 13px; line-height: 1.6;">
            Need to make a correction? You can edit your submitted booking details within <strong>24 hours</strong> (until ${expiryDisplay}) using your private link below:
          </p>
          <div style="text-align: center; margin: 24px 0;">
            <a href="${edit_url}" style="display: inline-block; background: #FFCB2B; color: #030303; text-decoration: none; font-weight: 700; font-size: 13px; letter-spacing: 0.08em; text-transform: uppercase; padding: 12px 24px; border-radius: 8px;">
              View / Edit Booking (24h Window)
            </a>
          </div>
          <p style="color: #777777; font-size: 11px; word-break: break-all;">
            Direct secure link: ${edit_url}
          </p>
        </div>
      </div>
    `;

    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: 'Buddha Village Resort <onboarding@resend.dev>',
        to: email,
        subject: `Buddha Village Booking Confirmation (${booking_ref})`,
        html: htmlContent,
      }),
    });

    if (!response.ok) {
      return NextResponse.json({ sent: false, reason: 'provider_rejected' });
    }

    return NextResponse.json({ sent: true });
  } catch {
    return NextResponse.json({ sent: false, reason: 'internal_error' });
  }
}
