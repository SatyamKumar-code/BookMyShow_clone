import crypto from 'node:crypto';
import mongoose from 'mongoose';
import Razorpay from 'razorpay';
import {
  SNACKS_CATALOG_CACHE_KEY,
  deleteCacheByPattern,
  invalidateShowRelatedCaches,
  invalidateUserAuthCache,
  invalidateUserBookingsCache,
  setCacheValue,
} from '../../config/cache.js';
import { getMongoStatus } from '../../config/db.js';
import { env } from '../../config/env.js';
import { getMetricsSnapshot } from '../../config/metrics.js';
import { getRedisStatus, redisClient } from '../../config/redis.js';
import { AppError } from '../../middlewares/errorHandler.js';
import {
  sendCancellationRefundEmail,
  sendReleaseAlertEmail,
} from '../../services/email.service.js';
import { emitSeatBlocked, emitSeatUnlocked } from '../bookings/bookings.socket.js';
import { createInAppNotification } from '../notifications/notification.model.js';
import { Booking } from '../bookings/booking.model.js';
import { PromoCode } from '../bookings/promoCode.model.js';
import { SnackItem } from '../bookings/snackItem.model.js';
import { WalletTransaction } from '../bookings/walletTransaction.model.js';
import {
  resolveEffectiveEntryStatus,
  syncMissedBookingsForExpiredHalftime,
} from '../bookings/entryWindow.js';
import { User } from '../auth/auth.model.js';
import { Event } from '../events/event.model.js';
import { generateSeatsFromLayout, generateZonesFromLayout, Show } from '../events/show.model.js';
import { normalizeGaZonesConfig } from '../bookings/gaZones.js';
import { Venue } from '../events/venue.model.js';
import { AuditLog } from './auditLog.model.js';

function createUniqueSlug(title) {
  const base = String(title || 'event')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  const suffix = crypto.randomBytes(2).toString('hex');
  return `${base || 'event'}-${suffix}`;
}

/**
 * Scan and remove all cached event responses in Redis (events:*).
 */
export async function invalidateEventsCache() {
  if (getRedisStatus() !== 'ready') {
    return 0;
  }

  const [eventsCleared, showsCleared, seatsCleared, resaleCleared] = await Promise.all([
    deleteCacheByPattern('events:*'),
    deleteCacheByPattern('shows:event:*'),
    deleteCacheByPattern('show:seats:*'),
    deleteCacheByPattern('bookings:resale:*'),
  ]);

  const deletedCount = eventsCleared + showsCleared + seatsCleared + resaleCleared;
  if (deletedCount > 0) {
    console.log(`[Redis] Invalidated ${deletedCount} event/show cache key(s)`);
  }
  return deletedCount;
}

async function dispatchEventReleaseAlerts(eventDoc) {
  if (!eventDoc?._id) return 0;
  const freshEvent = await Event.findById(eventDoc._id)
    .select('title formats languages releaseSubscribers releaseSubscribersCount')
    .lean();
  const subscriberIds = freshEvent?.releaseSubscribers || [];
  if (subscriberIds.length === 0) return 0;

  const users = await User.find({ _id: { $in: subscriberIds }, isActive: { $ne: false } })
    .select('_id name email')
    .lean();

  for (const user of users) {
    sendReleaseAlertEmail({
      toEmail: user.email,
      userName: user.name,
      event: freshEvent,
    }).catch(() => {});

    createInAppNotification({
      userId: user._id,
      type: 'booking',
      title: `Bookings Open: ${freshEvent.title}!`,
      message: `Tickets for ${freshEvent.title} are now open for booking. Grab the best seats early!`,
      link: `/events/${freshEvent._id}`,
    });
  }

  await Event.updateOne(
    { _id: freshEvent._id },
    { $set: { releaseSubscribers: [], releaseSubscribersCount: 0 } }
  );

  return users.length;
}

export async function listAdminEvents() {
  return Event.find({}).sort({ createdAt: -1 }).lean();
}

export async function createEvent(payload) {
  const {
    title,
    description,
    category,
    genres,
    languages,
    formats,
    durationMinutes,
    censorRating,
    castCrew,
    releaseDate,
    releaseStatus,
    rating,
    votesCount,
    posterUrl,
    bannerUrl,
    trailerUrl,
    cities,
    isFeatured,
  } = payload;

  if (!title || !description || !posterUrl) {
    throw new AppError('Title, description, and posterUrl are required', 400);
  }

  const event = await Event.create({
    title,
    slug: createUniqueSlug(title),
    description,
    category: category || 'Movie',
    genres: Array.isArray(genres) ? genres : [],
    languages: Array.isArray(languages) && languages.length ? languages : ['English'],
    formats: Array.isArray(formats) && formats.length ? formats : ['2D'],
    durationMinutes: Number(durationMinutes) || 120,
    censorRating: censorRating || 'UA',
    castCrew: Array.isArray(castCrew)
      ? castCrew
          .filter((item) => item?.name && String(item.name).trim())
          .map((item) => ({
            name: String(item.name).trim(),
            role: String(item.role || 'Cast').trim(),
          }))
      : [],
    releaseDate: releaseDate ? new Date(releaseDate) : new Date(),
    releaseStatus: releaseStatus === 'coming_soon' ? 'coming_soon' : 'now_showing',
    rating: rating !== undefined ? Number(rating) : 8.5,
    votesCount: votesCount !== undefined ? Number(votesCount) : 1000,
    posterUrl,
    bannerUrl: bannerUrl || posterUrl,
    trailerUrl: trailerUrl?.trim() || '',
    cities: Array.isArray(cities) ? cities : [],
    isFeatured: Boolean(isFeatured),
    isActive: true,
  });

  await invalidateEventsCache();
  return event.toObject();
}

export async function updateEvent(eventId, payload) {
  const allowedFields = [
    'title',
    'description',
    'category',
    'genres',
    'languages',
    'formats',
    'durationMinutes',
    'censorRating',
    'castCrew',
    'releaseDate',
    'releaseStatus',
    'rating',
    'votesCount',
    'posterUrl',
    'bannerUrl',
    'trailerUrl',
    'cities',
    'isFeatured',
    'isActive',
  ];

  const updates = {};
  for (const field of allowedFields) {
    if (payload[field] !== undefined) {
      updates[field] = payload[field];
    }
  }

  const existingEvent = await Event.findById(eventId).select('releaseStatus').lean();
  if (!existingEvent) {
    throw new AppError('Event not found', 404);
  }

  const event = await Event.findByIdAndUpdate(eventId, updates, {
    new: true,
    runValidators: true,
  });

  if (!event) {
    throw new AppError('Event not found', 404);
  }

  if (existingEvent.releaseStatus === 'coming_soon' && event.releaseStatus === 'now_showing') {
    await dispatchEventReleaseAlerts(event);
  }

  await invalidateEventsCache();
  return event.toObject();
}

export async function deleteEvent(eventId) {
  const event = await Event.findByIdAndUpdate(
    eventId,
    { isActive: false },
    { new: true }
  );

  if (!event) {
    throw new AppError('Event not found', 404);
  }

  await invalidateEventsCache();
  return event.toObject();
}

