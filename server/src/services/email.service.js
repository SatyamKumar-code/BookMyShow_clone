import nodemailer from 'nodemailer';
import { env } from '../config/env.js';

let cachedTransporter = null;

function getTransporter() {
  if (!env.smtpHost || !env.smtpUser || !env.smtpPass) {
    return null;
  }
  if (!cachedTransporter) {
    cachedTransporter = nodemailer.createTransport({
      host: env.smtpHost,
      port: env.smtpPort,
      secure: env.smtpPort === 465,
      auth: {
        user: env.smtpUser,
        pass: env.smtpPass,
      },
    });
  }
  return cachedTransporter;
}

async function sendMailSafe(mailOptions, previewLabel) {
  const transporter = getTransporter();
  if (!transporter) {
    console.log(`[Email:DryRun] ${previewLabel} -> ${mailOptions.to}`);
    return { sent: false, skipped: true };
  }

  try {
    const info = await transporter.sendMail({
      from: env.smtpFrom || env.smtpUser,
      ...mailOptions,
    });
    return { sent: true, messageId: info.messageId };
  } catch (err) {
    console.warn(`[Email] Failed (${previewLabel}):`, err.message);
    return { sent: false, error: err.message };
  }
}

export async function sendBookingConfirmationEmail({ toEmail, userName, booking }) {
  if (!toEmail) return { sent: false };

  const seatsText = (booking.seats || []).map((s) => s.seatId).join(', ');
  const snacksHtml =
    booking.snacks?.length > 0
      ? `<p><strong>Snacks &amp; Beverages:</strong> ${booking.snacks
          .map((s) => `${s.name} x${s.quantity}`)
          .join(', ')}</p>`
      : '';

  const attachments = [];
  if (booking.qrCodeDataUrl?.startsWith('data:image/png;base64,')) {
    const base64Data = booking.qrCodeDataUrl.replace(/^data:image\/png;base64,/, '');
    attachments.push({
      filename: `${booking.bookingCode}-qr.png`,
      content: Buffer.from(base64Data, 'base64'),
      cid: 'ticketqr',
    });
  }

  return sendMailSafe(
    {
      to: toEmail,
      subject: `M-Ticket Confirmed: ${booking.eventId?.title || 'Event'} (${booking.bookingCode})`,
      html: `
        <div style="font-family: sans-serif; max-width: 520px; margin: 0 auto; border: 1px solid #e5e7eb; border-radius: 10px; overflow: hidden;">
          <div style="background: #1F2533; color: #fff; padding: 16px 20px;">
            <h2 style="margin: 0; font-size: 18px;">book<span style="color: #F84464;">my</span>show · M-Ticket</h2>
          </div>
          <div style="padding: 20px; color: #333;">
            <p>Hi <strong>${userName || 'Guest'}</strong>, your booking is confirmed!</p>
            <p><strong>Booking Code:</strong> ${booking.bookingCode}</p>
            <p><strong>Event:</strong> ${booking.eventId?.title || 'Event'}</p>
            <p><strong>Venue:</strong> ${booking.venueId?.name || ''} (${booking.venueId?.screenName || ''})</p>
            <p><strong>Seats:</strong> ${seatsText}</p>
            ${snacksHtml}
            <p><strong>Total Paid:</strong> ₹${booking.totalAmount}</p>
            ${
              attachments.length
                ? `<div style="text-align:center; margin-top:16px;"><img src="cid:ticketqr" alt="QR Ticket" width="180" /></div>`
                : ''
            }
          </div>
        </div>
      `,
      attachments,
    },
    `Booking Confirmation ${booking.bookingCode}`
  );
}

