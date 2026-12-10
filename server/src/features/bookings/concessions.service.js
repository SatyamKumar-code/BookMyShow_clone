import crypto from 'node:crypto';
import { invalidateUserAuthCache } from '../../config/cache.js';
import { AppError } from '../../middlewares/errorHandler.js';
import { User } from '../auth/auth.model.js';
import { createInAppNotification } from '../notifications/notification.model.js';
import { checkStaffVenueAccess } from '../staff/staff.service.js';
import { Booking } from './booking.model.js';
import { ConcessionOrder } from './concessionOrder.model.js';
import { SnackItem } from './snackItem.model.js';
import { WalletTransaction } from './walletTransaction.model.js';

const VALID_STATUS_TRANSITIONS = {
  preparing: ['ready', 'delivered', 'cancelled'],
  ready: ['delivered', 'cancelled'],
  delivered: [],
  cancelled: [],
};

/**
 * Pure line-item normalizer & authoritative price accumulator for F&B orders.
 */
export function buildConcessionOrderItems({ requestedItems = [], catalogSnacks = [] }) {
  if (!Array.isArray(requestedItems) || requestedItems.length === 0) {
    throw new AppError('Select at least one snack or beverage item', 400);
  }

  const catalogMap = new Map(
    (catalogSnacks || []).map((s) => [s._id?.toString(), s])
  );
  const items = [];
  let totalAmount = 0;

  for (const reqItem of requestedItems) {
    const snackId = String(reqItem?.snackId || '').trim();
    const qty = Math.min(10, Math.max(0, Math.floor(Number(reqItem?.quantity) || 0)));
    if (!snackId || qty <= 0) continue;

    const snack = catalogMap.get(snackId);
    if (!snack) {
      throw new AppError('One or more selected snack items are unavailable', 400);
    }

    const price = Math.max(0, Number(snack.price) || 0);
    totalAmount += price * qty;
    items.push({
      snackId: snack._id,
      name: snack.name,
      price,
      quantity: qty,
    });
  }

  if (items.length === 0 || totalAmount <= 0) {
    throw new AppError('Select at least one valid snack item with quantity >= 1', 400);
  }

  return { items, totalAmount: Math.round(totalAmount) };
}

/**
 * Check whether an existing booking can receive a post-booking F&B concession order.
 */
export function isConcessionOrderAllowed({ booking, now = new Date() }) {
  if (!booking) return { allowed: false, reason: 'Booking not found' };
  if (booking.paymentStatus !== 'paid') {
    return { allowed: false, reason: 'Only active confirmed bookings can order concessions' };
  }
  if (booking.entryStatus === 'missed') {
    return { allowed: false, reason: 'Missed show bookings cannot place concession orders' };
  }
  const showStart = booking.showId?.startTime ? new Date(booking.showId.startTime) : null;
  const durationMinutes = Number(booking.eventId?.durationMinutes) || 120;
  if (showStart && now.getTime() > showStart.getTime() + durationMinutes * 60 * 1000) {
    return { allowed: false, reason: 'Showtime has already ended for concession ordering' };
  }
  return { allowed: true, reason: '' };
}

