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
    const bookedSeats = show.seats.filter((s) => s.status === 'booked').length;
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
      bookedSeats,
      lockedSeats,
    };
  });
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

export async function getBookingsAndAnalytics() {
  const [bookings, revenueAgg, shows] = await Promise.all([
    Booking.find({})
      .populate('userId', 'name email')
      .populate('eventId', 'title category')
      .populate('venueId', 'name city screenName')
      .populate('showId', 'startTime format language')
      .sort({ createdAt: -1 })
      .limit(50)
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

  const totals = revenueAgg[0] || {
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

  return {
    stats: {
      totalRevenue: totals.totalRevenue,
      ticketsSold: totals.ticketsSold,
      paidBookings: totals.paidBookings,
      totalBookings: bookings.length,
      activeShows: shows.length,
      occupancyRate,
    },
    bookings,
  };
}
