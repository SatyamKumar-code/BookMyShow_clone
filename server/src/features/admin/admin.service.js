import crypto from 'node:crypto';
import { getRedisStatus, redisClient } from '../../config/redis.js';
import { AppError } from '../../middlewares/errorHandler.js';
import { Booking } from '../bookings/booking.model.js';
import { Event } from '../events/event.model.js';
import { generateSeatsFromLayout, Show } from '../events/show.model.js';
import { Venue } from '../events/venue.model.js';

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

  let deletedCount = 0;
  let cursor = '0';

  do {
    const [nextCursor, keys] = await redisClient.scan(cursor, 'MATCH', 'events:*', 'COUNT', 100);
    cursor = nextCursor;
    if (keys.length > 0) {
      await redisClient.del(...keys);
      deletedCount += keys.length;
    }
  } while (cursor !== '0');

  if (deletedCount > 0) {
    console.log(`[Redis] Invalidated ${deletedCount} event cache key(s)`);
  }
  return deletedCount;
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
    releaseDate,
    rating,
    votesCount,
    posterUrl,
    bannerUrl,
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
    releaseDate: releaseDate ? new Date(releaseDate) : new Date(),
    rating: rating !== undefined ? Number(rating) : 8.5,
    votesCount: votesCount !== undefined ? Number(votesCount) : 1000,
    posterUrl,
    bannerUrl: bannerUrl || posterUrl,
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
    'releaseDate',
    'rating',
    'votesCount',
    'posterUrl',
    'bannerUrl',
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

  const event = await Event.findByIdAndUpdate(eventId, updates, {
    new: true,
    runValidators: true,
  });

  if (!event) {
    throw new AppError('Event not found', 404);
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
  const { name, city, address, screenName, layoutConfig } = payload;

  if (!name || !city) {
    throw new AppError('Venue name and city are required', 400);
  }

  if (!layoutConfig?.tiers?.length) {
    throw new AppError('At least one seat pricing tier is required', 400);
  }

  const venue = await Venue.create({
    name,
    city,
    address: address || '',
    screenName: screenName || 'Audi 1',
    layoutConfig: {
      rows: Number(layoutConfig.rows) || 8,
      cols: Number(layoutConfig.cols) || 12,
      aisles: Array.isArray(layoutConfig.aisles) ? layoutConfig.aisles.map(Number) : [6],
      tiers: layoutConfig.tiers,
    },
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
    const totalSeats = show.seats.length;
    const bookedSeatIds = show.seats.filter((s) => s.status === 'booked').map((s) => s.seatId);
    const lockedSeats = show.seats.filter(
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
      totalSeats,
      bookedSeats: bookedSeatIds.length,
      bookedSeatIds,
      lockedSeats,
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
      event: show.eventId,
      venue: show.venueId,
      seats: show.seats,
    },
    bookedSeatDetails,
    bookedCustomers: Array.from(customerMap.values()),
  };
}

export async function scheduleShow(payload) {
  const { eventId, venueId, startTime, format, language, customLayoutConfig } = payload;

  if (!eventId || !venueId || !startTime) {
    throw new AppError('eventId, venueId, and startTime are required', 400);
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

  const layout = customLayoutConfig || venue.layoutConfig;
  const seats = generateSeatsFromLayout(layout);

  const show = await Show.create({
    eventId: event._id,
    venueId: venue._id,
    city: venue.city,
    startTime: new Date(startTime),
    format: format || event.formats?.[0] || '2D',
    language: language || event.languages?.[0] || 'English',
    seats,
  });

  if (!event.cities.includes(venue.city)) {
    event.cities.push(venue.city);
    await event.save();
  }

  await invalidateEventsCache();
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

export async function getBookingsAndAnalytics({ month } = {}) {
  const now = new Date();
  const { start, end, label } = resolveMonthRange(month);

  const [monthBookings, allTimePaidAgg, shows] = await Promise.all([
    Booking.find({
      createdAt: { $gte: start, $lt: end },
      paymentStatus: { $in: ['paid', 'refunded', 'pending'] },
    })
      .populate('userId', 'name email')
      .populate('eventId', 'title category')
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
    bookings: enrichedBookings,
  };
}
