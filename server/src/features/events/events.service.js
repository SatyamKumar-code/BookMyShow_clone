import { getRedisStatus, redisClient } from '../../config/redis.js';
import { AppError } from '../../middlewares/errorHandler.js';
import { Event } from './event.model.js';
import { Show } from './show.model.js';

const EVENTS_LIST_TTL_SECONDS = 300;
const EVENT_DETAIL_TTL_SECONDS = 600;

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildEventsListCacheKey({ city, category, genre, language, search }) {
  const parts = [
    (city || 'all').toLowerCase(),
    (category || 'all').toLowerCase(),
    (genre || 'all').toLowerCase(),
    (language || 'all').toLowerCase(),
    (search || '').trim().toLowerCase() || 'none',
  ];
  return `events:list:${parts.join(':')}`;
}

/**
 * List active events with Redis cache-aside caching.
 */
export async function listEvents({ city, category, genre, language, search } = {}) {
  const cacheKey = buildEventsListCacheKey({ city, category, genre, language, search });
  const redisReady = getRedisStatus() === 'ready';

  if (redisReady) {
    try {
      const cached = await redisClient.get(cacheKey);
      if (cached) {
        return { events: JSON.parse(cached), cacheHit: true };
      }
    } catch (err) {
      console.warn('[Redis] Cache read skipped:', err.message);
    }
  }

  const query = { isActive: true };

  if (city && city !== 'All') {
    query.cities = city;
  }
  if (category && category !== 'All') {
    query.category = category;
  }
  if (genre && genre !== 'All') {
    query.genres = genre;
  }
  if (language && language !== 'All') {
    query.languages = language;
  }
  if (search && search.trim()) {
    const regex = new RegExp(escapeRegex(search.trim()), 'i');
    query.$or = [{ title: regex }, { description: regex }, { genres: regex }];
  }

  const events = await Event.find(query)
    .sort({ isFeatured: -1, rating: -1, releaseDate: -1 })
    .lean();

  if (redisReady) {
    try {
      await redisClient.set(cacheKey, JSON.stringify(events), 'EX', EVENTS_LIST_TTL_SECONDS);
    } catch (err) {
      console.warn('[Redis] Cache write skipped:', err.message);
    }
  }

  return { events, cacheHit: false };
}

/**
 * Fetch a single active event by ID (or slug) with Redis caching.
 */
export async function getEventById(idOrSlug) {
  const cacheKey = `events:detail:${idOrSlug}`;
  const redisReady = getRedisStatus() === 'ready';

  if (redisReady) {
    try {
      const cached = await redisClient.get(cacheKey);
      if (cached) {
        return { event: JSON.parse(cached), cacheHit: true };
      }
    } catch (err) {
      console.warn('[Redis] Detail cache read skipped:', err.message);
    }
  }

  const isObjectId = /^[a-f\d]{24}$/i.test(idOrSlug);
  const query = isObjectId
    ? { _id: idOrSlug, isActive: true }
    : { slug: idOrSlug, isActive: true };

  const event = await Event.findOne(query).lean();
  if (!event) {
    throw new AppError('Event not found', 404);
  }

  if (redisReady) {
    try {
      await redisClient.set(cacheKey, JSON.stringify(event), 'EX', EVENT_DETAIL_TTL_SECONDS);
    } catch (err) {
      console.warn('[Redis] Detail cache write skipped:', err.message);
    }
  }

  return { event, cacheHit: false };
}

/**
 * Return grouped venues and upcoming showtimes for an event in a city/date.
 */
export async function getShowsForEvent(eventId, { city, date, language, format } = {}) {
  const { event } = await getEventById(eventId);
  const now = new Date();

  const query = {
    eventId: event._id,
    startTime: { $gte: now },
  };

  if (city && city !== 'All') {
    query.city = city;
  }
  if (language && language !== 'All') {
    query.language = language;
  }
  if (format && format !== 'All') {
    query.format = format;
  }

  const allUpcoming = await Show.find(query)
    .populate('venueId', 'name city address screenName')
    .sort({ startTime: 1 })
    .lean();

  // Extract distinct YYYY-MM-DD date keys available
  const dateSet = new Set();
  for (const show of allUpcoming) {
    const key = new Date(show.startTime).toISOString().slice(0, 10);
    dateSet.add(key);
  }
  const availableDates = Array.from(dateSet).sort();

  const targetDate = date || availableDates[0] || null;
  const filteredShows = targetDate
    ? allUpcoming.filter(
        (s) => new Date(s.startTime).toISOString().slice(0, 10) === targetDate
      )
    : allUpcoming;

  const venueMap = new Map();
  for (const show of filteredShows) {
    const venue = show.venueId;
    if (!venue) continue;
    const vKey = venue._id.toString();

    if (!venueMap.has(vKey)) {
      venueMap.set(vKey, {
        venue: {
          _id: venue._id,
          name: venue.name,
          city: venue.city,
          address: venue.address,
          screenName: venue.screenName,
        },
        showtimes: [],
      });
    }

    const totalSeats = show.seats.length;
    const availableCount = show.seats.filter(
      (seat) =>
        seat.status === 'available' ||
        (seat.status === 'locked' && seat.lockExpiresAt && new Date(seat.lockExpiresAt) <= now)
    ).length;

    venueMap.get(vKey).showtimes.push({
      _id: show._id,
      startTime: show.startTime,
      format: show.format,
      language: show.language,
      totalSeats,
      availableCount,
    });
  }

  return {
    event,
    availableDates,
    selectedDate: targetDate,
    venues: Array.from(venueMap.values()),
  };
}

/**
 * Fetch live seat inventory for a specific show, lazily releasing expired locks.
 */
export async function getShowSeats(showId) {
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

  const show = await Show.findById(showId)
    .populate('eventId', 'title category durationMinutes posterUrl rating formats languages')
    .populate('venueId', 'name city address screenName layoutConfig')
    .lean();

  if (!show) {
    throw new AppError('Showtime not found', 404);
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
  };
}
