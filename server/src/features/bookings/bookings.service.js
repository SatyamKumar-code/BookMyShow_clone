import crypto from 'node:crypto';
import mongoose from 'mongoose';
import QRCode from 'qrcode';
import Razorpay from 'razorpay';
import { env } from '../../config/env.js';
import { getRedisStatus, redisClient } from '../../config/redis.js';
import { AppError } from '../../middlewares/errorHandler.js';
import { Show } from '../events/show.model.js';
import { Booking } from './booking.model.js';
import { emitSeatBooked, emitSeatLocked, emitSeatUnlocked } from './bookings.socket.js';
import {
  resolveEffectiveEntryStatus,
  syncMissedBookingsForExpiredHalftime,
} from './entryWindow.js';

const LOCK_TTL_SECONDS = 300;
const LOCK_TTL_MS = LOCK_TTL_SECONDS * 1000;
const MAX_SEATS_PER_BOOKING = 6;
const CONVENIENCE_FEE_RATE = 0.08;
const CANCELLATION_FEE_RATE = 0.2;

export function calculateCancellationBreakdown(booking) {
  const subtotal = Number(booking.subtotal) || 0;
  const convenienceFee = Number(booking.convenienceFee) || 0;
  const totalAmount = Number(booking.totalAmount) || subtotal + convenienceFee;
  const cancellationFee = Math.round(subtotal * CANCELLATION_FEE_RATE);
  const refundAmount = Math.max(0, subtotal - cancellationFee);
  return {
    totalPaid: totalAmount,
    cancellationFee,
    nonRefundableFee: convenienceFee,
    refundAmount,
    retainedAmount: totalAmount - refundAmount,
  };
}

function enrichBookingLifecycle(booking, { isAdmin = false } = {}) {
  const now = new Date();
  const showStart = booking.showId?.startTime ? new Date(booking.showId.startTime) : null;
  let lifecycleStatus = 'upcoming';

  if (booking.paymentStatus === 'refunded') {
    lifecycleStatus = 'cancelled';
  } else if (showStart && showStart <= now) {
    lifecycleStatus = 'past';
  }

  const effectiveEntryStatus = resolveEffectiveEntryStatus(booking, now);

  const canCancel =
    !isAdmin &&
    booking.paymentStatus === 'paid' &&
    lifecycleStatus === 'upcoming' &&
    effectiveEntryStatus === 'pending';

  return {
    ...booking,
    entryStatus: effectiveEntryStatus,
    lifecycleStatus,
    canCancel,
    refundPreview: canCancel ? calculateCancellationBreakdown(booking) : null,
  };
}

function getRazorpayClient() {
  if (env.razorpayKeyId && env.razorpayKeySecret) {
    return new Razorpay({
      key_id: env.razorpayKeyId,
      key_secret: env.razorpayKeySecret,
    });
  }
  return null;
}

function normalizeSeatIds(seatIds) {
  if (!Array.isArray(seatIds)) return [];
  return [...new Set(seatIds.map((id) => String(id).trim().toUpperCase()).filter(Boolean))];
}

function calculateTotals(seats) {
  const subtotal = seats.reduce((sum, s) => sum + Number(s.price), 0);
  const convenienceFee = Math.round(subtotal * CONVENIENCE_FEE_RATE);
  const totalAmount = subtotal + convenienceFee;
  return { subtotal, convenienceFee, totalAmount };
}

async function setRedisSeatLockShadow(showId, seatIds, userId) {
  if (getRedisStatus() !== 'ready') return;
  try {
    const pipeline = redisClient.pipeline();
    for (const seatId of seatIds) {
      pipeline.set(`seatlock:${showId}:${seatId}`, userId, 'EX', LOCK_TTL_SECONDS);
    }
    await pipeline.exec();
  } catch (err) {
    console.warn('[Redis] Seat lock shadow write skipped:', err.message);
  }
}

async function clearRedisSeatLockShadow(showId, seatIds) {
  if (getRedisStatus() !== 'ready' || !seatIds.length) return;
  try {
    const keys = seatIds.map((seatId) => `seatlock:${showId}:${seatId}`);
    await redisClient.del(...keys);
  } catch (err) {
    console.warn('[Redis] Seat lock shadow clear skipped:', err.message);
  }
}

