import crypto from 'node:crypto';
import mongoose from 'mongoose';
import QRCode from 'qrcode';
import Razorpay from 'razorpay';
import { env } from '../../config/env.js';
import { getRedisStatus, redisClient } from '../../config/redis.js';
import { AppError } from '../../middlewares/errorHandler.js';
import { Show } from '../events/show.model.js';
import { computeDynamicSeatPrice, resolveShowPricingContext } from '../events/pricingEngine.js';
import { Booking } from './booking.model.js';
import { PromoCode } from './promoCode.model.js';
import { SnackItem } from './snackItem.model.js';
import { WalletTransaction } from './walletTransaction.model.js';
import { computeLoyaltyTier, generateReferralCode, User } from '../auth/auth.model.js';
import { createInAppNotification } from '../notifications/notification.model.js';
import { emitSeatBooked, emitSeatLocked, emitSeatUnlocked } from './bookings.socket.js';
import { signQrPayload } from './qrSecurity.js';
import {
  sendBookingConfirmationEmail,
  sendCancellationRefundEmail,
} from '../../services/email.service.js';
import { notifyWaitlistForShow } from '../events/events.service.js';
import {
  resolveEffectiveEntryStatus,
  syncMissedBookingsForExpiredHalftime,
} from './entryWindow.js';

const LOCK_TTL_SECONDS = 300;
const LOCK_TTL_MS = LOCK_TTL_SECONDS * 1000;
const MAX_SEATS_PER_BOOKING = 6;
const CONVENIENCE_FEE_RATE = 0.08;
const CANCELLATION_FEE_RATE = 0.2;
export const REFERRAL_BONUS_INR = 100;

export function calculateEarnedLoyaltyPoints(totalAmount) {
  const numeric = Math.max(0, Number(totalAmount) || 0);
  if (numeric === 0) return 0;
  return Math.max(5, Math.floor(numeric / 20));
}