export async function listVenues() {
  return Venue.find({}).sort({ city: 1, name: 1 }).lean();
}

export async function createVenue(payload) {
  const { name, city, address, screenName, amenities, seatingMode = 'seated', zones = [], layoutConfig } = payload;

  if (!name || !city) {
    throw new AppError('Venue name and city are required', 400);
  }

  const normalizedMode = seatingMode === 'general_admission' ? 'general_admission' : 'seated';
  let normalizedZones = [];
  let normalizedLayout = {
    rows: Number(layoutConfig?.rows) || 8,
    cols: Number(layoutConfig?.cols) || 12,
    aisles: Array.isArray(layoutConfig?.aisles) ? layoutConfig.aisles.map(Number) : [6],
    tiers: Array.isArray(layoutConfig?.tiers) ? layoutConfig.tiers : [],
  };

  if (normalizedMode === 'general_admission') {
    normalizedZones = normalizeGaZonesConfig(zones);
  } else if (!normalizedLayout.tiers.length) {
    throw new AppError('At least one seat pricing tier is required', 400);
  }

  const venue = await Venue.create({
    name,
    city,
    address: address || '',
    screenName: screenName || (normalizedMode === 'general_admission' ? 'Main Arena' : 'Audi 1'),
    amenities:
      Array.isArray(amenities) && amenities.length > 0 ? amenities : ['M-Ticket', 'Food Court'],
    seatingMode: normalizedMode,
    zones: normalizedZones,
    layoutConfig: normalizedLayout,
  });

  return venue.toObject();
}

export async function listAdminShows() {
  const shows = await Show.find({})
    .populate('eventId', 'title category')
    .populate('venueId', 'name city screenName')
    .sort({ startTime: 1 })
    .limit(50)
    .lean();

  return shows.map((show) => {
    const isGa = show.seatingMode === 'general_admission';
    const totalSeats = isGa
      ? (show.zones || []).reduce((sum, z) => sum + (Number(z.totalCapacity) || 0), 0)
      : show.seats.length;
    const bookedSeatIds = isGa
      ? []
      : show.seats.filter((s) => s.status === 'booked').map((s) => s.seatId);
    const bookedSeats = isGa
      ? (show.zones || []).reduce((sum, z) => sum + (Number(z.bookedCount) || 0), 0)
      : bookedSeatIds.length;
    const lockedSeats = isGa
      ? (show.gaLocks || [])
          .filter((l) => l.lockExpiresAt && new Date(l.lockExpiresAt) > new Date())
          .reduce((sum, l) => sum + (Number(l.quantity) || 0), 0)
      : show.seats.filter(
          (s) => s.status === 'locked' && s.lockExpiresAt && new Date(s.lockExpiresAt) > new Date()
        ).length;

    return {
      _id: show._id,
      event: show.eventId,
      venue: show.venueId,
      city: show.city,
      startTime: show.startTime,
      format: show.format,
      language: show.language,
      seatingMode: show.seatingMode || 'seated',
      totalSeats,
      bookedSeats,
      bookedSeatIds,
      lockedSeats,
      blockedSeats: isGa ? 0 : show.seats.filter((s) => s.status === 'blocked').length,
      isCancelled: Boolean(show.isCancelled),
      cancelReason: show.cancelReason || '',
    };
  });
}

/**
 * Inspect live auditorium seats and booked customer mapping for a specific show.
 */
export async function getAdminShowSeatInspector(showId) {
  const now = new Date();

  await Show.updateOne(
    { _id: showId },
    {
      $set: {
        'seats.$[expired].status': 'available',
        'seats.$[expired].lockedBy': null,
        'seats.$[expired].lockExpiresAt': null,
      },
    },
    {
      arrayFilters: [
        {
          'expired.status': 'locked',
          'expired.lockExpiresAt': { $lt: now },
        },
      ],
    }
  );

  const [show, paidBookings] = await Promise.all([
    Show.findById(showId)
      .populate('eventId', 'title category')
      .populate('venueId', 'name city screenName')
      .lean(),
    Booking.find({ showId, paymentStatus: 'paid' })
      .populate('userId', 'name email')
      .lean(),
  ]);

  if (!show) {
    throw new AppError('Showtime not found', 404);
  }

  const bookedSeatDetails = {};
  const customerMap = new Map();

  for (const booking of paidBookings) {
    const customerId = booking.userId?._id?.toString() || booking.userId?.email || booking._id.toString();
    const customerName = booking.userId?.name || 'Customer';
    const customerEmail = booking.userId?.email || '';
    const seatIds = (booking.seats || []).map((s) => s.seatId);

    if (!customerMap.has(customerId)) {
      customerMap.set(customerId, {
        customerId,
        customerName,
        customerEmail,
        seatIds: [],
        totalAmount: 0,
        bookings: [],
      });
    }

    const group = customerMap.get(customerId);
    group.seatIds.push(...seatIds);
    group.totalAmount += Number(booking.totalAmount) || 0;
    group.bookings.push({
      bookingCode: booking.bookingCode,
      seatIds,
      totalAmount: booking.totalAmount,
      paymentMethodLabel: booking.paymentMethodLabel || 'UPI',
    });

    for (const seat of booking.seats || []) {
      bookedSeatDetails[seat.seatId] = {
        bookingCode: booking.bookingCode,
        customerName,
        customerEmail,
        price: seat.price,
        paymentMethodLabel: booking.paymentMethodLabel || 'UPI',
      };
    }
  }

  return {
    show: {
      _id: show._id,
      startTime: show.startTime,
      city: show.city,
      format: show.format,
      language: show.language,
      isCancelled: Boolean(show.isCancelled),
      cancelReason: show.cancelReason || '',
      event: show.eventId,
      venue: show.venueId,
      seats: show.seats,
    },
    bookedSeatDetails,
    bookedCustomers: Array.from(customerMap.values()),
  };
}

/**
 * Admin emergency show cancellation: marks the show cancelled, issues a 100% full refund
 * (0 cancellation fee) to all paid bookings, releases seats, sends emails, and clears cache.
 */