/**
 * Atomically lock up to 6 seats for 5 minutes using MongoDB findOneAndUpdate.
 */
export async function lockSeats({ showId, seatIds, userId, io }) {
  const uniqueSeatIds = normalizeSeatIds(seatIds);

  if (uniqueSeatIds.length === 0) {
    throw new AppError('Select at least 1 seat to proceed', 400);
  }
  if (uniqueSeatIds.length > MAX_SEATS_PER_BOOKING) {
    throw new AppError(`You can book at most ${MAX_SEATS_PER_BOOKING} seats per transaction`, 400);
  }

  const userObjectId = new mongoose.Types.ObjectId(userId);
  const now = new Date();
  const lockExpiresAt = new Date(now.getTime() + LOCK_TTL_MS);

  // Release any prior non-selected locks held by this user on the same show
  const prevShow = await Show.findById(showId, { seats: 1 }).lean();
  if (!prevShow) {
    throw new AppError('Showtime not found', 404);
  }

  const previouslyLockedByUser = prevShow.seats
    .filter(
      (s) =>
        s.status === 'locked' &&
        s.lockedBy?.toString() === userId &&
        !uniqueSeatIds.includes(s.seatId)
    )
    .map((s) => s.seatId);

  if (previouslyLockedByUser.length > 0) {
    await Show.updateOne(
      { _id: showId },
      {
        $set: {
          'seats.$[prev].status': 'available',
          'seats.$[prev].lockedBy': null,
          'seats.$[prev].lockExpiresAt': null,
        },
      },
      {
        arrayFilters: [
          {
            'prev.seatId': { $in: previouslyLockedByUser },
            'prev.lockedBy': userObjectId,
            'prev.status': 'locked',
          },
        ],
      }
    );
    await clearRedisSeatLockShadow(showId, previouslyLockedByUser);
    emitSeatUnlocked(io, showId, { seatIds: previouslyLockedByUser });
  }

  const updatedShow = await Show.findOneAndUpdate(
    {
      _id: showId,
      seats: {
        $all: uniqueSeatIds.map((seatId) => ({
          $elemMatch: {
            seatId,
            $or: [
              { status: 'available' },
              { status: 'locked', lockExpiresAt: { $lt: now } },
              { status: 'locked', lockedBy: userObjectId },
            ],
          },
        })),
      },
    },
    {
      $set: {
        'seats.$[target].status': 'locked',
        'seats.$[target].lockedBy': userObjectId,
        'seats.$[target].lockExpiresAt': lockExpiresAt,
      },
    },
    {
      new: true,
      arrayFilters: [{ 'target.seatId': { $in: uniqueSeatIds } }],
    }
  ).lean();

  if (!updatedShow) {
    throw new AppError(
      'One or more selected seats were just locked or booked by another user. Please pick different seats.',
      409
    );
  }

  const lockedSeats = updatedShow.seats
    .filter((s) => uniqueSeatIds.includes(s.seatId))
    .map((s) => ({
      seatId: s.seatId,
      tier: s.tier,
      price: s.price,
    }));

  const totals = calculateTotals(lockedSeats);

  await setRedisSeatLockShadow(showId, uniqueSeatIds, userId);
  emitSeatLocked(io, showId, {
    seatIds: uniqueSeatIds,
    lockedBy: userId,
    lockExpiresAt,
  });

  return {
    showId,
    lockedSeats,
    lockExpiresAt,
    ...totals,
  };
}

/**
 * Release seats currently locked by the requesting user.
 */
