import mongoose from 'mongoose';
import { AppError } from '../../middlewares/errorHandler.js';
import { Booking } from '../bookings/booking.model.js';
import { evaluateEntryWindow } from '../bookings/entryWindow.js';
import { compareHmacSignatures, verifyAndParseQrInput } from '../bookings/qrSecurity.js';
import { Show } from '../events/show.model.js';

function resolveDayRange(dateStr) {
  const now = new Date();
  let year = now.getFullYear();
  let month = now.getMonth();
  let day = now.getDate();

  if (dateStr && /^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    const [y, m, d] = dateStr.split('-').map(Number);
    if (y >= 2000 && m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      year = y;
      month = m - 1;
      day = d;
    }
  }

  const start = new Date(year, month, day, 0, 0, 0, 0);
  const end = new Date(year, month, day + 1, 0, 0, 0, 0);
  const label = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  return { start, end, label };
}

/**
 * Extract bookingCode from either plain code ("BMS-2026-...") or scanned QR JSON string.
 */
export function parseBookingCodeFromQr(qrInput) {
  return verifyAndParseQrInput(qrInput).bookingCode;
}

function formatTicketSnapshot(booking) {
  const allSeats = (booking.seats || []).map((s) => s.seatId);
  const checkedInSeats =
    booking.checkedInSeats?.length > 0
      ? booking.checkedInSeats
      : booking.entryStatus === 'checked_in'
        ? allSeats
        : [];
  const checkedSet = new Set(checkedInSeats);
  const remainingSeats = allSeats.filter((s) => !checkedSet.has(s));

  return {
    bookingCode: booking.bookingCode,
    customerName: booking.userId?.name || 'Customer',
    customerEmail: booking.userId?.email || '',
    eventTitle: booking.eventId?.title || 'Event',
    durationMinutes: booking.eventId?.durationMinutes || 120,
    venueName: booking.venueId?.name || 'Venue',
    screenName: booking.venueId?.screenName || '',
    city: booking.venueId?.city || '',
    showStartTime: booking.showId?.startTime || null,
    format: booking.showId?.format || '',
    language: booking.showId?.language || '',
    seats: allSeats,
    checkedInSeats,
    remainingSeats,
    paymentStatus: booking.paymentStatus,
    entryStatus: booking.entryStatus || 'pending',
    scannedAt: booking.scannedAt || null,
    scannedByName: booking.scannedBy?.name || null,
  };
}

/**
 * Enforce strict venue isolation for Staff accounts (Admins remain unrestricted).
 */
export function checkStaffVenueAccess(scannerUser, ticketVenue) {
  if (scannerUser?.role !== 'staff') {
    return { allowed: true };
  }

  if (!scannerUser.assignedVenueId) {
    return {
      allowed: false,
      code: 'NO_VENUE_ASSIGNED',
      message:
        'Your Staff account does not have an assigned Venue yet. Contact Admin to assign a venue.',
    };
  }

  const ticketVenueId = ticketVenue?._id?.toString() || ticketVenue?.toString() || '';
  if (ticketVenueId !== scannerUser.assignedVenueId.toString()) {
    const staffVenueLabel = scannerUser.assignedVenue
      ? `${scannerUser.assignedVenue.name} (${scannerUser.assignedVenue.city})`
      : 'your assigned venue';
    const ticketVenueLabel = ticketVenue?.name
      ? `${ticketVenue.name}${ticketVenue.city ? ` (${ticketVenue.city})` : ''}`
      : 'another venue';

    return {
      allowed: false,
      code: 'WRONG_VENUE',
      message: `Wrong Venue: This ticket is for ${ticketVenueLabel}, but your gate access is restricted to ${staffVenueLabel}.`,
    };
  }

  return { allowed: true };
}

/**
 * Validate a scanned QR ticket atomically with venue guard + 30-min/half-time window guards.
 */