export async function cancelShowByAdmin({ showId, reason = 'Show cancelled by venue management', io }) {
  const show = await Show.findById(showId);
  if (!show) {
    throw new AppError('Showtime not found', 404);
  }
  if (show.isCancelled) {
    throw new AppError('This showtime is already cancelled', 400);
  }

  const now = new Date();
  const cleanReason = String(reason || 'Show cancelled by venue management').trim().slice(0, 200);

  show.isCancelled = true;
  show.cancelReason = cleanReason;
  show.cancelledAt = now;

  const paidBookings = await Booking.find({ showId, paymentStatus: 'paid' })
    .populate('userId', 'name email')
    .populate('eventId', 'title')
    .populate('venueId', 'name city screenName');

  const razorpay =
    env.razorpayKeyId && env.razorpayKeySecret
      ? new Razorpay({ key_id: env.razorpayKeyId, key_secret: env.razorpayKeySecret })
      : null;

  let refundedBookingsCount = 0;
  let totalRefundedAmount = 0;
  const releasedSeatIds = [];

  for (const booking of paidBookings) {
    let razorpayRefundId = `rfnd_sim_${crypto.randomBytes(6).toString('hex')}`;
    const walletPortion = Number(booking.walletAmountUsed) || 0;
    const onlinePortion = Math.max(0, (Number(booking.totalAmount) || 0) - walletPortion);

    const isLivePayment =
      Boolean(razorpay) &&
      booking.razorpayPaymentId &&
      !booking.razorpayPaymentId.startsWith('pay_sim_') &&
      !booking.razorpayPaymentId.startsWith('pay_wallet_');

    if (isLivePayment && onlinePortion > 0) {
      const refundRes = await razorpay.payments.refund(booking.razorpayPaymentId, {
        amount: onlinePortion * 100,
        notes: {
          bookingCode: booking.bookingCode,
          reason: cleanReason,
          venueCancelled: 'true',
        },
      });
      razorpayRefundId = refundRes.id;
    }

    if (walletPortion > 0 && booking.userId?._id) {
      const creditedUser = await User.findByIdAndUpdate(
        booking.userId._id,
        { $inc: { walletBalance: walletPortion } },
        { new: true }
      );
      await WalletTransaction.create({
        userId: booking.userId._id,
        type: 'credit',
        source: 'refund_credit',
        amount: walletPortion,
        balanceAfter: creditedUser?.walletBalance ?? walletPortion,
        bookingCode: booking.bookingCode,
        description: `Venue show cancelled — wallet portion refunded (${booking.bookingCode})`,
      });
    }

    booking.paymentStatus = 'refunded';
    booking.cancellationFee = 0;
    booking.refundAmount = booking.totalAmount;
    booking.refundStatus = 'processed';
    booking.refundDestination = onlinePortion === 0 ? 'wallet' : 'original';
    booking.razorpayRefundId = razorpayRefundId;
    booking.cancelledAt = now;
    booking.cancellationReason = cleanReason;
    await booking.save();

    refundedBookingsCount += 1;
    totalRefundedAmount += Number(booking.totalAmount) || 0;

    for (const s of booking.seats || []) {
      releasedSeatIds.push(s.seatId);
    }

    const refundSummary = {
      originalAmount: booking.totalAmount,
      cancellationFee: 0,
      refundAmount: booking.totalAmount,
      razorpayRefundId,
      refundedTo: booking.paymentMethodLabel || 'Original Payment Method',
    };

    sendCancellationRefundEmail({
      toEmail: booking.userId?.email,
      userName: booking.userId?.name,
      booking: booking.toObject(),
      refundSummary,
      isVenueCancelled: true,
    }).catch(() => {});

    if (booking.userId?._id) {
      createInAppNotification({
        userId: booking.userId._id,
        type: 'refund',
        title: 'Show Cancelled — 100% Refund Issued',
        message: `${booking.eventId?.title || 'Show'} cancelled by venue. Full ₹${booking.totalAmount} refunded.`,
        link: `/tickets/${booking.bookingCode}`,
      });
    }
  }

  for (const seat of show.seats) {
    if (seat.status === 'booked' || seat.status === 'locked') {
      seat.status = 'available';
      seat.lockedBy = null;
      seat.lockExpiresAt = null;
    }
  }
  await show.save();

  if (releasedSeatIds.length > 0) {
    emitSeatUnlocked(io, showId.toString(), { seatIds: releasedSeatIds });
  }
  await Promise.all([
    invalidateEventsCache(),
    invalidateShowRelatedCaches({ showId }),
    ...bookings.map((b) =>
      invalidateUserBookingsCache(b.userId?._id?.toString() || b.userId?.toString())
    ),
  ]);

  return {
    showId: show._id.toString(),
    isCancelled: true,
    cancelReason: cleanReason,
    refundedBookingsCount,
    totalRefundedAmount,
  };
}

/**
 * Admin toggle VIP / Maintenance seat block ('available' <-> 'blocked') and broadcast via Socket.io.
 */
export async function toggleShowSeatBlock({ showId, seatIds, block = true, io }) {
  if (!Array.isArray(seatIds) || seatIds.length === 0) {
    throw new AppError('Select at least one seat to update', 400);
  }

  const show = await Show.findById(showId).select('isCancelled');
  if (!show) {
    throw new AppError('Showtime not found', 404);
  }
  if (show.isCancelled) {
    throw new AppError('Cannot modify seats on a cancelled showtime', 400);
  }

  const normalizedIds = [...new Set(seatIds.map((id) => String(id).trim()).filter(Boolean))];
  const targetFrom = block ? 'available' : 'blocked';
  const targetTo = block ? 'blocked' : 'available';

  const result = await Show.updateOne(
    { _id: showId },
    {
      $set: {
        'seats.$[target].status': targetTo,
        'seats.$[target].lockedBy': null,
        'seats.$[target].lockExpiresAt': null,
      },
    },
    {
      arrayFilters: [
        {
          'target.seatId': { $in: normalizedIds },
          'target.status': targetFrom,
        },
      ],
    }
  );

  if (result.modifiedCount === 0) {
    throw new AppError(
      block
        ? 'Selected seats must currently be available to block'
        : 'Selected seats must currently be blocked to release',
      409
    );
  }

  if (block) {
    emitSeatBlocked(io, showId.toString(), { seatIds: normalizedIds });
  } else {
    emitSeatUnlocked(io, showId.toString(), { seatIds: normalizedIds });
  }

  await invalidateShowRelatedCaches({ showId });

  return {
    showId: showId.toString(),
    seatIds: normalizedIds,
    status: targetTo,
  };
}

const SCREEN_TURNOVER_BUFFER_MINUTES = 20;

/**
 * Pure screen-time overlap check accounting for event runtime + 20-minute cleaning/turnover buffer.
 */
export function findOverlappingShow({
  candidateStart,
  candidateDurationMinutes = 120,
  existingShows = [],
  bufferMinutes = SCREEN_TURNOVER_BUFFER_MINUTES,
}) {
  const candStartMs = new Date(candidateStart).getTime();
  const candEndMs =
    candStartMs + ((Number(candidateDurationMinutes) || 120) + bufferMinutes) * 60 * 1000;

  for (const show of existingShows) {
    if (show.isCancelled) continue;
    const existStartMs = new Date(show.startTime).getTime();
    const existDuration = Number(show.durationMinutes ?? show.eventId?.durationMinutes) || 120;
    const existEndMs = existStartMs + (existDuration + bufferMinutes) * 60 * 1000;

    if (candStartMs < existEndMs && existStartMs < candEndMs) {
      return show;
    }
  }
  return null;
}