export async function sendCancellationRefundEmail({
  toEmail,
  userName,
  booking,
  refundSummary,
  isVenueCancelled = false,
}) {
  if (!toEmail) return { sent: false };

  const subjectPrefix = isVenueCancelled ? 'Show Cancelled — 100% Refund Issued' : 'Ticket Cancelled & Refunded';

  return sendMailSafe(
    {
      to: toEmail,
      subject: `${subjectPrefix}: ${booking.bookingCode}`,
      html: `
        <div style="font-family: sans-serif; max-width: 520px; margin: 0 auto; border: 1px solid #e5e7eb; border-radius: 10px; padding: 20px; color: #333;">
          <h3 style="margin-top: 0; color: #F84464;">${subjectPrefix}</h3>
          <p>Hi <strong>${userName || 'Guest'}</strong>,</p>
          <p>Booking <strong>${booking.bookingCode}</strong> for <strong>${
        booking.eventId?.title || 'Event'
      }</strong> has been cancelled.</p>
          <p><strong>Refund Amount:</strong> ₹${refundSummary.refundAmount}</p>
          <p><strong>Cancellation Fee:</strong> ₹${refundSummary.cancellationFee || 0}</p>
          <p><strong>Refunded To:</strong> ${refundSummary.refundedTo || booking.paymentMethodLabel || 'Original Payment Method'}</p>
          <p><strong>Refund Reference:</strong> ${refundSummary.razorpayRefundId}</p>
        </div>
      `,
    },
    `Refund Receipt ${booking.bookingCode}`
  );
}

export async function sendWaitlistNotificationEmail({
  toEmail,
  userName,
  eventTitle,
  venueName,
  showStartTime,
}) {
  if (!toEmail) return { sent: false };

  return sendMailSafe(
    {
      to: toEmail,
      subject: `Seats Available Now: ${eventTitle}`,
      html: `
        <div style="font-family: sans-serif; max-width: 520px; margin: 0 auto; border: 1px solid #e5e7eb; border-radius: 10px; padding: 20px; color: #333;">
          <h3 style="margin-top: 0; color: #1EA83C;">Seats Opened Up!</h3>
          <p>Hi <strong>${userName || 'Movie Lover'}</strong>,</p>
          <p>Seats just became available for <strong>${eventTitle}</strong> at <strong>${venueName}</strong> (${new Date(
        showStartTime
      ).toLocaleString('en-IN')}).</p>
          <p>Visit BookMyShow now to lock your seats before they sell out again!</p>
        </div>
      `,
    },
    `Waitlist Alert ${eventTitle}`
  );
}

export async function sendPasswordResetOtpEmail({ toEmail, userName, otpCode }) {
  if (!toEmail) return { sent: false };

  return sendMailSafe(
    {
      to: toEmail,
      subject: `BookMyShow Password Reset OTP: ${otpCode}`,
      html: `
        <div style="font-family: sans-serif; max-width: 520px; margin: 0 auto; border: 1px solid #e5e7eb; border-radius: 10px; padding: 20px; color: #333;">
          <h3 style="margin-top: 0; color: #F84464;">Password Reset Request</h3>
          <p>Hi <strong>${userName || 'Guest'}</strong>,</p>
          <p>Use the following 6-digit verification OTP to reset your BookMyShow password. This code expires in <strong>10 minutes</strong>.</p>
          <div style="margin: 18px 0; padding: 14px; background: #F5F5F5; border-radius: 8px; text-align: center; font-size: 24px; font-weight: bold; letter-spacing: 6px; color: #1F2533;">
            ${otpCode}
          </div>
          <p style="font-size: 12px; color: #666;">If you did not request a password reset, you can safely ignore this email.</p>
        </div>
      `,
    },
    `Password Reset OTP`
  );
}

export async function sendShowReminderEmail({ toEmail, userName, booking }) {
  if (!toEmail) return { sent: false };
  const seatsText = (booking.seats || []).map((s) => s.seatId).join(', ');

  return sendMailSafe(
    {
      to: toEmail,
      subject: `Reminder: ${booking.eventId?.title || 'Your Show'} starts soon!`,
      html: `
        <div style="font-family: sans-serif; max-width: 520px; margin: 0 auto; border: 1px solid #e5e7eb; border-radius: 10px; padding: 20px; color: #333;">
          <h3 style="margin-top: 0; color: #F84464;">Show Starting Within 2 Hours</h3>
          <p>Hi <strong>${userName || 'Movie Lover'}</strong>,</p>
          <p>Friendly reminder for <strong>${booking.eventId?.title || 'your show'}</strong> at <strong>${
        booking.venueId?.name || 'Venue'
      }</strong> (${booking.venueId?.screenName || ''}).</p>
          <p><strong>Booking ID:</strong> ${booking.bookingCode}<br/>
          <strong>Seats:</strong> ${seatsText}<br/>
          <strong>Showtime:</strong> ${new Date(booking.showId?.startTime).toLocaleString('en-IN')}</p>
          <p style="font-size: 12px; color: #666;">Gate scanning opens 30 minutes before showtime. Keep your M-Ticket QR ready!</p>
        </div>
      `,
    },
    `2h Reminder ${booking.bookingCode}`
  );
}

