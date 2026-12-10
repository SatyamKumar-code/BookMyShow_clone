import crypto from 'node:crypto';
import mongoose from 'mongoose';
import QRCode from 'qrcode';
import {
  invalidateShowRelatedCaches,
  invalidateUserAuthCache,
  invalidateUserBookingsCache,
} from '../../config/cache.js';
import { env } from '../../config/env.js';
import { getRedisStatus, redisClient } from '../../config/redis.js';
import { AppError } from '../../middlewares/errorHandler.js';
import { sendBookingConfirmationEmail } from '../../services/email.service.js';
import { User } from '../auth/auth.model.js';
import { computeDynamicSeatPrice, resolveShowPricingContext } from '../events/pricingEngine.js';
import { Show } from '../events/show.model.js';
import { createInAppNotification } from '../notifications/notification.model.js';
import { Booking } from './booking.model.js';
import { emitSeatBooked, emitSeatLocked } from './bookings.socket.js';
import { signQrPayload } from './qrSecurity.js';
import { SplitSession } from './splitSession.model.js';
import { WalletTransaction } from './walletTransaction.model.js';

const SPLIT_LOCK_TTL_SECONDS = 900; // 15 minutes for friends to complete shared payment
const SPLIT_LOCK_TTL_MS = SPLIT_LOCK_TTL_SECONDS * 1000;
const CONVENIENCE_FEE_RATE = 0.08;

export function signFriendPassToken({ bookingCode, seatId }) {
  return crypto
    .createHmac('sha256', env.jwtSecret)
    .update(`FRIEND_PASS:${String(bookingCode || '').toUpperCase()}:${String(seatId || '').toUpperCase()}`)
    .digest('hex')
    .slice(0, 24);
}

export function verifyFriendPassToken({ bookingCode, seatId, token }) {
  if (!bookingCode || !seatId || !token) return false;
  const expected = Buffer.from(signFriendPassToken({ bookingCode, seatId }), 'utf8');
  const candidate = Buffer.from(String(token).trim(), 'utf8');
  if (expected.length !== candidate.length) return false;
  return crypto.timingSafeEqual(expected, candidate);
}

/**
 * Distribute per-seat prices + pro-rata convenience fee accurately so sum(shares) === totalAmount.
 */
export function buildSplitShares({ heldSeats = [], convenienceFee = 0, labels = [] }) {
  const count = heldSeats.length;
  if (count === 0) return { subtotal: 0, convenienceFee: 0, totalAmount: 0, participants: [] };

  const subtotal = heldSeats.reduce((sum, s) => sum + Number(s.price), 0);
  const fee = Math.max(0, Math.round(Number(convenienceFee) || 0));
  const totalAmount = subtotal + fee;

  const baseFeeShare = Math.floor(fee / count);
  const remainder = fee - baseFeeShare * count;

  const participants = heldSeats.map((seat, idx) => {
    const seatFee = baseFeeShare + (idx === 0 ? remainder : 0);
    const customLabel = labels[idx] ? String(labels[idx]).trim().slice(0, 60) : '';
    return {
      seatId: seat.seatId,
      tier: seat.tier || 'Standard',
      label: customLabel || (idx === 0 ? 'Organizer' : `Friend ${idx}`),
      amount: Math.max(0, Number(seat.price) + seatFee),
      paid: false,
      paidBy: null,
      paidByName: '',
      paidAt: null,
    };
  });

  return { subtotal, convenienceFee: fee, totalAmount, participants };
}