export async function scheduleShow(payload) {
  const {
    eventId,
    venueId,
    startTime,
    format,
    language,
    customLayoutConfig,
    dynamicPricingEnabled = false,
  } = payload;

  if (!eventId || !venueId || !startTime) {
    throw new AppError('eventId, venueId, and startTime are required', 400);
  }

  const candidateDate = new Date(startTime);
  if (Number.isNaN(candidateDate.getTime())) {
    throw new AppError('Invalid startTime provided', 400);
  }

  const [event, venue] = await Promise.all([
    Event.findById(eventId),
    Venue.findById(venueId),
  ]);

  if (!event) {
    throw new AppError('Referenced event not found', 404);
  }
  if (!venue) {
    throw new AppError('Referenced venue not found', 404);
  }

  const windowStart = new Date(candidateDate.getTime() - 12 * 60 * 60 * 1000);
  const windowEnd = new Date(candidateDate.getTime() + 12 * 60 * 60 * 1000);

  const nearbyShows = await Show.find({
    venueId: venue._id,
    isCancelled: { $ne: true },
    startTime: { $gte: windowStart, $lte: windowEnd },
  })
    .populate('eventId', 'title durationMinutes')
    .select('startTime eventId isCancelled')
    .lean();

  const conflict = findOverlappingShow({
    candidateStart: candidateDate,
    candidateDurationMinutes: event.durationMinutes,
    existingShows: nearbyShows,
  });

  if (conflict) {
    const conflictTime = new Date(conflict.startTime).toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
    throw new AppError(
      `Screen Conflict: Overlaps with "${conflict.eventId?.title || 'another show'}" at ${conflictTime} on ${venue.screenName} (includes 20-min turnover buffer).`,
      409
    );
  }

  const venueMode = venue.seatingMode === 'general_admission' ? 'general_admission' : 'seated';
  const layout = customLayoutConfig || venue.layoutConfig;
  const seats = venueMode === 'seated' ? generateSeatsFromLayout(layout) : [];
  const zones = venueMode === 'general_admission' ? generateZonesFromLayout(venue.zones) : [];

  const show = await Show.create({
    eventId: event._id,
    venueId: venue._id,
    city: venue.city,
    startTime: candidateDate,
    format: format || event.formats?.[0] || '2D',
    language: language || event.languages?.[0] || 'English',
    pricingConfig: { enabled: Boolean(dynamicPricingEnabled) },
    seatingMode: venueMode,
    zones,
    seats,
  });

  let eventMutated = false;
  if (!event.cities.includes(venue.city)) {
    event.cities.push(venue.city);
    eventMutated = true;
  }
  const shouldTriggerReleaseAlerts = event.releaseStatus === 'coming_soon';
  if (shouldTriggerReleaseAlerts) {
    event.releaseStatus = 'now_showing';
    eventMutated = true;
  }
  if (eventMutated) {
    await event.save();
  }
  if (shouldTriggerReleaseAlerts) {
    await dispatchEventReleaseAlerts(event);
  }

  await invalidateEventsCache();

  // Notify users who follow this cinema when a new showtime goes live
  User.find({ favoriteVenues: venue._id, role: 'user', isActive: { $ne: false } })
    .select('_id')
    .lean()
    .then((followers) => {
      for (const follower of followers) {
        createInAppNotification({
          userId: follower._id,
          type: 'booking',
          title: `New Show at ${venue.name}!`,
          message: `"${event.title}" (${show.format}) is now open for booking on ${new Date(
            show.startTime
          ).toLocaleDateString('en-IN')}.`,
          link: `/events/${event._id}`,
        });
      }
    })
    .catch(() => {});

  return {
    _id: show._id,
    eventId: show.eventId,
    venueId: show.venueId,
    city: show.city,
    startTime: show.startTime,
    format: show.format,
    language: show.language,
    totalSeats: seats.length,
  };
}

/**
 * Bulk-schedule recurring showtimes across a date range with automatic screen conflict detection.
 */
export async function bulkScheduleShows({
  eventId,
  venueId,
  startDate,
  endDate,
  timeSlots = [],
  format,
  language,
  dynamicPricingEnabled = false,
}) {
  if (!eventId || !venueId || !startDate || !endDate || !Array.isArray(timeSlots) || timeSlots.length === 0) {
    throw new AppError('eventId, venueId, startDate, endDate, and at least one time slot are required', 400);
  }

  const [event, venue] = await Promise.all([
    Event.findById(eventId),
    Venue.findById(venueId),
  ]);

  if (!event) throw new AppError('Referenced event not found', 404);
  if (!venue) throw new AppError('Referenced venue not found', 404);

  const cleanSlots = [...new Set(timeSlots.map((s) => String(s).trim()).filter((s) => /^\d{2}:\d{2}$/.test(s)))];
  if (cleanSlots.length === 0) {
    throw new AppError('Provide valid time slots in HH:MM format', 400);
  }

  const startParts = String(startDate).split('-').map(Number);
  const endParts = String(endDate).split('-').map(Number);
  if (startParts.length !== 3 || endParts.length !== 3) {
    throw new AppError('Invalid startDate or endDate (expected YYYY-MM-DD)', 400);
  }

  const rangeStart = new Date(startParts[0], startParts[1] - 1, startParts[2], 0, 0, 0, 0);
  const rangeEnd = new Date(endParts[0], endParts[1] - 1, endParts[2], 23, 59, 59, 999);
  if (rangeEnd < rangeStart) {
    throw new AppError('End date must be on or after start date', 400);
  }

  const daySpan = Math.round((rangeEnd - rangeStart) / (24 * 60 * 60 * 1000)) + 1;
  if (daySpan > 14) {
    throw new AppError('Bulk scheduler supports up to 14 days at once', 400);
  }

  const candidateTimestamps = [];
  for (let i = 0; i < daySpan; i += 1) {
    const dayBase = new Date(rangeStart);
    dayBase.setDate(rangeStart.getDate() + i);
    for (const slot of cleanSlots) {
      const [hh, mm] = slot.split(':').map(Number);
      const dt = new Date(
        dayBase.getFullYear(),
        dayBase.getMonth(),
        dayBase.getDate(),
        hh,
        mm,
        0,
        0
      );
      candidateTimestamps.push(dt);
    }
  }
  candidateTimestamps.sort((a, b) => a.getTime() - b.getTime());

  const queryStart = new Date(rangeStart.getTime() - 12 * 60 * 60 * 1000);
  const queryEnd = new Date(rangeEnd.getTime() + 12 * 60 * 60 * 1000);

  const existingShows = await Show.find({
    venueId: venue._id,
    isCancelled: { $ne: true },
    startTime: { $gte: queryStart, $lte: queryEnd },
  })
    .populate('eventId', 'title durationMinutes')
    .select('startTime eventId isCancelled')
    .lean();

  const poolShows = [...existingShows];
  const createdShows = [];
  const skippedConflicts = [];

  for (const dt of candidateTimestamps) {
    const conflict = findOverlappingShow({
      candidateStart: dt,
      candidateDurationMinutes: event.durationMinutes,
      existingShows: poolShows,
    });

    if (conflict) {
      skippedConflicts.push({
        startTime: dt,
        conflictWith: conflict.eventId?.title || event.title,
        conflictStartTime: conflict.startTime,
      });
      continue;
    }

    const venueMode = venue.seatingMode === 'general_admission' ? 'general_admission' : 'seated';
    const seats = venueMode === 'seated' ? generateSeatsFromLayout(venue.layoutConfig) : [];
    const zones = venueMode === 'general_admission' ? generateZonesFromLayout(venue.zones) : [];
    const created = await Show.create({
      eventId: event._id,
      venueId: venue._id,
      city: venue.city,
      startTime: dt,
      format: format || event.formats?.[0] || '2D',
      language: language || event.languages?.[0] || 'English',
      pricingConfig: { enabled: Boolean(dynamicPricingEnabled) },
      seatingMode: venueMode,
      zones,
      seats,
    });

    poolShows.push({
      startTime: dt,
      durationMinutes: event.durationMinutes,
      eventId: { title: event.title, durationMinutes: event.durationMinutes },
      isCancelled: false,
    });

    createdShows.push({
      _id: created._id,
      startTime: created.startTime,
      format: created.format,
      language: created.language,
      totalSeats: seats.length,
    });
  }

  if (createdShows.length > 0) {
    let eventMutated = false;
    if (!event.cities.includes(venue.city)) {
      event.cities.push(venue.city);
      eventMutated = true;
    }
    const shouldTriggerReleaseAlerts = event.releaseStatus === 'coming_soon';
    if (shouldTriggerReleaseAlerts) {
      event.releaseStatus = 'now_showing';
      eventMutated = true;
    }
    if (eventMutated) {
      await event.save();
    }
    if (shouldTriggerReleaseAlerts) {
      await dispatchEventReleaseAlerts(event);
    }
    await invalidateEventsCache();
  }

  return {
    createdCount: createdShows.length,
    skippedCount: skippedConflicts.length,
    createdShows,
    skippedConflicts,
  };
}