export async function sendGiftCardEmail({
  toEmail,
  recipientName,
  senderName,
  giftCard,
  plainPin,
}) {
  if (!toEmail) return { sent: false };

  return sendMailSafe(
    {
      to: toEmail,
      subject: `You received a ₹${giftCard.initialAmount} BookMyShow E-Gift Card!`,
      html: `
        <div style="font-family: sans-serif; max-width: 520px; margin: 0 auto; border: 1px solid #e5e7eb; border-radius: 10px; padding: 20px; color: #333;">
          <h3 style="margin-top: 0; color: #F84464;">BookMyShow E-Gift Card</h3>
          <p>Hi <strong>${recipientName || 'Movie Lover'}</strong>,</p>
          <p><strong>${senderName || 'A friend'}</strong> sent you a BookMyShow Gift Card worth <strong>₹${giftCard.initialAmount}</strong>!</p>
          ${giftCard.message ? `<blockquote style="margin: 12px 0; padding: 10px; background: #f9fafb; border-left: 3px solid #F84464;">"${giftCard.message}"</blockquote>` : ''}
          <div style="margin: 16px 0; padding: 14px; background: #1F2533; color: #fff; border-radius: 8px;">
            <p style="margin: 0; font-size: 12px; color: #d1d5db;">GIFT CARD CODE</p>
            <p style="margin: 4px 0 10px; font-size: 18px; font-weight: bold; letter-spacing: 1px;">${giftCard.code}</p>
            <p style="margin: 0; font-size: 12px; color: #d1d5db;">4-DIGIT PIN: <strong style="color: #fff;">${plainPin}</strong></p>
          </div>
          <p style="font-size: 12px; color: #666;">Valid until ${new Date(giftCard.expiresAt).toLocaleDateString('en-IN')}. Partial balances stay saved for your next booking.</p>
        </div>
      `,
    },
    `Gift Card ${giftCard.code}`
  );
}

export async function sendLogin2faOtpEmail({ toEmail, userName, otpCode }) {
  if (!toEmail) return { sent: false };
  return sendMailSafe(
    {
      to: toEmail,
      subject: 'Your BookMyShow Login Verification Code (2FA)',
      html: `
        <div style="font-family: sans-serif; max-width: 480px; margin: 0 auto; border: 1px solid #e5e7eb; border-radius: 10px; padding: 20px; color: #333;">
          <h3 style="margin-top: 0; color: #F84464;">2-Step Login Verification</h3>
          <p>Hi <strong>${userName || 'User'}</strong>,</p>
          <p>Enter this 6-digit code to finish signing in to your BookMyShow account (valid for 10 minutes):</p>
          <div style="margin: 16px 0; padding: 12px; background: #1F2533; color: #fff; text-align: center; font-size: 24px; letter-spacing: 6px; font-weight: bold; border-radius: 8px;">
            ${otpCode}
          </div>
          <p style="font-size: 12px; color: #666;">If you did not attempt to sign in, please change your password right away.</p>
        </div>
      `,
    },
    `Login 2FA OTP`
  );
}

export async function sendLoginAlertEmail({ toEmail, userName, ipAddress = '', userAgent = '' }) {
  if (!toEmail) return { sent: false };
  return sendMailSafe(
    {
      to: toEmail,
      subject: 'Security Alert: New Sign-In to Your BookMyShow Account',
      html: `
        <div style="font-family: sans-serif; max-width: 480px; margin: 0 auto; border: 1px solid #e5e7eb; border-radius: 10px; padding: 20px; color: #333;">
          <h3 style="margin-top: 0; color: #1F2533;">New Account Sign-In</h3>
          <p>Hi <strong>${userName || 'User'}</strong>,</p>
          <p>Your account was just signed in on <strong>${new Date().toLocaleString('en-IN')}</strong>.</p>
          <p style="font-size: 12px; color: #555;">
            <strong>IP:</strong> ${ipAddress || 'Unknown'}<br/>
            <strong>Device:</strong> ${String(userAgent || 'Browser').slice(0, 120)}
          </p>
          <p style="font-size: 12px; color: #666;">If this wasn't you, open Account Security and use "Sign Out of All Devices".</p>
        </div>
      `,
    },
    `Login Security Alert`
  );
}

