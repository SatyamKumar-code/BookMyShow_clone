import {
  deleteCacheByPattern,
  deleteCacheKeys,
  getOrSetCache,
  invalidateUserAuthCache,
  showSeatsCacheKey,
} from '../../config/cache.js';
import { AppError } from '../../middlewares/errorHandler.js';
import { sendWaitlistNotificationEmail } from '../../services/email.service.js';
import { invalidateEventsCache } from '../admin/admin.service.js';
import { User } from '../auth/auth.model.js';
import { Booking } from '../bookings/booking.model.js';
import { createInAppNotification } from '../notifications/notification.model.js';
import { Event } from './event.model.js';
import { Review } from './review.model.js';
import { Show } from './show.model.js';
import { Venue } from './venue.model.js';
import { computeDynamicSeatPrice, resolveShowPricingContext } from './pricingEngine.js';
import { computeZoneAvailability } from '../bookings/gaZones.js';
import { Waitlist } from './waitlist.model.js';

const EVENTS_LIST_TTL_SECONDS = 300;
const EVENT_DETAIL_TTL_SECONDS = 600;

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildEventsListCacheKey({ city, category, genre, language, format, releaseStatus, search }) {
  const parts = [
    (city || 'all').toLowerCase(),
    (category || 'all').toLowerCase(),
    (genre || 'all').toLowerCase(),
    (language || 'all').toLowerCase(),
    (format || 'all').toLowerCase(),
    (releaseStatus || 'all').toLowerCase(),
    (search || '').trim().toLowerCase() || 'none',
  ];
  return `events:list:${parts.join(':')}`;
}

/**
 * List active events with Redis cache-aside caching.
 */
export async function listEvents({
  city,
  category,
  genre,
  language,
  format,
  releaseStatus,
  search,
} = {}) {
  const cacheKey = buildEventsListCacheKey({
    city,
    category,
    genre,
    language,
    format,
    releaseStatus,
    search,
  });

  const { data: events, cacheHit } = await getOrSetCache({
    key: cacheKey,
    ttlSeconds: EVENTS_LIST_TTL_SECONDS,
    jitterSeconds: 60,
    loader: async () => {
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
      if (format && format !== 'All') {
        query.formats = format;
      }
      if (releaseStatus && releaseStatus !== 'All') {
        query.releaseStatus = releaseStatus;
      }
      if (search && search.trim()) {
        const regex = new RegExp(escapeRegex(search.trim()), 'i');
        query.$or = [{ title: regex }, { description: regex }, { genres: regex }];
      }

      return Event.find(query)
        .sort({ isFeatured: -1, rating: -1, releaseDate: -1 })
        .lean();
    },
  });

  return { events, cacheHit };
}

/**
 * Fetch a single active event by ID (or slug) with Redis caching.
 */
export async function getEventById(idOrSlug) {
  const cacheKey = `events:detail:${idOrSlug}`;

  const { data: event, cacheHit } = await getOrSetCache({
    key: cacheKey,
    ttlSeconds: EVENT_DETAIL_TTL_SECONDS,
    jitterSeconds: 120,
    loader: async () => {
      const isObjectId = /^[a-f\d]{24}$/i.test(idOrSlug);
      const query = isObjectId
        ? { _id: idOrSlug, isActive: true }
        : { slug: idOrSlug, isActive: true };

      const found = await Event.findOne(query).lean();
      if (!found) {
        throw new AppError('Event not found', 404);
      }
      return found;
    },
  });

  return { event, cacheHit };
}

/**
 * Classify live showtime seat occupancy into BookMyShow status tiers.
 */
export function classifyShowOccupancy({ totalSeats, availableCount }) {
  const safeTotal = Math.max(0, Number(totalSeats) || 0);
  const safeAvail = Math.max(0, Number(availableCount) || 0);
  if (safeTotal === 0 || safeAvail === 0) {
    return { bookedPercent: 100, occupancyStatus: 'sold_out' };
  }
  const bookedPercent = Math.round(((safeTotal - safeAvail) / safeTotal) * 100);
  if (bookedPercent >= 85) {
    return { bookedPercent, occupancyStatus: 'almost_full' };
  }
  if (bookedPercent >= 60) {
    return { bookedPercent, occupancyStatus: 'filling_fast' };
  }
  return { bookedPercent, occupancyStatus: 'available' };
}