function resolveMonthRange(monthStr) {
  const now = new Date();
  let year = now.getFullYear();
  let monthIndex = now.getMonth();

  if (monthStr && /^\d{4}-\d{2}$/.test(monthStr)) {
    const [y, m] = monthStr.split('-').map(Number);
    if (y >= 2000 && m >= 1 && m <= 12) {
      year = y;
      monthIndex = m - 1;
    }
  }

  const start = new Date(year, monthIndex, 1, 0, 0, 0, 0);
  const end = new Date(year, monthIndex + 1, 1, 0, 0, 0, 0);
  const label = `${year}-${String(monthIndex + 1).padStart(2, '0')}`;
  return { start, end, label };
}

/**
 * Pure analytics calculator separating non-cancellable realized revenue,
 * still-cancellable active bookings, and cancelled/refunded totals.
 */
export function computeMonthlyBookingAnalytics(monthBookings, now = new Date()) {
  const realized = { revenue: 0, tickets: 0, bookings: 0 };
  const cancellable = { revenue: 0, tickets: 0, bookings: 0 };
  const cancelled = {
    tickets: 0,
    bookings: 0,
    refundedAmount: 0,
    retainedCharges: 0,
    cancellationFeesOnly: 0,
  };

  const enrichedBookings = monthBookings.map((booking) => {
    const seatCount = booking.seats?.length || 0;
    const showTime = booking.showId?.startTime ? new Date(booking.showId.startTime) : null;
    let adminLifecycleStatus = booking.paymentStatus;

    if (booking.paymentStatus === 'paid') {
      if (showTime && showTime <= now) {
        adminLifecycleStatus = 'realized';
        realized.revenue += Number(booking.totalAmount) || 0;
        realized.tickets += seatCount;
        realized.bookings += 1;
      } else {
        adminLifecycleStatus = 'cancellable';
        cancellable.revenue += Number(booking.totalAmount) || 0;
        cancellable.tickets += seatCount;
        cancellable.bookings += 1;
      }
    } else if (booking.paymentStatus === 'refunded') {
      adminLifecycleStatus = 'cancelled';
      const paid = Number(booking.totalAmount) || 0;
      const refunded = Number(booking.refundAmount) || 0;
      const feeOnly = Number(booking.cancellationFee) || 0;
      cancelled.tickets += seatCount;
      cancelled.bookings += 1;
      cancelled.refundedAmount += refunded;
      cancelled.retainedCharges += Math.max(0, paid - refunded);
      cancelled.cancellationFeesOnly += feeOnly;
    }

    return {
      ...booking,
      entryStatus: resolveEffectiveEntryStatus(booking, now),
      adminLifecycleStatus,
    };
  });

  const lockedInRevenue = realized.revenue + cancelled.retainedCharges;
  const projectedMonthlyRevenue = lockedInRevenue + cancellable.revenue;

  return {
    monthly: {
      realized,
      cancellable,
      cancelled,
      lockedInRevenue,
      projectedMonthlyRevenue,
    },
    enrichedBookings,
  };
}

/**
 * Compute daily revenue trend, top box-office events, F&B attach rate, and promo ROI.
 */
export function computeBoxOfficeCharts(monthBookings = []) {
  const dayMap = new Map();
  const eventMap = new Map();
  let paidBookingsCount = 0;
  let bookingsWithSnacksCount = 0;
  let snacksRevenue = 0;
  let promoUsedCount = 0;
  let totalDiscountGiven = 0;
  const promoMap = new Map();

  for (const b of monthBookings) {
    if (b.paymentStatus !== 'paid' && b.paymentStatus !== 'refunded') continue;

    const netRevenue =
      b.paymentStatus === 'paid'
        ? Number(b.totalAmount) || 0
        : Math.max(0, (Number(b.totalAmount) || 0) - (Number(b.refundAmount) || 0));

    const created = b.createdAt ? new Date(b.createdAt) : new Date();
    const dayKey = String(created.getDate()).padStart(2, '0');
    if (!dayMap.has(dayKey)) {
      dayMap.set(dayKey, { day: dayKey, revenue: 0, tickets: 0, bookings: 0 });
    }
    const dayRow = dayMap.get(dayKey);
    dayRow.revenue += netRevenue;
    dayRow.bookings += 1;

    if (b.paymentStatus === 'paid') {
      const seatCount = b.seats?.length || 0;
      dayRow.tickets += seatCount;
      paidBookingsCount += 1;

      const evId = b.eventId?._id?.toString() || b.eventId?.toString() || 'unknown';
      const evTitle = b.eventId?.title || 'Event';
      if (!eventMap.has(evId)) {
        eventMap.set(evId, {
          eventId: evId,
          title: evTitle,
          category: b.eventId?.category || 'Movie',
          revenue: 0,
          tickets: 0,
          bookings: 0,
        });
      }
      const evRow = eventMap.get(evId);
      evRow.revenue += Number(b.totalAmount) || 0;
      evRow.tickets += seatCount;
      evRow.bookings += 1;

      const snacksSum = Number(b.snacksTotal) || 0;
      if (snacksSum > 0) {
        bookingsWithSnacksCount += 1;
        snacksRevenue += snacksSum;
      }

      if (b.promoCode) {
        const disc = Number(b.discountAmount) || 0;
        promoUsedCount += 1;
        totalDiscountGiven += disc;
        if (!promoMap.has(b.promoCode)) {
          promoMap.set(b.promoCode, { code: b.promoCode, count: 0, totalDiscount: 0 });
        }
        const pRow = promoMap.get(b.promoCode);
        pRow.count += 1;
        pRow.totalDiscount += disc;
      }
    }
  }

  const dailyRevenueSeries = Array.from(dayMap.values()).sort((a, b) =>
    a.day.localeCompare(b.day)
  );
  const topEvents = Array.from(eventMap.values())
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 6);
  const attachRatePercent =
    paidBookingsCount > 0
      ? Number(((bookingsWithSnacksCount / paidBookingsCount) * 100).toFixed(1))
      : 0;
  const topPromos = Array.from(promoMap.values())
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);

  return {
    dailyRevenueSeries,
    topEvents,
    fbAttachStats: {
      paidBookingsCount,
      bookingsWithSnacksCount,
      attachRatePercent,
      snacksRevenue,
    },
    promoRedemptionStats: {
      promoUsedCount,
      totalDiscountGiven,
      topPromos,
    },
  };
}