export async function createPostBookingConcessionOrder({
  bookingCode,
  userId,
  items: requestedItems = [],
  deliveryMode = 'counter_pickup',
  seatLabel = '',
  useWallet = false,
}) {
  const cleanCode = String(bookingCode || '').trim().toUpperCase();
  const booking = await Booking.findOne({ bookingCode: cleanCode })
    .populate('showId', 'startTime')
    .populate('eventId', 'title durationMinutes')
    .populate('venueId', 'name')
    .lean();

  if (!booking) {
    throw new AppError('Booking not found', 404);
  }
  if (booking.userId?.toString() !== userId) {
    throw new AppError('Unauthorized access to this booking', 403);
  }

  const eligibility = isConcessionOrderAllowed({ booking });
  if (!eligibility.allowed) {
    throw new AppError(eligibility.reason, 400);
  }

  const requestedIds = requestedItems
    .filter((i) => i?.snackId && Number(i.quantity) > 0)
    .map((i) => i.snackId);

  const catalogSnacks = await SnackItem.find({
    _id: { $in: requestedIds },
    isAvailable: true,
  }).lean();

  const { items, totalAmount } = buildConcessionOrderItems({
    requestedItems,
    catalogSnacks,
  });

  const normalizedMode = deliveryMode === 'in_seat' ? 'in_seat' : 'counter_pickup';
  const defaultSeat = (booking.seats || []).map((s) => s.seatId).join(', ');
  const resolvedSeatLabel =
    normalizedMode === 'in_seat'
      ? String(seatLabel || defaultSeat || 'Seat').trim().slice(0, 60)
      : '';

  let walletAmountUsed = 0;
  if (useWallet) {
    const user = await User.findById(userId).select('walletBalance').lean();
    const availableWallet = Math.max(0, Number(user?.walletBalance) || 0);
    if (availableWallet > 0) {
      walletAmountUsed = Math.min(availableWallet, totalAmount);
      const debitedUser = await User.findOneAndUpdate(
        { _id: userId, walletBalance: { $gte: walletAmountUsed } },
        { $inc: { walletBalance: -walletAmountUsed } },
        { new: true }
      );
      if (!debitedUser) {
        throw new AppError('Insufficient BMS Wallet balance for concession order', 409);
      }
      await WalletTransaction.create({
        userId,
        type: 'debit',
        source: 'booking_payment',
        amount: walletAmountUsed,
        balanceAfter: debitedUser.walletBalance,
        bookingCode: booking.bookingCode,
        description: `F&B Concession order for ${booking.bookingCode}`,
      });
      await invalidateUserAuthCache(userId);
    }
  }

  const orderCode = `FNB-${new Date().getFullYear()}-${crypto
    .randomBytes(3)
    .toString('hex')
    .toUpperCase()}`;
  const pickupPin = String(crypto.randomInt(1000, 10000));

  const order = await ConcessionOrder.create({
    orderCode,
    bookingId: booking._id,
    bookingCode: booking.bookingCode,
    showId: booking.showId._id,
    venueId: booking.venueId._id,
    userId,
    items,
    totalAmount,
    deliveryMode: normalizedMode,
    seatLabel: resolvedSeatLabel,
    pickupPin,
    paymentMethod: walletAmountUsed >= totalAmount ? 'wallet' : 'upi',
    walletAmountUsed,
    status: 'preparing',
  });

  createInAppNotification({
    userId,
    type: 'booking',
    title: `Snacks Ordered (${order.orderCode})`,
    message: `Preparing at ${booking.venueId?.name || 'Concessions'}. Pickup PIN: ${pickupPin}.`,
    link: `/tickets/${booking.bookingCode}`,
  });

  return {
    order: order.toObject(),
    onlinePaid: Math.max(0, totalAmount - walletAmountUsed),
  };
}

export async function listBookingConcessionOrders({ bookingCode, userId, isAdmin = false }) {
  const cleanCode = String(bookingCode || '').trim().toUpperCase();
  const booking = await Booking.findOne({ bookingCode: cleanCode }).select('userId').lean();
  if (!booking) {
    throw new AppError('Booking not found', 404);
  }
  if (!isAdmin && booking.userId?.toString() !== userId) {
    throw new AppError('Unauthorized access to concession orders', 403);
  }

  return ConcessionOrder.find({ bookingCode: cleanCode }).sort({ createdAt: -1 }).lean();
}

export async function listVenueConcessionOrders({ user, status = 'all' }) {
  const filter = {};
  if (user?.role === 'staff') {
    if (!user.assignedVenueId) {
      throw new AppError('Your Staff account does not have an assigned Venue yet.', 403);
    }
    filter.venueId = user.assignedVenueId;
  }

  if (status && status !== 'all') {
    filter.status = status;
  }

  return ConcessionOrder.find(filter)
    .populate('userId', 'name')
    .populate('venueId', 'name city screenName')
    .populate({
      path: 'showId',
      select: 'startTime eventId',
      populate: { path: 'eventId', select: 'title' },
    })
    .sort({ createdAt: -1 })
    .limit(60)
    .lean();
}

export async function updateConcessionOrderStatus({ orderId, nextStatus, staffUser }) {
  const order = await ConcessionOrder.findById(orderId).populate('venueId', 'name city');
  if (!order) {
    throw new AppError('Concession order not found', 404);
  }

  const access = checkStaffVenueAccess(staffUser, order.venueId);
  if (!access.allowed) {
    throw new AppError(access.message, 403);
  }

  const allowedNext = VALID_STATUS_TRANSITIONS[order.status] || [];
  if (!allowedNext.includes(nextStatus)) {
    throw new AppError(
      `Cannot move concession order from "${order.status}" to "${nextStatus}"`,
      400
    );
  }

  order.status = nextStatus;
  order.updatedByStaffId = staffUser.id;
  if (nextStatus === 'ready') {
    order.readyAt = new Date();
    createInAppNotification({
      userId: order.userId,
      type: 'booking',
      title: `Snacks Ready (${order.orderCode})!`,
      message:
        order.deliveryMode === 'in_seat'
          ? `Your order is on the way to ${order.seatLabel || 'your seat'} (PIN: ${order.pickupPin}).`
          : `Collect from ${order.venueId?.name || 'Concession Counter'} using PIN ${order.pickupPin}.`,
      link: `/tickets/${order.bookingCode}`,
    });
  } else if (nextStatus === 'delivered') {
    order.deliveredAt = new Date();
  }

  await order.save();
  return order.toObject();
}