export async function scanAndValidateTicket({
  qrPayload,
  scannerUser,
  seatsToCheckIn = null,
  previewOnly = false,
  now = new Date(),
}) {
  const parsedQr = verifyAndParseQrInput(qrPayload);
  const { bookingCode } = parsedQr;

  const booking = await Booking.findOne({ bookingCode })
    .populate('userId', 'name email')
    .populate('eventId', 'title durationMinutes category')
    .populate('venueId', 'name city screenName')
    .populate('showId', 'startTime format language')
    .populate('scannedBy', 'name role')
    .lean();

  if (!booking) {
    return {
      valid: false,
      code: 'NOT_FOUND',
      message: `Invalid ticket: Booking "${bookingCode}" does not exist.`,
      ticket: null,
    };
  }

  const snapshot = formatTicketSnapshot(booking);

  if (
    parsedQr.forged ||
    (parsedQr.isJson && booking.qrSignature && !parsedQr.hasSignature) ||
    (parsedQr.isJson &&
      booking.qrSignature &&
      parsedQr.hasSignature &&
      !compareHmacSignatures(booking.qrSignature, parsedQr.providedSig))
  ) {
    return {
      valid: false,
      code: 'FORGED_QR',
      message:
        'Security Alert: Invalid or tampered QR signature detected. Do not grant gate entry.',
      ticket: snapshot,
    };
  }

  const venueAccess = checkStaffVenueAccess(scannerUser, booking.venueId);
  if (!venueAccess.allowed) {
    return {
      valid: false,
      code: venueAccess.code,
      message: venueAccess.message,
      ticket: snapshot,
    };
  }

  if (booking.paymentStatus === 'refunded') {
    return {
      valid: false,
      code: 'CANCELLED',
      message: 'Invalid ticket: This booking was cancelled and refunded.',
      ticket: snapshot,
    };
  }

  if (booking.paymentStatus !== 'paid') {
    return {
      valid: false,
      code: 'UNPAID',
      message: 'Invalid ticket: Payment has not been completed.',
      ticket: snapshot,
    };
  }

  if (booking.entryStatus === 'checked_in') {
    return {
      valid: false,
      code: 'ALREADY_SCANNED',
      message: `Invalid: Ticket already scanned at ${new Date(
        booking.scannedAt
      ).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}${
        booking.scannedBy?.name ? ` by ${booking.scannedBy.name}` : ''
      }.`,
      ticket: snapshot,
    };
  }

  if (!booking.showId?.startTime) {
    return {
      valid: false,
      code: 'INVALID_SHOW',
      message: 'Show schedule missing for this ticket.',
      ticket: snapshot,
    };
  }

  const windowCheck = evaluateEntryWindow(
    booking.showId.startTime,
    booking.eventId?.durationMinutes,
    now
  );

  if (windowCheck.state === 'too_early') {
    const opensLabel = windowCheck.scanOpenAt.toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
    });
    return {
      valid: false,
      code: 'TOO_EARLY',
      message: `Too early to scan. Gate entry opens 30 minutes before showtime (at ${opensLabel}).`,
      window: {
        scanOpenAt: windowCheck.scanOpenAt,
        halfTimeAt: windowCheck.halfTimeAt,
      },
      ticket: snapshot,
    };
  }

  if (windowCheck.state === 'missed') {
    await Booking.updateOne(
      { _id: booking._id, $or: [{ entryStatus: 'pending' }, { entryStatus: { $exists: false } }] },
      { $set: { entryStatus: 'missed' } }
    );

    return {
      valid: false,
      code: 'MISSED_SHOW',
      message: 'Entry closed after show half-time. Ticket automatically marked as Missed Show.',
      window: {
        scanOpenAt: windowCheck.scanOpenAt,
        halfTimeAt: windowCheck.halfTimeAt,
      },
      ticket: { ...snapshot, entryStatus: 'missed' },
    };
  }

  // Support partial group check-in vs full group check-in
  const allSeats = snapshot.seats;
  const remainingSeats = snapshot.remainingSeats;
  let targetSeats = remainingSeats;

  if (Array.isArray(seatsToCheckIn) && seatsToCheckIn.length > 0) {
    const requested = [...new Set(seatsToCheckIn.map((s) => String(s).trim().toUpperCase()).filter(Boolean))];
    const invalidRequested = requested.filter((s) => !allSeats.includes(s));
    if (invalidRequested.length > 0) {
      return {
        valid: false,
        code: 'INVALID_SEATS',
        message: `Seat(s) ${invalidRequested.join(', ')} do not belong to booking ${bookingCode}.`,
        ticket: snapshot,
      };
    }

    const alreadyUsed = requested.filter((s) => !remainingSeats.includes(s));
    if (alreadyUsed.length > 0) {
      return {
        valid: false,
        code: 'ALREADY_SCANNED',
        message: `Seat(s) ${alreadyUsed.join(', ')} are already checked in.`,
        ticket: snapshot,
      };
    }
    targetSeats = requested;
  }

  if (previewOnly) {
    return {
      valid: true,
      code: 'READY_FOR_PARTIAL',
      previewOnly: true,
      message: `Ticket verified! ${remainingSeats.length} seat(s) awaiting entry (${remainingSeats.join(', ')}). Select seats to check in.`,
      window: {
        scanOpenAt: windowCheck.scanOpenAt,
        halfTimeAt: windowCheck.halfTimeAt,
      },
      ticket: snapshot,
    };
  }

  const nextCheckedIn = [...new Set([...snapshot.checkedInSeats, ...targetSeats])];
  const nextEntryStatus =
    nextCheckedIn.length >= allSeats.length ? 'checked_in' : 'partially_checked_in';

  // Atomic check-in so concurrent scans at two gates cannot double check-in any seat
  const updated = await Booking.findOneAndUpdate(
    {
      _id: booking._id,
      paymentStatus: 'paid',
      checkedInSeats: { $nin: targetSeats },
      $or: [
        { entryStatus: { $in: ['pending', 'partially_checked_in'] } },
        { entryStatus: { $exists: false } },
      ],
    },
    {
      $set: {
        entryStatus: nextEntryStatus,
        scannedAt: now,
        scannedBy: new mongoose.Types.ObjectId(scannerUser.id),
        scannedGateLabel:
          scannerUser.role === 'admin'
            ? 'Admin Studio'
            : scannerUser.gateLabel || 'Main Gate',
        scannedVenueName: booking.venueId?.name || '',
      },
      $addToSet: {
        checkedInSeats: { $each: targetSeats },
      },
    },
    { new: true }
  )
    .populate('userId', 'name email')
    .populate('eventId', 'title durationMinutes category')
    .populate('venueId', 'name city screenName')
    .populate('showId', 'startTime format language')
    .populate('scannedBy', 'name role')
    .lean();

  if (!updated) {
    return {
      valid: false,
      code: 'ALREADY_SCANNED',
      message: 'Invalid: Selected seat(s) were just scanned at another gate.',
      ticket: snapshot,
    };
  }

  const updatedSnapshot = formatTicketSnapshot(updated);

  return {
    valid: true,
    code: nextEntryStatus === 'checked_in' ? 'VALID_ENTRY' : 'PARTIAL_ENTRY',
    message:
      nextEntryStatus === 'checked_in'
        ? `Valid Ticket — Full entry granted (${targetSeats.join(', ')})!`
        : `Partial Group Entry Granted for ${targetSeats.join(', ')} (${updatedSnapshot.remainingSeats.length} seat(s) still remaining: ${updatedSnapshot.remainingSeats.join(', ')}).`,
    window: {
      scanOpenAt: windowCheck.scanOpenAt,
      halfTimeAt: windowCheck.halfTimeAt,
    },
    ticket: updatedSnapshot,
  };
}