/**
 * Extract distinct language + format combos available across upcoming showtimes.
 */
export function extractShowFormatLanguageOptions(shows = []) {
  const languageSet = new Set();
  const formatSet = new Set();
  const comboMap = new Map();

  for (const show of shows) {
    const lang = show.language || 'English';
    const fmt = show.format || '2D';
    languageSet.add(lang);
    formatSet.add(fmt);
    const key = `${lang}::${fmt}`;
    const existing = comboMap.get(key) || { language: lang, format: fmt, count: 0 };
    existing.count += 1;
    comboMap.set(key, existing);
  }

  return {
    availableLanguages: Array.from(languageSet),
    availableFormats: Array.from(formatSet),
    formatLanguageCombos: Array.from(comboMap.values()),
  };
}

/**
 * Return grouped venues and upcoming showtimes for an event in a city/date.
 */
export async function getShowsForEvent(eventId, { city, date, language, format } = {}) {
  const { event } = await getEventById(eventId);
  const cacheKey = [
    'shows:event',
    event._id.toString(),
    (city || 'all').toLowerCase(),
    (date || 'first').toLowerCase(),
    (language || 'all').toLowerCase(),
    (format || 'all').toLowerCase(),
  ].join(':');

  const { data } = await getOrSetCache({
    key: cacheKey,
    ttlSeconds: 60,
    jitterSeconds: 20,
    loader: async () => {
      const now = new Date();
      const baseQuery = {
        eventId: event._id,
        startTime: { $gte: now },
        isCancelled: { $ne: true },
      };

      if (city && city !== 'All') {
        baseQuery.city = city;
      }

      const allCityUpcoming = await Show.find(baseQuery)
        .populate('venueId', 'name city address screenName amenities')
        .sort({ startTime: 1 })
        .lean();

      const { availableLanguages, availableFormats, formatLanguageCombos } =
        extractShowFormatLanguageOptions(allCityUpcoming);

      const allUpcoming = allCityUpcoming.filter((show) => {
        if (language && language !== 'All' && show.language !== language) return false;
        if (format && format !== 'All' && show.format !== format) return false;
        return true;
      });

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
              amenities: Array.isArray(venue.amenities) ? venue.amenities : ['M-Ticket'],
            },
            showtimes: [],
          });
        }

        const isGa = show.seatingMode === 'general_admission';
        const totalSeats = isGa
          ? (show.zones || []).reduce((sum, z) => sum + (Number(z.totalCapacity) || 0), 0)
          : show.seats.length;
        const availableCount = isGa
          ? (show.zones || []).reduce(
              (sum, z) =>
                sum +
                computeZoneAvailability({ zone: z, gaLocks: show.gaLocks || [], now }).remainingCapacity,
              0
            )
          : show.seats.filter(
              (seat) =>
                seat.status === 'available' ||
                (seat.status === 'locked' && seat.lockExpiresAt && new Date(seat.lockExpiresAt) <= now)
            ).length;
        const { bookedPercent, occupancyStatus } = classifyShowOccupancy({
          totalSeats,
          availableCount,
        });

        venueMap.get(vKey).showtimes.push({
          _id: show._id,
          startTime: show.startTime,
          format: show.format,
          language: show.language,
          seatingMode: show.seatingMode || 'seated',
          totalSeats,
          availableCount,
          bookedPercent,
          occupancyStatus,
        });
      }

      return {
        event,
        availableDates,
        availableLanguages,
        availableFormats,
        formatLanguageCombos,
        selectedDate: targetDate,
        venues: Array.from(venueMap.values()),
      };
    },
  });

  return data;
}

/**
 * Fetch live seat inventory for a specific show, lazily releasing expired locks.
 */