export async function initiateSplitSession({
  showId,
  seatIds,
  labels = [],
  userId,
  io,
}) {
  const uniqueSeatIds = [...new Set((seatIds || []).map((s) => String(s).trim().toUpperCase()).filter(Boolean))];
  if (uniqueSeatIds.length < 2) {
    throw new AppError('Select at least 2 seats to split payment with friends', 400);
  }

  const now = new Date();
  const expiresAt = new Date(now.getTime() + SPLIT_LOCK_TTL_MS);
  const userObjectId = new mongoose.Types.ObjectId(userId);

  const show = await Show.findOneAndUpdate(
    {
      _id: showId,
      seats: {
        $all: uniqueSeatIds.map((seatId) => ({
          $elemMatch: {
            seatId,
            status: 'locked',
            lockedBy: userObjectId,
            lockExpiresAt: { $gt: now },
          },
        })),
      },
    },
    {
      $set: {
        'seats.$[target].lockExpiresAt': expiresAt,
      },
    },
    {
      new: true,
      arrayFilters: [{ 'target.seatId': { $in: uniqueSeatIds } }],
    }
  )
    .populate('eventId', 'title posterUrl category')
    .populate('venueId', 'name city address screenName')
    .lean();

  if (!show) {
    throw new AppError(
      'One or more selected seat holds have expired. Re-select seats before splitting.',
      409
    );
  }

  if (getRedisStatus() === 'ready') {
    try {
      const pipeline = redisClient.pipeline();
      for (const seatId of uniqueSeatIds) {
        pipeline.set(`seatlock:${showId}:${seatId}`, userId, 'EX', SPLIT_LOCK_TTL_SECONDS);
      }
      await pipeline.exec();
    } catch {
      // MongoDB remains authoritative
    }
  }

  await invalidateShowRelatedCaches({ showId });
  emitSeatLocked(io, showId, {
    seatIds: uniqueSeatIds,
    lockedBy: userId,
    lockExpiresAt: expiresAt,
  });

  const pricingMeta = resolveShowPricingContext(show, now);
  const heldSeats = show.seats
    .filter((s) => uniqueSeatIds.includes(s.seatId))
    .map((s) => ({
      seatId: s.seatId,
      tier: s.tier,
      price: computeDynamicSeatPrice({ basePrice: s.price, context: pricingMeta }).effectivePrice,
    }));

  const rawSubtotal = heldSeats.reduce((sum, s) => sum + Number(s.price), 0);
  const fee = Math.round(rawSubtotal * CONVENIENCE_FEE_RATE);
  const { subtotal, convenienceFee, totalAmount, participants } = buildSplitShares({
    heldSeats,
    convenienceFee: fee,
    labels,
  });

  const splitCode = `SPLIT-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

  const splitSession = await SplitSession.create({
    splitCode,
    organizerId: userId,
    showId: show._id,
    eventId: show.eventId._id,
    venueId: show.venueId._id,
    seats: heldSeats,
    subtotal,
    convenienceFee,
    totalAmount,
    participants,
    expiresAt,
    status: 'open',
  });

  const populated = await SplitSession.findById(splitSession._id)
    .populate('eventId', 'title posterUrl category')
    .populate('venueId', 'name city address screenName')
    .populate('showId', 'startTime format language')
    .populate('organizerId', 'name')
    .lean();

  return populated;
}

export async function getSplitSessionByCode(splitCode) {
  const code = String(splitCode || '').trim().toUpperCase();
  const session = await SplitSession.findOne({ splitCode: code })
    .populate('eventId', 'title posterUrl category')
    .populate('venueId', 'name city address screenName')
    .populate('showId', 'startTime format language')
    .populate('organizerId', 'name')
    .lean();

  if (!session) {
    throw new AppError('Split-Pay invite link not found', 404);
  }

  const now = new Date();
  if (session.status === 'open' && new Date(session.expiresAt) <= now) {
    await SplitSession.updateOne({ _id: session._id, status: 'open' }, { $set: { status: 'expired' } });
    session.status = 'expired';
  }

  return session;
}

export async function paySplitParticipantShare({
  splitCode,
  seatId,
  payerName = '',
  useWallet = false,
  userId,
  io,
}) {
  const normalizedCode = String(splitCode || '').trim().toUpperCase();
  const normalizedSeat = String(seatId || '').trim().toUpperCase();
  const now = new Date();

  const existing = await SplitSession.findOne({ splitCode: normalizedCode }).lean();
  if (!existing) {
    throw new AppError('Split-Pay invite not found', 404);
  }
  if (existing.status === 'completed') {
    throw new AppError('All seats in this Split-Pay session are already paid!', 409);
  }
  if (existing.status === 'expired' || new Date(existing.expiresAt) <= now) {
    await SplitSession.updateOne({ _id: existing._id }, { $set: { status: 'expired' } });
    throw new AppError('This Split-Pay session has expired before completion.', 409);
  }

  const targetParticipant = existing.participants.find((p) => p.seatId === normalizedSeat);
  if (!targetParticipant) {
    throw new AppError(`Seat ${normalizedSeat} is not part of this Split-Pay group`, 404);
  }
  if (targetParticipant.paid) {
    throw new AppError(`Seat ${normalizedSeat} share has already been paid!`, 409);
  }

  const payerUser = await User.findById(userId).select('name walletBalance').lean();
  if (!payerUser) {
    throw new AppError('User account not found', 404);
  }

  let walletDebited = 0;
  if (useWallet && targetParticipant.amount > 0) {
    const updatedWallet = await User.findOneAndUpdate(
      { _id: userId, walletBalance: { $gte: targetParticipant.amount } },
      { $inc: { walletBalance: -targetParticipant.amount } },
      { new: true }
    );
    if (!updatedWallet) {
      throw new AppError('Insufficient BMS Wallet balance to pay this share', 409);
    }
    walletDebited = targetParticipant.amount;
    await WalletTransaction.create({
      userId,
      type: 'debit',
      source: 'booking_payment',
      amount: walletDebited,
      balanceAfter: updatedWallet.walletBalance,
      description: `Split-Pay share (${normalizedCode} · Seat ${normalizedSeat})`,
    });
  }

  const resolvedPayerName = String(payerName || payerUser.name || 'Friend').trim().slice(0, 60);
  const updatedSession = await SplitSession.findOneAndUpdate(
    {
      _id: existing._id,
      status: 'open',
      participants: {
        $elemMatch: { seatId: normalizedSeat, paid: false },
      },
    },
    {
      $set: {
        'participants.$.paid': true,
        'participants.$.paidBy': userId,
        'participants.$.paidByName': resolvedPayerName,
        'participants.$.paidAt': now,
      },
    },
    { new: true }
  );

  if (!updatedSession) {
    if (walletDebited > 0) {
      await User.updateOne({ _id: userId }, { $inc: { walletBalance: walletDebited } });
    }
    throw new AppError(`Seat ${normalizedSeat} share was just paid by someone else`, 409);
  }

  const allPaid = updatedSession.participants.every((p) => p.paid);
  let createdBooking = null;

  if (allPaid) {
    const lockedToComplete = await SplitSession.findOneAndUpdate(
      { _id: updatedSession._id, status: 'open' },
      { $set: { status: 'completed' } },
      { new: true }
    );

    if (lockedToComplete) {
      const seatIds = lockedToComplete.seats.map((s) => s.seatId);
      const organizerObjectId = new mongoose.Types.ObjectId(lockedToComplete.organizerId);
      const showIdStr = lockedToComplete.showId.toString();

      const bookedShow = await Show.findOneAndUpdate(
        {
          _id: showIdStr,
          seats: {
            $all: seatIds.map((id) => ({
              $elemMatch: {
                seatId: id,
                status: 'locked',
                lockedBy: organizerObjectId,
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

      if (!bookedShow) {
        await SplitSession.updateOne(
          { _id: lockedToComplete._id },
          { $set: { status: 'expired' } }
        );
        throw new AppError(
          'Seat hold expired before final Split-Pay share arrived. Please contact support.',
          409
        );
      }

      const bookingCode = `BMS-${new Date().getFullYear()}-${crypto
        .randomBytes(3)
        .toString('hex')
        .toUpperCase()}`;

      const [showPop, organizerDoc] = await Promise.all([
        Show.findById(showIdStr)
          .populate('eventId', 'title posterUrl category')
          .populate('venueId', 'name city address screenName')
          .lean(),
        User.findById(lockedToComplete.organizerId).select('name email').lean(),
      ]);

      const signedQrObject = signQrPayload({
        bookingCode,
        event: showPop.eventId.title,
        venue: `${showPop.venueId.name} (${showPop.venueId.screenName})`,
        showTime: showPop.startTime,
        seats: seatIds,
      });

      const qrCodeDataUrl = await QRCode.toDataURL(JSON.stringify(signedQrObject), {
        width: 240,
        margin: 2,
        color: { dark: '#1F2533', light: '#FFFFFF' },
      });

      const bookingDoc = await Booking.create({
        bookingCode,
        userId: lockedToComplete.organizerId,
        showId: showPop._id,
        eventId: showPop.eventId._id,
        venueId: showPop.venueId._id,
        seats: lockedToComplete.seats,
        subtotal: lockedToComplete.subtotal,
        convenienceFee: lockedToComplete.convenienceFee,
        totalAmount: lockedToComplete.totalAmount,
        paymentStatus: 'paid',
        paymentMethod: 'upi',
        paymentMethodLabel: `Group Split-Pay (${seatIds.length} shares)`,
        razorpayOrderId: `order_split_${normalizedCode}`,
        razorpayPaymentId: `pay_split_${crypto.randomBytes(4).toString('hex')}`,
        qrCodeDataUrl,
        qrSignature: signedQrObject.sig,
      });

      lockedToComplete.bookingCode = bookingCode;
      await lockedToComplete.save();

      if (getRedisStatus() === 'ready') {
        try {
          await redisClient.del(...seatIds.map((id) => `seatlock:${showIdStr}:${id}`));
        } catch {
          // ignore
        }
      }

      await Promise.all([
        invalidateShowRelatedCaches({ showId: showIdStr, eventId: showPop.eventId?._id?.toString() || showPop.eventId?.toString() }),
        invalidateUserBookingsCache(lockedToComplete.organizerId.toString()),
        invalidateUserAuthCache(lockedToComplete.organizerId.toString()),
      ]);
      emitSeatBooked(io, showIdStr, { seatIds });

      createInAppNotification({
        userId: lockedToComplete.organizerId,
        type: 'booking',
        title: 'Group Split-Pay Confirmed!',
        message: `All ${seatIds.length} shares paid! Ticket ${bookingCode} (${seatIds.join(', ')}) is ready.`,
        link: `/tickets/${bookingCode}`,
      });

      sendBookingConfirmationEmail({
        toEmail: organizerDoc?.email,
        userName: organizerDoc?.name,
        booking: {
          ...bookingDoc.toObject(),
          eventId: showPop.eventId,
          venueId: showPop.venueId,
          showId: { startTime: showPop.startTime },
        },
      }).catch(() => {});

      createdBooking = bookingDoc.toObject();
    }
  }

  const finalSession = await getSplitSessionByCode(normalizedCode);
  return {
    splitSession: finalSession,
    bookingCode: finalSession.bookingCode || createdBooking?.bookingCode || '',
    completed: finalSession.status === 'completed',
  };
}

export async function getFriendSeatPass({ bookingCode, seatId, token, requestingUser = null }) {
  const code = String(bookingCode || '').trim().toUpperCase();
  const normalizedSeat = String(seatId || '').trim().toUpperCase();

  const booking = await Booking.findOne({ bookingCode: code })
    .populate('eventId', 'title posterUrl category durationMinutes censorRating')
    .populate('venueId', 'name city address screenName')
    .populate('showId', 'startTime format language')
    .lean();

  if (!booking) {
    throw new AppError('Ticket pass not found', 404);
  }

  const seatObj = (booking.seats || []).find((s) => s.seatId === normalizedSeat);
  if (!seatObj) {
    throw new AppError(`Seat ${normalizedSeat} does not belong to booking ${code}`, 404);
  }

  const isOwnerOrAdmin =
    requestingUser &&
    (booking.userId.toString() === requestingUser.id || requestingUser.role === 'admin');
  const validToken = verifyFriendPassToken({
    bookingCode: code,
    seatId: normalizedSeat,
    token,
  });

  if (!isOwnerOrAdmin && !validToken) {
    throw new AppError('Invalid or missing Friend Pass share token', 403);
  }

  return {
    bookingCode: booking.bookingCode,
    seatId: seatObj.seatId,
    tier: seatObj.tier,
    paymentStatus: booking.paymentStatus,
    entryStatus: booking.entryStatus,
    checkedIn: (booking.checkedInSeats || []).includes(seatObj.seatId),
    qrCodeDataUrl: booking.qrCodeDataUrl,
    event: booking.eventId,
    venue: booking.venueId,
    show: booking.showId,
  };
}