export function calculateCancellationBreakdown(booking, refundDestination = 'original') {
  const subtotal = Number(booking.subtotal) || 0;
  const discountAmount = Number(booking.discountAmount) || 0;
  const snacksTotal = Number(booking.snacksTotal) || 0;
  const convenienceFee = Number(booking.convenienceFee) || 0;
  const effectiveTicketValue = Math.max(0, subtotal - discountAmount);
  const totalAmount =
    Number(booking.totalAmount) || effectiveTicketValue + snacksTotal + convenienceFee;

  const isWalletInstant = refundDestination === 'wallet';
  const cancellationFee = isWalletInstant
    ? 0
    : Math.round(effectiveTicketValue * CANCELLATION_FEE_RATE);
  const refundAmount = Math.max(0, effectiveTicketValue - cancellationFee + snacksTotal);

  return {
    totalPaid: totalAmount,
    cancellationFee,
    nonRefundableFee: convenienceFee,
    snacksRefunded: snacksTotal,
    refundAmount,
    retainedAmount: totalAmount - refundAmount,
    refundDestination: isWalletInstant ? 'wallet' : 'original',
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
    refundPreview: canCancel ? calculateCancellationBreakdown(booking, 'original') : null,
    walletRefundPreview: canCancel ? calculateCancellationBreakdown(booking, 'wallet') : null,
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

export function computePromoDiscount(promo, subtotal) {
  if (!promo) return 0;
  const base = Number(subtotal) || 0;
  let discount = 0;

  if (promo.discountType === 'flat') {
    discount = Number(promo.discountValue) || 0;
  } else {
    discount = Math.round((base * (Number(promo.discountValue) || 0)) / 100);
    if (promo.maxDiscount > 0) {
      discount = Math.min(discount, Number(promo.maxDiscount));
    }
  }

  return Math.min(base, Math.max(0, discount));
}

export function calculateOrderTotals({ seats = [], snacks = [], promo = null }) {
  const subtotal = seats.reduce((sum, s) => sum + Number(s.price), 0);
  const snacksTotal = snacks.reduce(
    (sum, item) => sum + Number(item.price) * Number(item.quantity),
    0
  );
  const convenienceFee = Math.round(subtotal * CONVENIENCE_FEE_RATE);
  const discountAmount = computePromoDiscount(promo, subtotal);
  const totalAmount = Math.max(0, subtotal - discountAmount + snacksTotal + convenienceFee);

  return {
    subtotal,
    snacksTotal,
    convenienceFee,
    discountAmount,
    totalAmount,
  };
}

function calculateTotals(seats) {
  return calculateOrderTotals({ seats });
}

export async function listAvailableSnacks() {
  return SnackItem.find({ isAvailable: true }).sort({ category: 1, price: 1 }).lean();
}

export async function validatePromoCodeForOrder({ code, subtotal }) {
  const normalizedCode = String(code || '').trim().toUpperCase();
  if (!normalizedCode) {
    throw new AppError('Enter a promo code', 400);
  }

  const promo = await PromoCode.findOne({ code: normalizedCode, isActive: true }).lean();
  if (!promo) {
    throw new AppError(`Invalid or inactive promo code "${normalizedCode}"`, 404);
  }

  const now = new Date();
  if (promo.expiresAt && new Date(promo.expiresAt) < now) {
    throw new AppError(`Promo code "${normalizedCode}" has expired`, 400);
  }
  if (promo.maxUses !== null && promo.maxUses !== undefined && promo.usedCount >= promo.maxUses) {
    throw new AppError(`Promo code "${normalizedCode}" redemption limit reached`, 400);
  }
  if ((Number(subtotal) || 0) < (Number(promo.minOrderAmount) || 0)) {
    throw new AppError(
      `Minimum ticket subtotal of ₹${promo.minOrderAmount} required for "${normalizedCode}"`,
      400
    );
  }

  const discountAmount = computePromoDiscount(promo, subtotal);
  return {
    promo: {
      code: promo.code,
      description: promo.description,
      discountType: promo.discountType,
      discountValue: promo.discountValue,
      maxDiscount: promo.maxDiscount,
    },
    discountAmount,
  };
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
  const prevShow = await Show.findById(showId, { seats: 1, isCancelled: 1 }).lean();
  if (!prevShow) {
    throw new AppError('Showtime not found', 404);
  }
  if (prevShow.isCancelled) {
    throw new AppError('This showtime has been cancelled by the venue.', 400);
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

  const pricingMeta = resolveShowPricingContext(updatedShow, now);
  const lockedSeats = updatedShow.seats
    .filter((s) => uniqueSeatIds.includes(s.seatId))
    .map((s) => {
      const computed = computeDynamicSeatPrice({
        basePrice: s.price,
        context: pricingMeta,
      });
      return {
        seatId: s.seatId,
        tier: s.tier,
        basePrice: computed.basePrice,
        price: computed.effectivePrice,
      };
    });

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
    pricingMeta,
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
export async function createCheckoutOrder({
  showId,
  seatIds,
  promoCode = '',
  snacks = [],
  useWallet = false,
  userId,
}) {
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

  const pricingMeta = resolveShowPricingContext(show, now);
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
    const computed = computeDynamicSeatPrice({
      basePrice: seat.price,
      context: pricingMeta,
    });
    heldSeats.push({
      seatId: seat.seatId,
      tier: seat.tier,
      price: computed.effectivePrice,
    });
  }

  // Resolve authoritative F&B snack prices from database
  const resolvedSnacks = [];
  if (Array.isArray(snacks) && snacks.length > 0) {
    const requestedIds = snacks
      .filter((item) => item?.snackId && Number(item.quantity) > 0)
      .map((item) => item.snackId);

    if (requestedIds.length > 0) {
      const dbSnacks = await SnackItem.find({
        _id: { $in: requestedIds },
        isAvailable: true,
      }).lean();
      const snackMap = new Map(dbSnacks.map((s) => [s._id.toString(), s]));

      for (const reqItem of snacks) {
        const qty = Math.min(10, Math.max(0, Math.floor(Number(reqItem.quantity) || 0)));
        if (qty <= 0) continue;
        const dbSnack = snackMap.get(String(reqItem.snackId));
        if (dbSnack) {
          resolvedSnacks.push({
            snackId: dbSnack._id,
            name: dbSnack.name,
            price: dbSnack.price,
            quantity: qty,
          });
        }
      }
    }
  }

  const seatSubtotal = heldSeats.reduce((sum, s) => sum + Number(s.price), 0);
  let validatedPromo = null;
  let normalizedPromoCode = '';

  if (promoCode && String(promoCode).trim()) {
    const promoResult = await validatePromoCodeForOrder({
      code: promoCode,
      subtotal: seatSubtotal,
    });
    validatedPromo = promoResult.promo;
    normalizedPromoCode = promoResult.promo.code;
  }

  const { subtotal, snacksTotal, convenienceFee, discountAmount, totalAmount } =
    calculateOrderTotals({
      seats: heldSeats,
      snacks: resolvedSnacks,
      promo: validatedPromo,
    });

  let walletAmountUsed = 0;
  if (useWallet) {
    const userDoc = await User.findById(userId).select('walletBalance').lean();
    const availableWallet = Math.max(0, Number(userDoc?.walletBalance) || 0);
    walletAmountUsed = Math.min(availableWallet, totalAmount);
  }
  const onlinePayableAmount = Math.max(0, totalAmount - walletAmountUsed);

  const bookingCode = `BMS-${new Date().getFullYear()}-${crypto
    .randomBytes(3)
    .toString('hex')
    .toUpperCase()}`;

  const razorpay = getRazorpayClient();
  let razorpayOrderId = `order_sim_${crypto.randomBytes(6).toString('hex')}`;
  let isSimulated = true;

  if (onlinePayableAmount === 0) {
    razorpayOrderId = `order_wallet_${crypto.randomBytes(6).toString('hex')}`;
    isSimulated = true;
  } else if (razorpay) {
    const order = await razorpay.orders.create({
      amount: onlinePayableAmount * 100,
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
    promoCode: normalizedPromoCode,
    discountAmount,
    snacks: resolvedSnacks,
    snacksTotal,
    convenienceFee,
    totalAmount,
    walletAmountUsed,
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
      promoCode: normalizedPromoCode,
      discountAmount,
      snacks: resolvedSnacks,
      snacksTotal,
      convenienceFee,
      totalAmount,
      walletAmountUsed,
      onlinePayableAmount,
      razorpayOrderId,
      isSimulated,
      razorpayKeyId: onlinePayableAmount > 0 ? env.razorpayKeyId || null : null,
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
    .populate('userId', 'name email')
    .populate('eventId', 'title posterUrl category')
    .populate('venueId', 'name city address screenName')
    .populate('showId', 'startTime format language');

  if (!booking) {
    throw new AppError('Booking order not found', 404);
  }
  const ownerId = booking.userId?._id?.toString() || booking.userId?.toString();
  if (ownerId !== userId) {
    throw new AppError('Unauthorized access to this booking', 403);
  }
  if (booking.paymentStatus === 'paid') {
    return { booking };
  }

  const walletUsed = Number(booking.walletAmountUsed) || 0;
  const onlinePayable = Math.max(0, (Number(booking.totalAmount) || 0) - walletUsed);

  const isRazorpayConfigured = Boolean(env.razorpayKeyId && env.razorpayKeySecret);
  if (isRazorpayConfigured && onlinePayable > 0) {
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

  let debitedWalletBalance = null;
  if (walletUsed > 0) {
    const updatedUser = await User.findOneAndUpdate(
      { _id: userId, walletBalance: { $gte: walletUsed } },
      { $inc: { walletBalance: -walletUsed } },
      { new: true }
    );
    if (!updatedUser) {
      throw new AppError(
        'Insufficient BMS Wallet balance for this order. Please retry checkout.',
        409
      );
    }
    debitedWalletBalance = updatedUser.walletBalance;
  }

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
    if (walletUsed > 0) {
      await User.updateOne({ _id: userId }, { $inc: { walletBalance: walletUsed } });
    }
    booking.paymentStatus = 'failed';
    await booking.save();
    throw new AppError(
      'Your seat hold expired before payment completed. Please select seats again.',
      409
    );
  }

  if (walletUsed > 0) {
    await WalletTransaction.create({
      userId,
      type: 'debit',
      source: 'booking_payment',
      amount: walletUsed,
      balanceAfter: debitedWalletBalance,
      bookingCode: booking.bookingCode,
      description: `Ticket booking ${booking.eventId.title} (${seatIds.join(', ')})`,
    });
  }

  const signedQrObject = signQrPayload({
    bookingCode: booking.bookingCode,
    event: booking.eventId.title,
    venue: `${booking.venueId.name} (${booking.venueId.screenName})`,
    showTime: booking.showId.startTime,
    seats: seatIds,
  });

  const qrCodeDataUrl = await QRCode.toDataURL(JSON.stringify(signedQrObject), {
    width: 240,
    margin: 2,
    color: {
      dark: '#1F2533',
      light: '#FFFFFF',
    },
  });

  let resolvedMethod = onlinePayable === 0 ? 'wallet' : paymentMethod || 'upi';
  let resolvedMethodLabel =
    onlinePayable === 0
      ? 'BMS Wallet (Instant)'
      : walletUsed > 0
        ? `BMS Wallet (₹${walletUsed}) + ${paymentMethodLabel || 'UPI'}`
        : paymentMethodLabel || 'UPI (Google Pay / PhonePe)';

  if (isRazorpayConfigured && razorpayPaymentId && onlinePayable > 0) {
    try {
      const razorpay = getRazorpayClient();
      const paymentInfo = await razorpay.payments.fetch(razorpayPaymentId);
      if (paymentInfo?.method) {
        const validMethods = ['upi', 'card', 'netbanking', 'wallet'];
        resolvedMethod = validMethods.includes(paymentInfo.method)
          ? paymentInfo.method
          : 'razorpay';
        resolvedMethodLabel =
          walletUsed > 0
            ? `BMS Wallet (₹${walletUsed}) + ${paymentInfo.method.toUpperCase()} (Razorpay)`
            : `${paymentInfo.method.toUpperCase()} (Razorpay Original Source)`;
      }
    } catch {
      resolvedMethod = 'razorpay';
      resolvedMethodLabel =
        walletUsed > 0
          ? `BMS Wallet (₹${walletUsed}) + Razorpay`
          : 'Razorpay Original Payment Source';
    }
  }

  booking.paymentStatus = 'paid';
  booking.paymentMethod = resolvedMethod;
  booking.paymentMethodLabel = resolvedMethodLabel;
  booking.razorpayPaymentId =
    onlinePayable === 0
      ? `pay_wallet_${crypto.randomBytes(6).toString('hex')}`
      : razorpayPaymentId || `pay_sim_${crypto.randomBytes(6).toString('hex')}`;
  booking.qrCodeDataUrl = qrCodeDataUrl;
  booking.qrSignature = signedQrObject.sig;
  await booking.save();

  // Award Loyalty Points & trigger 1st-booking ₹100 Referral Bonus (atomically guarded)
  const earnedPoints = calculateEarnedLoyaltyPoints(booking.totalAmount);
  if (earnedPoints > 0) {
    const updatedLoyaltyUser = await User.findByIdAndUpdate(
      userId,
      { $inc: { loyaltyPoints: earnedPoints } },
      { new: true }
    );
    if (updatedLoyaltyUser) {
      const nextTier = computeLoyaltyTier(updatedLoyaltyUser.loyaltyPoints);
      if (updatedLoyaltyUser.loyaltyTier !== nextTier) {
        updatedLoyaltyUser.loyaltyTier = nextTier;
        await updatedLoyaltyUser.save();
      }
    }
  }

  const invitedUserReward = await User.findOneAndUpdate(
    { _id: userId, referredBy: { $ne: null }, referralRewarded: false },
    { $set: { referralRewarded: true }, $inc: { walletBalance: REFERRAL_BONUS_INR } },
    { new: true }
  );

  if (invitedUserReward?.referredBy) {
    await WalletTransaction.create({
      userId,
      type: 'credit',
      source: 'referral_bonus',
      amount: REFERRAL_BONUS_INR,
      balanceAfter: invitedUserReward.walletBalance,
      bookingCode: booking.bookingCode,
      description: `Welcome referral bonus on first booking (${booking.bookingCode})`,
    });

    const referrerUser = await User.findByIdAndUpdate(
      invitedUserReward.referredBy,
      { $inc: { walletBalance: REFERRAL_BONUS_INR } },
      { new: true }
    );
    if (referrerUser) {
      await WalletTransaction.create({
        userId: referrerUser._id,
        type: 'credit',
        source: 'referral_bonus',
        amount: REFERRAL_BONUS_INR,
        balanceAfter: referrerUser.walletBalance,
        bookingCode: booking.bookingCode,
        description: `Referral reward: ${booking.userId?.name || 'Friend'} completed first booking`,
      });

      createInAppNotification({
        userId: referrerUser._id,
        type: 'referral',
        title: '₹100 Referral Bonus Credited!',
        message: `${booking.userId?.name || 'Your friend'} completed their first booking. ₹100 added to your BMS Wallet!`,
        link: '/bookings',
      });
    }

    createInAppNotification({
      userId,
      type: 'referral',
      title: '₹100 Welcome Referral Credited!',
      message: '₹100 welcome referral credit added to your BMS Wallet!',
      link: '/bookings',
    });
  }

  if (booking.promoCode) {
    await PromoCode.updateOne(
      { code: booking.promoCode },
      { $inc: { usedCount: 1 } }
    );
  }

  await clearRedisSeatLockShadow(showId, seatIds);
  emitSeatBooked(io, showId, { seatIds });

  createInAppNotification({
    userId,
    type: 'booking',
    title: 'Ticket Confirmed!',
    message: `${booking.eventId?.title || 'Event'} (${seatIds.join(', ')}) at ${booking.venueId?.name || 'Venue'}.`,
    link: `/tickets/${booking.bookingCode}`,
  });

  sendBookingConfirmationEmail({
    toEmail: booking.userId?.email,
    userName: booking.userId?.name,
    booking: booking.toObject(),
  }).catch(() => {});

  return { booking: enrichBookingLifecycle(booking.toObject()) };
}

/**
 * Cancel a paid booking before showtime, deduct cancellation fee,
 * refund net amount to the original payment method, and release seats in real time.
 */
export async function cancelBooking({
  bookingCode,
  reason = '',
  refundDestination = 'original',
  userId,
  io,
}) {
  const booking = await Booking.findOne({ bookingCode })
    .populate('userId', 'name email')
    .populate('eventId', 'title posterUrl category')
    .populate('venueId', 'name city address screenName')
    .populate('showId', 'startTime format language');

  if (!booking) {
    throw new AppError('Booking not found', 404);
  }
  const ownerId = booking.userId?._id?.toString() || booking.userId?.toString();
  if (ownerId !== userId) {
    throw new AppError('Forbidden: you can only cancel your own booking', 403);
  }
  if (booking.paymentStatus === 'refunded') {
    throw new AppError('This booking has already been cancelled and refunded', 400);
  }
  if (booking.paymentStatus !== 'paid') {
    throw new AppError('Only confirmed paid bookings can be cancelled', 400);
  }
  if (booking.entryStatus === 'checked_in' || booking.entryStatus === 'partially_checked_in') {
    throw new AppError('Ticket has already been scanned for venue entry and cannot be cancelled.', 400);
  }

  const now = new Date();
  if (!booking.showId?.startTime || new Date(booking.showId.startTime) <= now) {
    throw new AppError(
      'Show has already started or completed. Tickets cannot be cancelled after showtime.',
      400
    );
  }

  const targetDestination = refundDestination === 'wallet' ? 'wallet' : 'original';
  const breakdown = calculateCancellationBreakdown(booking, targetDestination);
  let razorpayRefundId = `rfnd_sim_${crypto.randomBytes(6).toString('hex')}`;
  let refundedToLabel = booking.paymentMethodLabel || 'Original Payment Method';
  let updatedWalletBalance = null;

  if (targetDestination === 'wallet') {
    if (breakdown.refundAmount > 0) {
      const creditedUser = await User.findByIdAndUpdate(
        ownerId,
        { $inc: { walletBalance: breakdown.refundAmount } },
        { new: true }
      );
      updatedWalletBalance = creditedUser?.walletBalance ?? 0;

      await WalletTransaction.create({
        userId: ownerId,
        type: 'credit',
        source: 'refund_credit',
        amount: breakdown.refundAmount,
        balanceAfter: updatedWalletBalance,
        bookingCode: booking.bookingCode,
        description: `0%-fee instant refund for ${booking.eventId?.title || 'Booking'} (${booking.bookingCode})`,
      });
    }
    razorpayRefundId = `rfnd_wallet_${crypto.randomBytes(6).toString('hex')}`;
    refundedToLabel = 'BMS Wallet (Instant · 0% Fee)';
  } else {
    const razorpay = getRazorpayClient();
    const walletPortion = Number(booking.walletAmountUsed) || 0;
    const onlinePortion = Math.max(0, (Number(booking.totalAmount) || 0) - walletPortion);
    const externalRefundAmount = Math.min(breakdown.refundAmount, onlinePortion);
    const walletReturnAmount = Math.max(0, breakdown.refundAmount - externalRefundAmount);

    const isLivePayment =
      Boolean(razorpay) &&
      booking.razorpayPaymentId &&
      !booking.razorpayPaymentId.startsWith('pay_sim_') &&
      !booking.razorpayPaymentId.startsWith('pay_wallet_');

    if (isLivePayment && externalRefundAmount > 0) {
      try {
        const refundRes = await razorpay.payments.refund(booking.razorpayPaymentId, {
          amount: externalRefundAmount * 100,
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

    if (walletReturnAmount > 0) {
      const creditedUser = await User.findByIdAndUpdate(
        ownerId,
        { $inc: { walletBalance: walletReturnAmount } },
        { new: true }
      );
      updatedWalletBalance = creditedUser?.walletBalance ?? 0;

      await WalletTransaction.create({
        userId: ownerId,
        type: 'credit',
        source: 'refund_credit',
        amount: walletReturnAmount,
        balanceAfter: updatedWalletBalance,
        bookingCode: booking.bookingCode,
        description: `Wallet portion refund for ${booking.bookingCode}`,
      });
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
  booking.refundDestination = targetDestination;
  booking.razorpayRefundId = razorpayRefundId;
  booking.cancelledAt = now;
  booking.cancellationReason = String(reason || '').trim().slice(0, 200);
  await booking.save();

  emitSeatUnlocked(io, showId, { seatIds });
  notifyWaitlistForShow(showId).catch(() => {});

  const refundSummary = {
    ...breakdown,
    razorpayRefundId,
    refundedTo: refundedToLabel,
  };

  sendCancellationRefundEmail({
    toEmail: booking.userId?.email,
    userName: booking.userId?.name,
    booking: booking.toObject(),
    refundSummary,
  }).catch(() => {});

  createInAppNotification({
    userId: ownerId,
    type: 'refund',
    title: 'Ticket Cancelled & Refunded',
    message: `₹${breakdown.refundAmount} credited to ${refundedToLabel} for ${booking.bookingCode}.`,
    link: `/tickets/${booking.bookingCode}`,
  });

  return {
    booking: enrichBookingLifecycle(booking.toObject()),
    refundSummary,
    walletBalance: updatedWalletBalance,
  };
}

export async function getMyWallet(userId) {
  let user = await User.findById(userId).select(
    'name role walletBalance loyaltyPoints loyaltyTier referralCode'
  );
  if (user && !user.referralCode && user.role === 'user') {
    user.referralCode = generateReferralCode(user.name);
    await user.save();
  }

  const [transactions, referralCount] = await Promise.all([
    WalletTransaction.find({ userId }).sort({ createdAt: -1 }).limit(25).lean(),
    User.countDocuments({ referredBy: userId, referralRewarded: true }),
  ]);

  const loyaltyPoints = Number(user?.loyaltyPoints) || 0;

  return {
    walletBalance: Number(user?.walletBalance) || 0,
    loyaltyPoints,
    loyaltyTier: user?.loyaltyTier || computeLoyaltyTier(loyaltyPoints),
    referralCode: user?.referralCode || '',
    referralCount,
    transactions,
  };
}

export function validateWalletTopUpAmount(rawAmount) {
  const num = Math.round(Number(rawAmount) || 0);
  if (num < 100 || num > 10000) {
    throw new AppError('Wallet top-up amount must be between ₹100 and ₹10,000', 400);
  }
  return num;
}

export async function topUpUserWallet({
  userId,
  amount,
  paymentMethodLabel = 'UPI / Instant Top-Up',
}) {
  const validAmount = validateWalletTopUpAmount(amount);

  const updatedUser = await User.findByIdAndUpdate(
    userId,
    { $inc: { walletBalance: validAmount } },
    { new: true }
  );
  if (!updatedUser) {
    throw new AppError('User account not found', 404);
  }

  const transaction = await WalletTransaction.create({
    userId,
    type: 'credit',
    source: 'topup',
    amount: validAmount,
    balanceAfter: updatedUser.walletBalance,
    description: `Wallet top-up of ₹${validAmount} via ${paymentMethodLabel}`,
  });

  return {
    walletBalance: updatedUser.walletBalance,
    transaction: transaction.toObject(),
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
