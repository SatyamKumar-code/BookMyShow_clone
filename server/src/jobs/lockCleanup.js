import mongoose from 'mongoose';
import { invalidateShowRelatedCaches } from '../config/cache.js';
import { recordJobRun } from '../config/metrics.js';
import { Show } from '../features/events/show.model.js';
import { emitSeatUnlocked } from '../features/bookings/bookings.socket.js';
import { syncMissedBookingsForExpiredHalftime } from '../features/bookings/entryWindow.js';
import { cleanupExpiredPendingOrders } from '../features/bookings/bookings.service.js';

const CLEANUP_INTERVAL_MS = 30_000;

/**
 * Sweep shows for expired seat locks and broadcast seat:unlocked events.
 */
export async function releaseExpiredSeatLocks(io) {
  if (mongoose.connection.readyState !== 1) return;

  const now = new Date();
  let totalReleased = 0;
  const showsWithExpired = await Show.find(
    {
      seats: {
        $elemMatch: {
          status: 'locked',
          lockExpiresAt: { $lt: now },
        },
      },
    },
    { _id: 1, seats: 1 }
  ).lean();

  for (const show of showsWithExpired) {
    const expiredSeatIds = show.seats
      .filter((s) => s.status === 'locked' && s.lockExpiresAt && new Date(s.lockExpiresAt) < now)
      .map((s) => s.seatId);

    if (expiredSeatIds.length === 0) continue;

    await Show.updateOne(
      { _id: show._id },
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
            'expired.seatId': { $in: expiredSeatIds },
            'expired.status': 'locked',
            'expired.lockExpiresAt': { $lt: now },
          },
        ],
      }
    );

    totalReleased += expiredSeatIds.length;
    await invalidateShowRelatedCaches({ showId: show._id.toString() });
    emitSeatUnlocked(io, show._id.toString(), { seatIds: expiredSeatIds });
  }

  const gaPullResult = await Show.updateMany(
    {
      seatingMode: 'general_admission',
      gaLocks: { $elemMatch: { lockExpiresAt: { $lt: now } } },
    },
    { $pull: { gaLocks: { lockExpiresAt: { $lt: now } } } }
  );
  if ((gaPullResult.modifiedCount || 0) > 0) {
    await invalidateShowRelatedCaches();
  }

  return totalReleased;
}

export function startLockCleanupJob(io) {
  const timer = setInterval(() => {
    releaseExpiredSeatLocks(io)
      .then((count) => recordJobRun('lockCleanup', count || 0))
      .catch((err) => {
        recordJobRun('lockCleanup', 0, err.message);
        console.error('[LockCleanup] Sweep failed:', err.message);
      });
    syncMissedBookingsForExpiredHalftime()
      .then((count) => recordJobRun('missedShowSync', count || 0))
      .catch((err) => {
        recordJobRun('missedShowSync', 0, err.message);
        console.error('[MissedShowSync] Sweep failed:', err.message);
      });
    cleanupExpiredPendingOrders()
      .then((count) => recordJobRun('pendingOrderSweeper', count || 0))
      .catch((err) => {
        recordJobRun('pendingOrderSweeper', 0, err.message);
        console.error('[PendingOrderSweeper] Sweep failed:', err.message);
      });
  }, CLEANUP_INTERVAL_MS);

  timer.unref();
  return timer;
}
