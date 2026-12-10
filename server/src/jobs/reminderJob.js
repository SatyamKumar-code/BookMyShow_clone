import mongoose from 'mongoose';
import { recordJobRun } from '../config/metrics.js';
import { Booking } from '../features/bookings/booking.model.js';
import { Show } from '../features/events/show.model.js';
import { createInAppNotification } from '../features/notifications/notification.model.js';
import { sendShowReminderEmail } from '../services/email.service.js';

const REMINDER_INTERVAL_MS = 5 * 60 * 1000;
const INITIAL_DELAY_MS = 15 * 1000;

export function getTwoHourReminderBounds(now = new Date()) {
  const windowStart = new Date(now);
  const windowEnd = new Date(windowStart.getTime() + 2 * 60 * 60 * 1000);
  return { windowStart, windowEnd };
}

/**
 * Find confirmed upcoming bookings starting within 2 hours and send atomic one-time reminders.
 */
export async function dispatchUpcomingShowReminders(now = new Date()) {
  if (mongoose.connection.readyState !== 1) return 0;

  const { windowStart, windowEnd } = getTwoHourReminderBounds(now);
  const upcomingShows = await Show.find(
    {
      isCancelled: { $ne: true },
      startTime: { $gt: windowStart, $lte: windowEnd },
    },
    { _id: 1 }
  ).lean();

  if (upcomingShows.length === 0) return 0;

  const showIds = upcomingShows.map((s) => s._id);
  const candidates = await Booking.find({
    showId: { $in: showIds },
    paymentStatus: 'paid',
    entryStatus: 'pending',
    reminderSent: { $ne: true },
  })
    .populate('userId', 'name email')
    .populate('eventId', 'title')
    .populate('venueId', 'name screenName')
    .populate('showId', 'startTime')
    .lean();

  let sentCount = 0;
  for (const b of candidates) {
    const claimed = await Booking.findOneAndUpdate(
      { _id: b._id, reminderSent: { $ne: true } },
      { $set: { reminderSent: true } },
      { new: true }
    );
    if (!claimed) continue;

    sentCount += 1;
    sendShowReminderEmail({
      toEmail: b.userId?.email,
      userName: b.userId?.name,
      booking: b,
    }).catch(() => {});

    createInAppNotification({
      userId: b.userId?._id || b.userId,
      type: 'booking',
      title: 'Show Starts Within 2 Hours!',
      message: `${b.eventId?.title || 'Your show'} at ${b.venueId?.name || 'venue'} starts soon (${b.bookingCode}).`,
      link: `/tickets/${b.bookingCode}`,
    });
  }

  return sentCount;
}

export function startReminderJob() {
  const runSweep = () => {
    dispatchUpcomingShowReminders()
      .then((count) => recordJobRun('showReminders', count))
      .catch((err) => {
        recordJobRun('showReminders', 0, err.message);
        console.error('[ShowReminderJob] Sweep failed:', err.message);
      });
  };

  const initialTimer = setTimeout(runSweep, INITIAL_DELAY_MS);
  const intervalTimer = setInterval(runSweep, REMINDER_INTERVAL_MS);
  initialTimer.unref?.();
  intervalTimer.unref?.();

  return () => {
    clearTimeout(initialTimer);
    clearInterval(intervalTimer);
  };
}