export async function getShowSeats(showId) {
  const { data } = await getOrSetCache({
    key: showSeatsCacheKey(showId),
    ttlSeconds: 25,
    jitterSeconds: 10,
    loader: async () => {
      const now = new Date();

      await Show.updateOne(
        { _id: showId },
        {
          $set: {
            'seats.$[expired].status': 'available',
            'seats.$[expired].lockedBy': null,
            'seats.$[expired].lockExpiresAt': null,
          },
          $pull: {
            gaLocks: { lockExpiresAt: { $lt: now } },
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
        .populate('venueId', 'name city address screenName layoutConfig seatingMode zones')
        .lean();

      if (!show) {
        throw new AppError('Showtime not found', 404);
      }
      if (show.isCancelled) {
        throw new AppError('This showtime was cancelled by the venue.', 400);
      }

      const pricingMeta = resolveShowPricingContext(show, now);
      const dynamicSeats = (show.seats || []).map((seat) => {
        const computed = computeDynamicSeatPrice({
          basePrice: seat.price,
          context: pricingMeta,
        });
        return {
          ...seat,
          basePrice: computed.basePrice,
          price: computed.effectivePrice,
        };
      });

      const dynamicZones = (show.zones || []).map((zone) => {
        const avail = computeZoneAvailability({ zone, gaLocks: show.gaLocks || [], now });
        const computed = computeDynamicSeatPrice({
          basePrice: zone.price,
          context: pricingMeta,
        });
        return {
          ...zone,
          basePrice: computed.basePrice,
          price: computed.effectivePrice,
          ...avail,
        };
      });

      return {
        show: {
          _id: show._id,
          startTime: show.startTime,
          city: show.city,
          format: show.format,
          language: show.language,
          seatingMode: show.seatingMode || 'seated',
          pricingMeta,
          event: show.eventId,
          venue: show.venueId,
          zones: dynamicZones,
          seats: dynamicSeats,
        },
      };
    },
  });

  return data;
}

/**
 * List verified attendee reviews for an event.
 */
export async function getEventReviews(eventId) {
  const { data } = await getOrSetCache({
    key: `events:reviews:${String(eventId)}`,
    ttlSeconds: 300,
    jitterSeconds: 60,
    loader: async () => {
      const reviews = await Review.find({ eventId }).sort({ createdAt: -1 }).limit(50).lean();
      const totalReviews = reviews.length;
      const averageRating =
        totalReviews > 0
          ? Number(
              (reviews.reduce((sum, r) => sum + Number(r.rating), 0) / totalReviews).toFixed(1)
            )
          : null;

      return { reviews, totalReviews, averageRating };
    },
  });

  return data;
}

/**
 * Submit or update a review — strictly restricted to attendees who checked in at the venue.
 */
export async function submitEventReview({ eventId, user, rating, comment }) {
  const numRating = Number(rating);
  if (!numRating || numRating < 1 || numRating > 10) {
    throw new AppError('Rating must be between 1 and 10', 400);
  }

  const verifiedBooking = await Booking.findOne({
    eventId,
    userId: user.id,
    paymentStatus: 'paid',
    entryStatus: { $in: ['checked_in', 'partially_checked_in'] },
  })
    .select('_id')
    .lean();

  if (!verifiedBooking) {
    throw new AppError(
      'Only verified attendees whose ticket was scanned at the venue can submit a review.',
      403
    );
  }

  const review = await Review.findOneAndUpdate(
    { eventId, userId: user.id },
    {
      eventId,
      userId: user.id,
      bookingId: verifiedBooking._id,
      userName: user.name,
      rating: numRating,
      comment: String(comment || '').trim().slice(0, 500),
    },
    { upsert: true, new: true, runValidators: true }
  ).lean();

  const stats = await Review.aggregate([
    { $match: { eventId: review.eventId } },
    {
      $group: {
        _id: '$eventId',
        avgRating: { $avg: '$rating' },
        count: { $sum: 1 },
      },
    },
  ]);

  if (stats[0]) {
    await Event.updateOne(
      { _id: eventId },
      {
        $set: {
          rating: Number(stats[0].avgRating.toFixed(1)),
        },
        $inc: { votesCount: 1 },
      }
    );
    await invalidateEventsCache();
  }
  await deleteCacheKeys(`events:reviews:${String(eventId)}`);

  return review;
}

/**
 * Join Waitlist ("Notify Me") when a show is sold out or lacks enough seats.
 */
export async function joinShowWaitlist({ showId, user, seatsWanted = 2 }) {
  const show = await Show.findById(showId).select('seats startTime').lean();
  if (!show) {
    throw new AppError('Showtime not found', 404);
  }
  if (show.isCancelled) {
    throw new AppError('This showtime was cancelled by the venue.', 400);
  }

  const wanted = Math.min(6, Math.max(1, Number(seatsWanted) || 2));
  const entry = await Waitlist.findOneAndUpdate(
    { showId, userId: user.id },
    {
      showId,
      userId: user.id,
      userName: user.name,
      email: user.email,
      seatsWanted: wanted,
      status: 'waiting',
      notifiedAt: null,
    },
    { upsert: true, new: true, runValidators: true }
  ).lean();

  return entry;
}

/**
 * Notify waitlisted users when seats become free (e.g. after cancellation).
 */
export async function notifyWaitlistForShow(showId) {
  const waitingEntries = await Waitlist.find({ showId, status: 'waiting' }).lean();
  if (!waitingEntries.length) return 0;

  const show = await Show.findById(showId)
    .populate('eventId', 'title')
    .populate('venueId', 'name')
    .lean();

  if (!show) return 0;

  for (const entry of waitingEntries) {
    sendWaitlistNotificationEmail({
      toEmail: entry.email,
      userName: entry.userName,
      eventTitle: show.eventId?.title || 'Event',
      venueName: show.venueId?.name || 'Venue',
      showStartTime: show.startTime,
    }).catch(() => {});

    createInAppNotification({
      userId: entry.userId,
      type: 'waitlist',
      title: 'Waitlist Seats Opened!',
      message: `Seats opened up for ${show.eventId?.title || 'your show'} at ${show.venueId?.name || 'venue'}.`,
      link: `/shows/${showId}/seats`,
    });
  }

  await Waitlist.updateMany(
    { _id: { $in: waitingEntries.map((e) => e._id) } },
    { $set: { status: 'notified', notifiedAt: new Date() } }
  );

  return waitingEntries.length;
}

export async function getEventInterestedStatus({ eventId, userId }) {
  const event = await Event.findOne({ _id: eventId, isActive: true })
    .select('interestedCount interestedUsers')
    .lean();
  if (!event) {
    throw new AppError('Event not found', 404);
  }
  const interested = Boolean(
    userId && (event.interestedUsers || []).some((id) => id.toString() === userId)
  );
  return {
    interested,
    interestedCount: Number(event.interestedCount) || 0,
  };
}

export async function toggleEventInterested({ eventId, userId }) {
  const event = await Event.findOne({ _id: eventId, isActive: true }).select(
    'interestedUsers interestedCount'
  );
  if (!event) {
    throw new AppError('Event not found', 404);
  }

  const alreadyInterested = (event.interestedUsers || []).some(
    (id) => id.toString() === userId
  );

  const updated = await Event.findByIdAndUpdate(
    eventId,
    alreadyInterested
      ? { $pull: { interestedUsers: userId } }
      : { $addToSet: { interestedUsers: userId } },
    { new: true }
  ).select('interestedUsers interestedCount');

  const count = updated.interestedUsers.length;
  if (updated.interestedCount !== count) {
    updated.interestedCount = count;
    await updated.save();
  }
  await invalidateEventsCache();

  return {
    interested: !alreadyInterested,
    interestedCount: count,
  };
}

export async function getEventReleaseNotifyStatus({ eventId, userId }) {
  const event = await Event.findOne({ _id: eventId, isActive: true })
    .select('releaseStatus releaseSubscribersCount releaseSubscribers')
    .lean();
  if (!event) {
    throw new AppError('Event not found', 404);
  }
  const subscribed = Boolean(
    userId && (event.releaseSubscribers || []).some((id) => id.toString() === userId)
  );
  return {
    subscribed,
    releaseStatus: event.releaseStatus || 'now_showing',
    subscribersCount: Number(event.releaseSubscribersCount) || 0,
  };
}

export async function toggleEventReleaseNotify({ eventId, userId }) {
  const event = await Event.findOne({ _id: eventId, isActive: true }).select(
    'releaseStatus releaseSubscribers releaseSubscribersCount'
  );
  if (!event) {
    throw new AppError('Event not found', 404);
  }
  if (event.releaseStatus !== 'coming_soon') {
    throw new AppError('Bookings are already open for this event.', 400);
  }

  const alreadySubscribed = (event.releaseSubscribers || []).some(
    (id) => id.toString() === userId
  );

  const updated = await Event.findByIdAndUpdate(
    eventId,
    alreadySubscribed
      ? { $pull: { releaseSubscribers: userId } }
      : { $addToSet: { releaseSubscribers: userId } },
    { new: true }
  ).select('releaseSubscribers releaseSubscribersCount');

  const count = updated.releaseSubscribers.length;
  if (updated.releaseSubscribersCount !== count) {
    updated.releaseSubscribersCount = count;
    await updated.save();
  }
  await invalidateEventsCache();

  return {
    subscribed: !alreadySubscribed,
    subscribersCount: count,
  };
}

export function scoreRecommendedEvents({
  events = [],
  preferredGenres = [],
  followedEventIds = [],
}) {
  const genreSet = new Set(preferredGenres.map((g) => String(g).toLowerCase()));
  const followedSet = new Set(followedEventIds.map((id) => String(id)));

  return [...events]
    .map((event) => {
      let score = (Number(event.rating) || 8) * 10;
      const eventGenres = Array.isArray(event.genres) ? event.genres : [];
      const genreMatches = eventGenres.filter((g) => genreSet.has(String(g).toLowerCase())).length;
      score += genreMatches * 25;
      if (followedSet.has(event._id?.toString())) {
        score += 40;
      }
      if (event.isFeatured) {
        score += 10;
      }
      return { event, score };
    })
    .sort((a, b) => b.score - a.score)
    .map((entry) => entry.event);
}

export async function toggleFollowVenue({ venueId, userId }) {
  const venue = await Venue.findById(venueId).select('name').lean();
  if (!venue) {
    throw new AppError('Venue not found', 404);
  }

  const user = await User.findById(userId).select('favoriteVenues');
  if (!user) {
    throw new AppError('User account not found', 404);
  }

  const alreadyFollowing = (user.favoriteVenues || []).some(
    (id) => id.toString() === venueId
  );

  const updated = await User.findByIdAndUpdate(
    userId,
    alreadyFollowing
      ? { $pull: { favoriteVenues: venueId } }
      : { $addToSet: { favoriteVenues: venueId } },
    { new: true }
  ).select('favoriteVenues');

  await Promise.all([
    invalidateUserAuthCache(userId),
    deleteCacheByPattern(`events:rec:${String(userId)}:*`),
  ]);

  return {
    following: !alreadyFollowing,
    venueName: venue.name,
    favoriteVenues: (updated.favoriteVenues || []).map((v) => v.toString()),
  };
}

export async function getPersonalizedRecommendations({ userId, city }) {
  const recKey = `events:rec:${String(userId)}:${(city || 'all').toLowerCase()}`;
  const { data } = await getOrSetCache({
    key: recKey,
    ttlSeconds: 180,
    jitterSeconds: 45,
    loader: async () => {
      const [user, pastBookings, { events }] = await Promise.all([
        User.findById(userId).select('favoriteVenues favoriteGenres preferredCity').lean(),
        Booking.find({ userId, paymentStatus: 'paid' })
          .populate('eventId', 'genres')
          .sort({ createdAt: -1 })
          .limit(10)
          .lean(),
        listEvents({ city: city || 'All' }),
      ]);

      const preferredGenresSet = new Set(user?.favoriteGenres || []);
      for (const b of pastBookings) {
        for (const g of b.eventId?.genres || []) {
          preferredGenresSet.add(g);
        }
      }

      const followedVenues = user?.favoriteVenues || [];
      let followedEventIds = [];
      if (followedVenues.length > 0) {
        followedEventIds = await Show.distinct('eventId', {
          venueId: { $in: followedVenues },
          startTime: { $gte: new Date() },
          isCancelled: { $ne: true },
        });
      }

      const ranked = scoreRecommendedEvents({
        events,
        preferredGenres: Array.from(preferredGenresSet),
        followedEventIds,
      });

      return {
        events: ranked.slice(0, 10),
        preferredGenres: Array.from(preferredGenresSet),
        followedVenueCount: followedVenues.length,
      };
    },
  });

  return data;
}