export async function listAuditLogs({ limit = 50, action = 'all' } = {}) {
  const filter = {};
  if (action && action !== 'all') {
    filter.action = action;
  }
  const safeLimit = Math.min(100, Math.max(1, Number(limit) || 50));
  return AuditLog.find(filter).sort({ createdAt: -1 }).limit(safeLimit).lean();
}

export async function getBookingsAndAnalytics({ month } = {}) {
  const now = new Date();
  const { start, end, label } = resolveMonthRange(month);

  await syncMissedBookingsForExpiredHalftime(now);

  const [monthBookings, allTimePaidAgg, shows] = await Promise.all([
    Booking.find({
      createdAt: { $gte: start, $lt: end },
      paymentStatus: { $in: ['paid', 'refunded', 'pending'] },
    })
      .populate('userId', 'name email')
      .populate('eventId', 'title category durationMinutes')
      .populate('venueId', 'name city screenName')
      .populate('showId', 'startTime format language')
      .sort({ createdAt: -1 })
      .limit(200)
      .lean(),
    Booking.aggregate([
      { $match: { paymentStatus: 'paid' } },
      {
        $group: {
          _id: null,
          totalRevenue: { $sum: '$totalAmount' },
          paidBookings: { $sum: 1 },
          ticketsSold: { $sum: { $size: '$seats' } },
        },
      },
    ]),
    Show.find({}, { 'seats.status': 1 }).lean(),
  ]);

  const totals = allTimePaidAgg[0] || {
    totalRevenue: 0,
    paidBookings: 0,
    ticketsSold: 0,
  };

  let totalSeatCapacity = 0;
  let totalBookedSeats = 0;
  for (const show of shows) {
    totalSeatCapacity += show.seats.length;
    totalBookedSeats += show.seats.filter((s) => s.status === 'booked').length;
  }

  const occupancyRate =
    totalSeatCapacity > 0
      ? Number(((totalBookedSeats / totalSeatCapacity) * 100).toFixed(1))
      : 0;

  const { monthly, enrichedBookings } = computeMonthlyBookingAnalytics(monthBookings, now);
  const charts = computeBoxOfficeCharts(monthBookings);

  return {
    month: label,
    stats: {
      totalRevenue: totals.totalRevenue,
      ticketsSold: totals.ticketsSold,
      paidBookings: totals.paidBookings,
      totalBookings: enrichedBookings.length,
      activeShows: shows.length,
      occupancyRate,
      monthly,
    },
    charts,
    bookings: enrichedBookings,
  };
}

function escapeCsvCell(value) {
  const str = String(value ?? '');
  const neutralized = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\n\r]/.test(neutralized)) {
    return `"${neutralized.replace(/"/g, '""')}"`;
  }
  return neutralized;
}

/**
 * Generate an itemized monthly revenue & GST CSV export for Admin accounting.
 */
export async function generateMonthlyBookingsCsv({ month } = {}) {
  const now = new Date();
  const { start, end, label } = resolveMonthRange(month);

  await syncMissedBookingsForExpiredHalftime(now);

  const monthBookings = await Booking.find({
    createdAt: { $gte: start, $lt: end },
    paymentStatus: { $in: ['paid', 'refunded', 'pending'] },
  })
    .populate('userId', 'name email')
    .populate('eventId', 'title category')
    .populate('venueId', 'name city screenName')
    .populate('showId', 'startTime format language')
    .sort({ createdAt: -1 })
    .lean();

  const { enrichedBookings } = computeMonthlyBookingAnalytics(monthBookings, now);

  const headers = [
    'Booking Code',
    'Booking Date (IST)',
    'Customer Name',
    'Customer Email',
    'Event',
    'Category',
    'City',
    'Venue',
    'Screen',
    'Showtime (IST)',
    'Seats',
    'Seat Count',
    'Ticket Subtotal (INR)',
    'Promo Code',
    'Discount (INR)',
    'F&B Snacks (INR)',
    'Convenience Fee Incl. GST (INR)',
    'Convenience Base (INR)',
    'CGST 9% on Conv. (INR)',
    'SGST 9% on Conv. (INR)',
    'Total Paid (INR)',
    'Payment Method',
    'Payment Status',
    'Lifecycle Status',
    'Entry Status',
    'Refund Amount (INR)',
    'Cancellation Fee Retained (INR)',
    'Net Retained Revenue (INR)',
    'Razorpay Payment ID',
    'Razorpay Refund ID',
  ];

  const rows = enrichedBookings.map((b) => {
    const subtotal = Number(b.subtotal) || 0;
    const discountAmount = Number(b.discountAmount) || 0;
    const snacksTotal = Number(b.snacksTotal) || 0;
    const convenienceFee = Number(b.convenienceFee) || 0;
    const totalAmount = Number(b.totalAmount) || 0;
    const refundAmount = Number(b.refundAmount) || 0;
    const cancellationFee = Number(b.cancellationFee) || 0;

    const convBase = Number((convenienceFee / 1.18).toFixed(2));
    const totalGst = Number((convenienceFee - convBase).toFixed(2));
    const cgst = Number((totalGst / 2).toFixed(2));
    const sgst = Number((totalGst - cgst).toFixed(2));

    let netRetained = 0;
    if (b.paymentStatus === 'paid') {
      netRetained = totalAmount;
    } else if (b.paymentStatus === 'refunded') {
      netRetained = Math.max(0, totalAmount - refundAmount);
    }

    const istFormat = (dt) =>
      dt
        ? new Date(dt).toLocaleString('en-IN', {
            timeZone: 'Asia/Kolkata',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
            hour12: true,
          })
        : '';

    const seatList = (b.seats || []).map((s) => s.seatId).join(' | ');

    return [
      b.bookingCode,
      istFormat(b.createdAt),
      b.userId?.name || 'Guest',
      b.userId?.email || '',
      b.eventId?.title || '',
      b.eventId?.category || '',
      b.venueId?.city || '',
      b.venueId?.name || '',
      b.venueId?.screenName || '',
      istFormat(b.showId?.startTime),
      seatList,
      (b.seats || []).length,
      subtotal,
      b.promoCode || '',
      discountAmount,
      snacksTotal,
      convenienceFee,
      convBase,
      cgst,
      sgst,
      totalAmount,
      b.paymentMethodLabel || b.paymentMethod || 'UPI',
      b.paymentStatus,
      b.adminLifecycleStatus,
      b.entryStatus,
      refundAmount,
      cancellationFee,
      netRetained,
      b.razorpayPaymentId || '',
      b.razorpayRefundId || '',
    ].map(escapeCsvCell);
  });

  const csvLines = [headers.map(escapeCsvCell).join(','), ...rows.map((r) => r.join(','))];
  return {
    filename: `bookmyshow-revenue-${label}.csv`,
    csv: csvLines.join('\r\n'),
  };
}