/**
 * Return personal scan count & recent scan log for the logged-in staff/admin.
 */
export async function getMyScans({ user, userId, date }) {
  const effectiveUserId = user?.id || userId;
  const { start, end, label } = resolveDayRange(date);
  const scannerObjectId = new mongoose.Types.ObjectId(effectiveUserId);

  const scanFilter = {
    scannedBy: scannerObjectId,
    entryStatus: { $in: ['checked_in', 'partially_checked_in'] },
    scannedAt: { $gte: start, $lt: end },
  };
  const totalFilter = {
    scannedBy: scannerObjectId,
    entryStatus: { $in: ['checked_in', 'partially_checked_in'] },
  };

  // Staff only sees scans matching their assigned venue
  if (user?.role === 'staff' && user.assignedVenueId) {
    scanFilter.venueId = user.assignedVenueId;
    totalFilter.venueId = user.assignedVenueId;
  }

  const [todayScans, totalScansCount] = await Promise.all([
    Booking.find(scanFilter)
      .populate('userId', 'name')
      .populate('eventId', 'title')
      .populate('venueId', 'name screenName')
      .populate('showId', 'startTime')
      .sort({ scannedAt: -1 })
      .limit(100)
      .lean(),
    Booking.countDocuments(totalFilter),
  ]);

  const todayTicketsCount = todayScans.reduce(
    (sum, b) => sum + (b.checkedInSeats?.length > 0 ? b.checkedInSeats.length : b.seats?.length || 0),
    0
  );

  return {
    date: label,
    assignedVenue: user?.assignedVenue || null,
    gateLabel: user?.gateLabel || null,
    todayBookingsScanned: todayScans.length,
    todayTicketsCheckedIn: todayTicketsCount,
    totalAllTimeBookingsScanned: totalScansCount,
    scans: todayScans.map((b) => ({
      bookingCode: b.bookingCode,
      customerName: b.userId?.name || 'Customer',
      eventTitle: b.eventId?.title || 'Event',
      venueName: b.scannedVenueName || b.venueId?.name || '',
      screenName: b.venueId?.screenName || '',
      gateLabel: b.scannedGateLabel || '',
      showStartTime: b.showId?.startTime || null,
      seats: (b.seats || []).map((s) => s.seatId),
      scannedAt: b.scannedAt,
    })),
  };
}

