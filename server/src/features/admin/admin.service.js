import crypto from 'node:crypto';
import { getRedisStatus, redisClient } from '../../config/redis.js';
import { AppError } from '../../middlewares/errorHandler.js';
import { Booking } from '../bookings/booking.model.js';
import {
  resolveEffectiveEntryStatus,
  syncMissedBookingsForExpiredHalftime,
} from '../bookings/entryWindow.js';
import { User } from '../auth/auth.model.js';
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
  await staff.save();
  return { id: staff._id.toString(), name: staff.name };
}

export async function updateStaffAccountStatus(staffId, isActive) {
  return updateStaffAccount(staffId, { isActive });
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
    entryStatus: 'checked_in',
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
    const seatsCount = b.seats?.length || 0;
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