/**
 * Admin-only: Create a new gate Staff account bound to a specific Venue/Mall/Theater.
 */
export async function createStaffAccount({
  name,
  email,
  password,
  assignedVenueId,
  gateLabel,
  createdByAdminId,
}) {
  if (!name || !email || !password) {
    throw new AppError('Name, email, and password are required', 400);
  }
  if (password.length < 6) {
    throw new AppError('Staff password must be at least 6 characters long', 400);
  }
  if (!assignedVenueId) {
    throw new AppError('Please assign a Venue / Theater location for this Staff member', 400);
  }

  const venue = await Venue.findById(assignedVenueId).lean();
  if (!venue) {
    throw new AppError('Assigned venue not found', 404);
  }

  const normalizedEmail = email.trim().toLowerCase();
  const existing = await User.findOne({ email: normalizedEmail });
  if (existing) {
    throw new AppError('An account with this email already exists', 409);
  }

  const staff = await User.create({
    name: name.trim(),
    email: normalizedEmail,
    passwordHash: password,
    role: 'staff',
    isActive: true,
    assignedVenueId: venue._id,
    gateLabel: gateLabel?.trim() || 'Main Gate',
    preferredCity: venue.city,
    createdBy: createdByAdminId,
  });

  await staff.populate('assignedVenueId', 'name city screenName address');
  return staff.toSafeObject();
}

export async function listStaffAccounts({ venueId } = {}) {
  const filter = { role: 'staff' };
  if (venueId && venueId !== 'all') {
    filter.assignedVenueId = venueId;
  }

  const staffMembers = await User.find(filter)
    .populate('assignedVenueId', 'name city screenName address')
    .sort({ createdAt: -1 });
  return staffMembers.map((s) => s.toSafeObject());
}

export async function updateStaffAccount(staffId, { name, assignedVenueId, gateLabel, isActive }) {
  const updates = {};

  if (name !== undefined && name.trim()) {
    updates.name = name.trim();
  }
  if (gateLabel !== undefined) {
    updates.gateLabel = gateLabel.trim() || 'Main Gate';
  }
  if (isActive !== undefined) {
    updates.isActive = Boolean(isActive);
  }
  if (assignedVenueId) {
    const venue = await Venue.findById(assignedVenueId).lean();
    if (!venue) {
      throw new AppError('Target venue not found', 404);
    }
    updates.assignedVenueId = venue._id;
    updates.preferredCity = venue.city;
  }

  const staff = await User.findOneAndUpdate(
    { _id: staffId, role: 'staff' },
    updates,
    { new: true, runValidators: true }
  ).populate('assignedVenueId', 'name city screenName address');

  if (!staff) {
    throw new AppError('Staff account not found', 404);
  }

  await invalidateUserAuthCache(staffId);
  return staff.toSafeObject();
}

export async function resetStaffPassword(staffId, newPassword) {
  if (!newPassword || newPassword.length < 6) {
    throw new AppError('New password must be at least 6 characters long', 400);
  }

  const staff = await User.findOne({ _id: staffId, role: 'staff' }).select('+passwordHash');
  if (!staff) {
    throw new AppError('Staff account not found', 404);
  }

  staff.passwordHash = newPassword;
  staff.tokenVersion = (Number(staff.tokenVersion) || 0) + 1;
  await staff.save();
  await invalidateUserAuthCache(staffId);
  return { id: staff._id.toString(), name: staff.name };
}

export async function updateStaffAccountStatus(staffId, isActive) {
  const res = await updateStaffAccount(staffId, { isActive });
  await invalidateUserAuthCache(staffId);
  return res;
}

/**
 * Admin daily scan report showing how many tickets each Staff/Admin scanned on a given date.
 */
export async function getStaffDailyScanReport({ date, venueId } = {}) {
  const now = new Date();
  await syncMissedBookingsForExpiredHalftime(now);

  let year = now.getFullYear();
  let month = now.getMonth();
  let day = now.getDate();

  if (date && /^\d{4}-\d{2}-\d{2}$/.test(date)) {
    const [y, m, d] = date.split('-').map(Number);
    if (y >= 2000 && m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      year = y;
      month = m - 1;
      day = d;
    }
  }

  const start = new Date(year, month, day, 0, 0, 0, 0);
  const end = new Date(year, month, day + 1, 0, 0, 0, 0);
  const label = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  const hasVenueFilter = Boolean(venueId && venueId !== 'all');

  const scannerFilter = hasVenueFilter
    ? {
        $or: [
          { role: 'staff', assignedVenueId: venueId },
          { role: 'admin' },
        ],
      }
    : { role: { $in: ['staff', 'admin'] } };

  const scanBookingFilter = {
    entryStatus: { $in: ['checked_in', 'partially_checked_in'] },
    scannedAt: { $gte: start, $lt: end },
    ...(hasVenueFilter ? { venueId } : {}),
  };

  const dayShowFilter = {
    startTime: { $gte: start, $lt: end },
    ...(hasVenueFilter ? { venueId } : {}),
  };

  const [scanners, dayScannedBookings, dayShows] = await Promise.all([
    User.find(scannerFilter)
      .populate('assignedVenueId', 'name city screenName')
      .sort({ role: -1, name: 1 })
      .lean(),
    Booking.find(scanBookingFilter)
      .populate('userId', 'name')
      .populate('eventId', 'title')
      .populate('venueId', 'name city screenName')
      .populate('scannedBy', 'name email role')
      .sort({ scannedAt: -1 })
      .lean(),
    Show.find(dayShowFilter, { _id: 1 }).lean(),
  ]);

  const dayShowIds = dayShows.map((s) => s._id);
  const missedBookingsForDay = dayShowIds.length
    ? await Booking.find({
        showId: { $in: dayShowIds },
        paymentStatus: 'paid',
        entryStatus: 'missed',
      })
        .select('seats')
        .lean()
    : [];

  const totalMissedTickets = missedBookingsForDay.reduce(
    (sum, b) => sum + (b.seats?.length || 0),
    0
  );

  const scannerMap = new Map();
  for (const u of scanners) {
    const uid = u._id.toString();
    scannerMap.set(uid, {
      userId: uid,
      name: u.name,
      email: u.email,
      role: u.role,
      isActive: u.isActive !== false,
      gateLabel: u.gateLabel || 'Main Gate',
      assignedVenue: u.assignedVenueId?._id
        ? {
            id: u.assignedVenueId._id.toString(),
            name: u.assignedVenueId.name,
            city: u.assignedVenueId.city,
            screenName: u.assignedVenueId.screenName,
          }
        : null,
      bookingsScanned: 0,
      ticketsCheckedIn: 0,
      lastScannedAt: null,
    });
  }

  let totalCheckedInTickets = 0;
  for (const b of dayScannedBookings) {
    const seatsCount =
      b.checkedInSeats?.length > 0 ? b.checkedInSeats.length : b.seats?.length || 0;
    totalCheckedInTickets += seatsCount;

    const scannerId = b.scannedBy?._id?.toString();
    if (scannerId && scannerMap.has(scannerId)) {
      const entry = scannerMap.get(scannerId);
      entry.bookingsScanned += 1;
      entry.ticketsCheckedIn += seatsCount;
      if (!entry.lastScannedAt || new Date(b.scannedAt) > new Date(entry.lastScannedAt)) {
        entry.lastScannedAt = b.scannedAt;
      }
    }
  }

  return {
    date: label,
    summary: {
      totalScans: dayScannedBookings.length,
      totalCheckedInTickets,
      totalMissedBookings: missedBookingsForDay.length,
      totalMissedTickets,
    },
    staffStats: Array.from(scannerMap.values()).sort(
      (a, b) => b.ticketsCheckedIn - a.ticketsCheckedIn
    ),
    recentScans: dayScannedBookings.slice(0, 50).map((b) => ({
      bookingCode: b.bookingCode,
      customerName: b.userId?.name || 'Customer',
      eventTitle: b.eventId?.title || 'Event',
      venueName: b.scannedVenueName || b.venueId?.name || '',
      gateLabel: b.scannedGateLabel || '',
      seats: (b.seats || []).map((s) => s.seatId),
      scannedAt: b.scannedAt,
      scannedByName: b.scannedBy?.name || 'Staff',
      scannedByRole: b.scannedBy?.role || 'staff',
    })),
  };
}