export async function unlockSeats({ showId, seatIds, userId, io }) {
  const uniqueSeatIds = normalizeSeatIds(seatIds);
  const userObjectId = new mongoose.Types.ObjectId(userId);

  const filter =
    uniqueSeatIds.length > 0
      ? {
          'target.seatId': { $in: uniqueSeatIds },
          'target.status': 'locked',
          'target.lockedBy': userObjectId,
        }
      : {
          'target.status': 'locked',
          'target.lockedBy': userObjectId,
        };

  const before = await Show.findById(showId, { seats: 1 }).lean();
  if (!before) {
    throw new AppError('Showtime not found', 404);
  }

  const seatsToRelease = before.seats
    .filter(
      (s) =>
        s.status === 'locked' &&
        s.lockedBy?.toString() === userId &&
        (uniqueSeatIds.length === 0 || uniqueSeatIds.includes(s.seatId))
    )
    .map((s) => s.seatId);

  if (seatsToRelease.length === 0) {
    return { releasedSeatIds: [] };
  }

  await Show.updateOne(
    { _id: showId },
    {
      $set: {
        'seats.$[target].status': 'available',
        'seats.$[target].lockedBy': null,
        'seats.$[target].lockExpiresAt': null,
      },
    },
    { arrayFilters: [filter] }
  );

  await clearRedisSeatLockShadow(showId, seatsToRelease);
  emitSeatUnlocked(io, showId, { seatIds: seatsToRelease });

  return { releasedSeatIds: seatsToRelease };
}

/**
 * Validate active user locks and create a Razorpay or simulated checkout order.
 */
export async function createCheckoutOrder({ showId, seatIds, userId }) {
  const uniqueSeatIds = normalizeSeatIds(seatIds);
  if (uniqueSeatIds.length === 0) {
    throw new AppError('No seats specified for checkout', 400);
  }

  const now = new Date();
  const show = await Show.findById(showId)
    .populate('eventId', 'title posterUrl category')
    .populate('venueId', 'name city screenName')
    .lean();

  if (!show) {
    throw new AppError('Showtime not found', 404);
  }

  const heldSeats = [];
  for (const seatId of uniqueSeatIds) {
    const seat = show.seats.find((s) => s.seatId === seatId);
    if (
      !seat ||
      seat.status !== 'locked' ||
      seat.lockedBy?.toString() !== userId ||
      !seat.lockExpiresAt ||
      new Date(seat.lockExpiresAt) <= now
    ) {
      throw new AppError(
        `Seat ${seatId} lock has expired or is held by another user. Please re-select seats.`,
        409
      );
    }
    heldSeats.push({
      seatId: seat.seatId,
      tier: seat.tier,
      price: seat.price,
    });
  }

  const { subtotal, convenienceFee, totalAmount } = calculateTotals(heldSeats);
  const bookingCode = `BMS-${new Date().getFullYear()}-${crypto
    .randomBytes(3)
    .toString('hex')
    .toUpperCase()}`;

  const razorpay = getRazorpayClient();
  let razorpayOrderId = `order_sim_${crypto.randomBytes(6).toString('hex')}`;
  let isSimulated = true;

  if (razorpay) {
    const order = await razorpay.orders.create({
      amount: totalAmount * 100,
      currency: 'INR',
      receipt: bookingCode,
    });
    razorpayOrderId = order.id;
    isSimulated = false;
  }

  const booking = await Booking.create({
    bookingCode,
    userId,
    showId: show._id,
    eventId: show.eventId._id,
    venueId: show.venueId._id,
    seats: heldSeats,
    subtotal,
    convenienceFee,
    totalAmount,
    paymentStatus: 'pending',
    razorpayOrderId,
  });

  const lockExpiresAt = show.seats.find((s) => s.seatId === uniqueSeatIds[0])?.lockExpiresAt;

  return {
    booking: {
      _id: booking._id,
      bookingCode: booking.bookingCode,
      seats: booking.seats,
      subtotal,
      convenienceFee,
      totalAmount,
      razorpayOrderId,
      isSimulated,
      razorpayKeyId: env.razorpayKeyId || null,
      lockExpiresAt,
      show: {
        _id: show._id,
        startTime: show.startTime,
        format: show.format,
        language: show.language,
        event: show.eventId,
        venue: show.venueId,
      },
    },
  };
}

/**
 * Verify payment signature, convert locked seats to booked, and generate QR ticket.
 */