/**
 * Pure helper to group upcoming 7-day shows by YYYY-MM-DD with day-wise booked counts.
 */
export function groupUpcomingShowsByDay(shows) {
  const dayMap = new Map();

  for (const show of shows) {
    const start = new Date(show.startTime);
    const dateKey = `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(
      2,
      '0'
    )}-${String(start.getDate()).padStart(2, '0')}`;

    const bookedTickets = (show.seats || []).filter((s) => s.status === 'booked').length;
    const totalSeats = (show.seats || []).length;

    if (!dayMap.has(dateKey)) {
      dayMap.set(dateKey, {
        date: dateKey,
        totalBookedTickets: 0,
        totalCapacity: 0,
        shows: [],
      });
    }

    const dayBucket = dayMap.get(dateKey);
    dayBucket.totalBookedTickets += bookedTickets;
    dayBucket.totalCapacity += totalSeats;
    dayBucket.shows.push({
      _id: show._id,
      eventTitle: show.eventId?.title || 'Event',
      category: show.eventId?.category || 'Movie',
      venueName: show.venueId?.name || 'Venue',
      screenName: show.venueId?.screenName || '',
      city: show.city,
      startTime: show.startTime,
      format: show.format,
      language: show.language,
      bookedTickets,
      totalSeats,
    });
  }

  return Array.from(dayMap.values()).sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * Return read-only 7-day upcoming schedule strictly scoped to assignedVenueId for Staff.
 */
export async function getUpcomingSevenDaysSchedule({ user, venueId, now = new Date() } = {}) {
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
  const sevenDaysEnd = new Date(startOfToday);
  sevenDaysEnd.setDate(sevenDaysEnd.getDate() + 7);

  if (user?.role === 'staff' && !user.assignedVenueId) {
    return {
      rangeStart: startOfToday,
      rangeEnd: sevenDaysEnd,
      assignedVenue: null,
      gateLabel: user.gateLabel || null,
      days: [],
    };
  }

  const showQuery = {
    startTime: { $gte: startOfToday, $lt: sevenDaysEnd },
    isCancelled: { $ne: true },
  };

  if (user?.role === 'staff') {
    showQuery.venueId = user.assignedVenueId;
  } else if (venueId && venueId !== 'all') {
    showQuery.venueId = venueId;
  }

  const shows = await Show.find(showQuery)
    .populate('eventId', 'title category')
    .populate('venueId', 'name city screenName')
    .sort({ startTime: 1 })
    .lean();

  const days = groupUpcomingShowsByDay(shows);

  return {
    rangeStart: startOfToday,
    rangeEnd: sevenDaysEnd,
    assignedVenue: user?.assignedVenue || null,
    gateLabel: user?.gateLabel || null,
    days,
  };
}
