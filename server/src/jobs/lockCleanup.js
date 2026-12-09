import mongoose from 'mongoose';
import { Show } from '../features/events/show.model.js';
import { emitSeatUnlocked } from '../features/bookings/bookings.socket.js';
import { syncMissedBookingsForExpiredHalftime } from '../features/bookings/entryWindow.js';

const CLEANUP_INTERVAL_MS = 30_000;

/**
 * Sweep shows for expired seat locks and broadcast seat:unlocked events.
 */
export async function releaseExpiredSeatLocks(io) {
  if (mongoose.connection.readyState !== 1) return;

  const now = new Date();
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

    emitSeatUnlocked(io, show._id.toString(), { seatIds: expiredSeatIds });
  }
}

export function startLockCleanupJob(io) {
  const timer = setInterval(() => {
    releaseExpiredSeatLocks(io).catch((err) => {
      console.error('[LockCleanup] Sweep failed:', err.message);
    });
    syncMissedBookingsForExpiredHalftime().catch((err) => {
      console.error('[MissedShowSync] Sweep failed:', err.message);
    });
  }, CLEANUP_INTERVAL_MS);

  timer.unref();
  return timer;
}