export async function verifyPaymentAndConfirmBooking({
  bookingId,
  razorpayOrderId,
  razorpayPaymentId,
  razorpaySignature,
  paymentMethod,
  paymentMethodLabel,
  userId,
  io,
}) {
  const booking = await Booking.findById(bookingId)
    .populate('eventId', 'title posterUrl category')
    .populate('venueId', 'name city address screenName')
    .populate('showId', 'startTime format language');

  if (!booking) {
    throw new AppError('Booking order not found', 404);
  }
  if (booking.userId.toString() !== userId) {
    throw new AppError('Unauthorized access to this booking', 403);
  }
  if (booking.paymentStatus === 'paid') {
    return { booking };
  }

  const isRazorpayConfigured = Boolean(env.razorpayKeyId && env.razorpayKeySecret);
  if (isRazorpayConfigured) {
    if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
      throw new AppError('Missing Razorpay verification details', 400);
    }
    const expectedSignature = crypto
      .createHmac('sha256', env.razorpayKeySecret)
      .update(`${razorpayOrderId}|${razorpayPaymentId}`)
      .digest('hex');

    if (expectedSignature !== razorpaySignature) {
      throw new AppError('Payment signature verification failed', 400);
    }
  }

  const seatIds = booking.seats.map((s) => s.seatId);
  const userObjectId = new mongoose.Types.ObjectId(userId);
  const showId = booking.showId._id.toString();

  const updatedShow = await Show.findOneAndUpdate(
    {
      _id: showId,
      seats: {
        $all: seatIds.map((seatId) => ({
          $elemMatch: {
            seatId,
            status: 'locked',
            lockedBy: userObjectId,
          },
        })),
      },
    },
    {
      $set: {
        'seats.$[target].status': 'booked',
        'seats.$[target].lockedBy': null,
        'seats.$[target].lockExpiresAt': null,
      },
    },
    {
      new: true,
      arrayFilters: [{ 'target.seatId': { $in: seatIds } }],
    }
  );

  if (!updatedShow) {
    booking.paymentStatus = 'failed';
    await booking.save();
    throw new AppError(
      'Your seat hold expired before payment completed. Please select seats again.',
      409
    );
  }

  const qrPayload = JSON.stringify({
    bookingCode: booking.bookingCode,
    event: booking.eventId.title,
    venue: `${booking.venueId.name} (${booking.venueId.screenName})`,
    showTime: booking.showId.startTime,
    seats: seatIds,
  });

  const qrCodeDataUrl = await QRCode.toDataURL(qrPayload, {
    width: 240,
    margin: 2,
    color: {
      dark: '#1F2533',
      light: '#FFFFFF',
    },
  });

  let resolvedMethod = paymentMethod || 'upi';
  let resolvedMethodLabel = paymentMethodLabel || 'UPI (Google Pay / PhonePe)';

  if (isRazorpayConfigured && razorpayPaymentId) {
    try {
      const razorpay = getRazorpayClient();
      const paymentInfo = await razorpay.payments.fetch(razorpayPaymentId);
      if (paymentInfo?.method) {
        const validMethods = ['upi', 'card', 'netbanking', 'wallet'];
        resolvedMethod = validMethods.includes(paymentInfo.method)
          ? paymentInfo.method
          : 'razorpay';
        resolvedMethodLabel = `${paymentInfo.method.toUpperCase()} (Razorpay Original Source)`;
      }
    } catch {
      resolvedMethod = 'razorpay';
      resolvedMethodLabel = 'Razorpay Original Payment Source';
    }
  }

  booking.paymentStatus = 'paid';
  booking.paymentMethod = resolvedMethod;
  booking.paymentMethodLabel = resolvedMethodLabel;
  booking.razorpayPaymentId =
    razorpayPaymentId || `pay_sim_${crypto.randomBytes(6).toString('hex')}`;
  booking.qrCodeDataUrl = qrCodeDataUrl;
  await booking.save();

  await clearRedisSeatLockShadow(showId, seatIds);
  emitSeatBooked(io, showId, { seatIds });

  return { booking: enrichBookingLifecycle(booking.toObject()) };
}

/**
 * Cancel a paid booking before showtime, deduct cancellation fee,
 * refund net amount to the original payment method, and release seats in real time.
 */