export async function sendSupportResolutionEmail({ toEmail, userName, ticket }) {
  if (!toEmail) return { sent: false };
  return sendMailSafe(
    {
      to: toEmail,
      subject: `BookMyShow Support Update (${ticket.ticketCode}): ${ticket.status.toUpperCase()}`,
      html: `
        <div style="font-family: sans-serif; max-width: 520px; margin: 0 auto; border: 1px solid #e5e7eb; border-radius: 10px; padding: 20px; color: #333;">
          <h3 style="margin-top: 0; color: #F84464;">Support Ticket Update</h3>
          <p>Hi <strong>${userName || 'Customer'}</strong>,</p>
          <p>Your support ticket <strong>${ticket.ticketCode}</strong> (${ticket.subject}) has been updated to <strong>${ticket.status.toUpperCase()}</strong>.</p>
          ${ticket.goodwillCreditAmount > 0 ? `<p style="padding: 10px; background: #ecfdf5; border: 1px solid #10b981; border-radius: 6px; color: #065f46;"><strong>Goodwill Wallet Credit Issued:</strong> ₹${ticket.goodwillCreditAmount} has been credited to your BMS Wallet.</p>` : ''}
          ${ticket.adminNote ? `<p><strong>Support Note:</strong> ${ticket.adminNote}</p>` : ''}
        </div>
      `,
    },
    `Support ${ticket.ticketCode}`
  );
}

export async function sendReleaseAlertEmail({ toEmail, userName, event }) {
  if (!toEmail) return { sent: false };
  return sendMailSafe(
    {
      to: toEmail,
      subject: `Bookings Open: ${event?.title || 'Upcoming Release'} on BookMyShow`,
      html: `
        <div style="font-family: sans-serif; max-width: 520px; margin: 0 auto; border: 1px solid #e5e7eb; border-radius: 10px; padding: 20px; color: #333;">
          <h3 style="margin-top: 0; color: #F84464;">Bookings Are Now Live!</h3>
          <p>Hi <strong>${userName || 'Movie Buff'}</strong>,</p>
          <p>Great news — tickets for <strong>${event?.title}</strong> are now open for booking.</p>
          <p style="font-size: 12px; color: #666;">Formats: ${(event?.formats || ['2D']).join(', ')} · Languages: ${(event?.languages || ['English']).join(', ')}</p>
        </div>
      `,
    },
    `Release Alert ${event?.title || ''}`
  );
}

export async function sendTicketTransferEmail({ toEmail, userName, senderName, booking }) {
  if (!toEmail) return { sent: false };
  const seatList = (booking?.seats || []).map((s) => s.seatId).join(', ');
  return sendMailSafe(
    {
      to: toEmail,
      subject: `Ticket Transferred to You: ${booking?.bookingCode} (${booking?.eventId?.title || 'BookMyShow'})`,
      html: `
        <div style="font-family: sans-serif; max-width: 520px; margin: 0 auto; border: 1px solid #e5e7eb; border-radius: 10px; padding: 20px; color: #333;">
          <h3 style="margin-top: 0; color: #F84464;">You Received a BookMyShow M-Ticket!</h3>
          <p>Hi <strong>${userName || 'Movie Fan'}</strong>,</p>
          <p><strong>${senderName || 'A friend'}</strong> transferred booking <strong>${booking?.bookingCode}</strong> to your account.</p>
          <p><strong>Event:</strong> ${booking?.eventId?.title || 'Show'}<br/>
             <strong>Seats:</strong> ${seatList}</p>
          <p style="font-size: 12px; color: #666;">A fresh cryptographic QR pass has been issued under your My Bookings. The sender's previous QR is now invalid.</p>
        </div>
      `,
    },
    `Transfer ${booking?.bookingCode || ''}`
  );
}