export async function listPromoCodes() {
  return PromoCode.find({}).sort({ createdAt: -1 }).lean();
}

export async function createPromoCode(payload) {
  const {
    code,
    description,
    discountType,
    discountValue,
    maxDiscount,
    minOrderAmount,
    maxUses,
    expiresAt,
  } = payload;

  if (!code || !discountValue) {
    throw new AppError('Promo code and discount value are required', 400);
  }

  const normalizedCode = String(code).trim().toUpperCase();
  const existing = await PromoCode.findOne({ code: normalizedCode });
  if (existing) {
    throw new AppError(`Promo code "${normalizedCode}" already exists`, 409);
  }

  const promo = await PromoCode.create({
    code: normalizedCode,
    description: description?.trim() || '',
    discountType: discountType === 'flat' ? 'flat' : 'percent',
    discountValue: Number(discountValue),
    maxDiscount: maxDiscount !== undefined ? Number(maxDiscount) : 200,
    minOrderAmount: minOrderAmount !== undefined ? Number(minOrderAmount) : 0,
    maxUses: maxUses ? Number(maxUses) : null,
    expiresAt: expiresAt ? new Date(expiresAt) : null,
    isActive: true,
  });

  return promo.toObject();
}

export async function updatePromoCode(promoId, payload) {
  const allowed = [
    'description',
    'discountType',
    'discountValue',
    'maxDiscount',
    'minOrderAmount',
    'maxUses',
    'expiresAt',
    'isActive',
  ];
  const updates = {};
  for (const key of allowed) {
    if (payload[key] !== undefined) updates[key] = payload[key];
  }

  const promo = await PromoCode.findByIdAndUpdate(promoId, updates, {
    new: true,
    runValidators: true,
  }).lean();
  if (!promo) {
    throw new AppError('Promo code not found', 404);
  }
  return promo;
}

async function syncActiveSnacksCache() {
  const activeSnacks = await SnackItem.find({ isAvailable: true })
    .sort({ category: 1, price: 1 })
    .lean();
  await setCacheValue({
    key: SNACKS_CATALOG_CACHE_KEY,
    value: activeSnacks,
    ttlSeconds: 600,
    jitterSeconds: 120,
  });
}

export async function listAllSnacks() {
  return SnackItem.find({}).sort({ category: 1, name: 1 }).lean();
}

export async function createSnackItem(payload) {
  const { name, category, description, price, imageUrl } = payload;
  if (!name || !price) {
    throw new AppError('Snack name and price are required', 400);
  }

  const snack = await SnackItem.create({
    name: name.trim(),
    category: category || 'Combo',
    description: description?.trim() || '',
    price: Number(price),
    imageUrl: imageUrl?.trim() || '',
    isAvailable: true,
  });

  await syncActiveSnacksCache();
  return snack.toObject();
}

export async function updateSnackItem(snackId, payload) {
  const allowed = ['name', 'category', 'description', 'price', 'imageUrl', 'isAvailable'];
  const updates = {};
  for (const key of allowed) {
    if (payload[key] !== undefined) updates[key] = payload[key];
  }

  const snack = await SnackItem.findByIdAndUpdate(snackId, updates, {
    new: true,
    runValidators: true,
  }).lean();
  if (!snack) {
    throw new AppError('Snack item not found', 404);
  }
  await syncActiveSnacksCache();
  return snack;
}

/**
 * Measure live MongoDB/Redis ping latency, Socket.io rooms/clients, and job metrics
 * for the Admin System Health dashboard.
 */
export async function getAdminSystemHealth({ io } = {}) {
  const mongoStatus = getMongoStatus();
  let mongoLatencyMs = null;
  if (mongoose.connection.readyState === 1 && mongoose.connection.db) {
    const start = Date.now();
    try {
      await mongoose.connection.db.admin().ping();
      mongoLatencyMs = Date.now() - start;
    } catch {
      mongoLatencyMs = null;
    }
  }

  const redisStatus = getRedisStatus();
  let redisLatencyMs = null;
  if (redisStatus === 'ready') {
    const start = Date.now();
    try {
      await redisClient.ping();
      redisLatencyMs = Date.now() - start;
    } catch {
      redisLatencyMs = null;
    }
  }

  let activeShowRooms = 0;
  const roomsMap = io?.sockets?.adapter?.rooms;
  if (roomsMap && typeof roomsMap.keys === 'function') {
    for (const roomName of roomsMap.keys()) {
      if (String(roomName).startsWith('show:')) {
        activeShowRooms += 1;
      }
    }
  }

  const metrics = getMetricsSnapshot();

  return {
    instanceId: env.instanceId,
    environment: env.nodeEnv,
    uptimeSeconds: metrics.uptimeSeconds,
    memoryRssMb: metrics.memoryRssMb,
    databases: {
      mongo: { status: mongoStatus, latencyMs: mongoLatencyMs },
      redis: { status: redisStatus, latencyMs: redisLatencyMs },
    },
    cache: metrics.cache,
    realtime: {
      connectedClients: io?.engine?.clientsCount ?? 0,
      activeShowRooms,
    },
    jobs: metrics.jobs,
  };
}