export async function cancelBooking({ bookingCode, reason = '', userId, io }) {
  const booking = await Booking.findOne({ bookingCode })
    .populate('eventId', 'title posterUrl category')
    .populate('venueId', 'name city address screenName')
    .populate('showId', 'startTime format language');

  if (!booking) {
    throw new AppError('Booking not found', 404);
  }
  if (booking.userId.toString() !== userId) {
    throw new AppError('Forbidden: you can only cancel your own booking', 403);
  }
  if (booking.paymentStatus === 'refunded') {
    throw new AppError('This booking has already been cancelled and refunded', 400);
  }
  if (booking.paymentStatus !== 'paid') {
    throw new AppError('Only confirmed paid bookings can be cancelled', 400);
  }
  if (booking.entryStatus === 'checked_in') {
    throw new AppError('Ticket has already been scanned for venue entry and cannot be cancelled.', 400);
  }

  const now = new Date();
  if (!booking.showId?.startTime || new Date(booking.showId.startTime) <= now) {
    throw new AppError(
      'Show has already started or completed. Tickets cannot be cancelled after showtime.',
      400
    );
  }

  const breakdown = calculateCancellationBreakdown(booking);
  let razorpayRefundId = `rfnd_sim_${crypto.randomBytes(6).toString('hex')}`;

  const razorpay = getRazorpayClient();
  const isLivePayment =
    Boolean(razorpay) &&
    booking.razorpayPaymentId &&
    !booking.razorpayPaymentId.startsWith('pay_sim_');

  if (isLivePayment && breakdown.refundAmount > 0) {
    try {
      const refundRes = await razorpay.payments.refund(booking.razorpayPaymentId, {
        amount: breakdown.refundAmount * 100,
        notes: {
          bookingCode: booking.bookingCode,
          reason: reason || 'User cancelled before showtime',
        },
      });
      razorpayRefundId = refundRes.id;
    } catch (err) {
      throw new AppError(
        `Original payment refund failed: ${err?.error?.description || err.message}`,
        502
      );
    }
  }

  const seatIds = booking.seats.map((s) => s.seatId);
  const showId = booking.showId._id.toString();

  await Show.updateOne(
    { _id: showId },
    {
      $set: {
        'seats.$[target].status': 'available',
        'seats.$[target].lockedBy': null,
        'seats.$[target].lockExpiresAt': null,
      },
    },
    {
      arrayFilters: [
        {
          'target.seatId': { $in: seatIds },
          'target.status': 'booked',
        },
      ],
    }
  );

  booking.paymentStatus = 'refunded';
  booking.cancellationFee = breakdown.cancellationFee;
  booking.refundAmount = breakdown.refundAmount;
  booking.refundStatus = 'processed';
  booking.razorpayRefundId = razorpayRefundId;
  booking.cancelledAt = now;
  booking.cancellationReason = String(reason || '').trim().slice(0, 200);
  await booking.save();

  emitSeatUnlocked(io, showId, { seatIds });

  return {
    booking: enrichBookingLifecycle(booking.toObject()),
    refundSummary: {
      ...breakdown,
      razorpayRefundId,
      refundedTo: booking.paymentMethodLabel || 'Original Payment Method',
    },
  };
}

export async function getMyBookings(userId) {
  await syncMissedBookingsForExpiredHalftime();

  const bookings = await Booking.find({
    userId,
    paymentStatus: { $in: ['paid', 'refunded'] },
  })
    .populate('eventId', 'title posterUrl category durationMinutes')
    .populate('venueId', 'name city screenName')
    .populate('showId', 'startTime format language')
    .sort({ createdAt: -1 })
    .lean();

  return bookings.map((b) => enrichBookingLifecycle(b));
}

export async function getBookingByCode(bookingCode, user) {
  const booking = await Booking.findOne({ bookingCode })
    .populate('eventId', 'title posterUrl category durationMinutes')
    .populate('venueId', 'name city address screenName')
    .populate('showId', 'startTime format language')
    .lean();

  if (!booking) {
    throw new AppError('Ticket not found', 404);
  }

  if (booking.userId.toString() !== user.id && user.role !== 'admin') {
    throw new AppError('Forbidden: you cannot view this ticket', 403);
  }

  return enrichBookingLifecycle(booking, { isAdmin: user.role === 'admin' });
}
