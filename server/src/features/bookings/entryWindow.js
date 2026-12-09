import mongoose from 'mongoose';
import { Show } from '../events/show.model.js';
import { Booking } from './booking.model.js';

export const PRE_SHOW_SCAN_MINUTES = 30;
const DEFAULT_DURATION_MINUTES = 120;

/**
 * Compute entry scan opening (30 min before start) and closing (show half-time) boundaries.
 */
export function getShowScanWindow(startTime, durationMinutes = DEFAULT_DURATION_MINUTES) {
  const startMs = new Date(startTime).getTime();
  const durationMs = (Number(durationMinutes) || DEFAULT_DURATION_MINUTES) * 60 * 1000;
  const scanOpenAt = new Date(startMs - PRE_SHOW_SCAN_MINUTES * 60 * 1000);
  const halfTimeAt = new Date(startMs + durationMs / 2);
  return { scanOpenAt, halfTimeAt };
}

/**
 * Evaluate whether ticket entry scanning is too early, open, or past half-time (missed).
 */
export function evaluateEntryWindow(
  startTime,
  durationMinutes = DEFAULT_DURATION_MINUTES,
  now = new Date()
) {
  const { scanOpenAt, halfTimeAt } = getShowScanWindow(startTime, durationMinutes);
  const nowMs = now.getTime();

  if (nowMs < scanOpenAt.getTime()) {
    return { state: 'too_early', scanOpenAt, halfTimeAt };
  }
  if (nowMs > halfTimeAt.getTime()) {
    return { state: 'missed', scanOpenAt, halfTimeAt };
  }
  return { state: 'open', scanOpenAt, halfTimeAt };
}

/**
 * Transition any unscanned paid bookings whose show has passed half-time to 'missed'.
 */
export async function syncMissedBookingsForExpiredHalftime(now = new Date()) {
  if (mongoose.connection.readyState !== 1) return 0;

  const pendingBookings = await Booking.find({
    paymentStatus: 'paid',
    $or: [{ entryStatus: 'pending' }, { entryStatus: { $exists: false } }],
  })
    .populate('showId', 'startTime')
    .populate('eventId', 'durationMinutes')
    .select('_id showId eventId entryStatus')
    .lean();

  const missedBookingIds = [];
  for (const booking of pendingBookings) {
    if (!booking.showId?.startTime) continue;
    const { halfTimeAt } = getShowScanWindow(
      booking.showId.startTime,
      booking.eventId?.durationMinutes
    );
    if (now.getTime() > halfTimeAt.getTime()) {
      missedBookingIds.push(booking._id);
    }
  }

  if (missedBookingIds.length === 0) return 0;

  const result = await Booking.updateMany(
    { _id: { $in: missedBookingIds } },
    { $set: { entryStatus: 'missed' } }
  );

  return result.modifiedCount || 0;
}

/**
 * Resolve effective entryStatus lazily for a booking (marking missed if past half-time).
 */
export function resolveEffectiveEntryStatus(booking, now = new Date()) {
  if (booking.paymentStatus === 'refunded') return 'cancelled';
  if (booking.entryStatus === 'checked_in') return 'checked_in';
  if (booking.entryStatus === 'partially_checked_in') return 'partially_checked_in';
  if (booking.entryStatus === 'missed') return 'missed';

  if (booking.showId?.startTime) {
    const { halfTimeAt } = getShowScanWindow(
      booking.showId.startTime,
      booking.eventId?.durationMinutes
    );
    if (now.getTime() > halfTimeAt.getTime()) {
      return 'missed';
    }
  }
  return 'pending';
}

// Keep Show import referenced cleanly for callers or future show-level queries
export { Show };
