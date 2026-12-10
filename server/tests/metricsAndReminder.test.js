import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

process.env.MONGO_URI ??= 'mongodb://127.0.0.1:27017/bookmyshow_test';
process.env.REDIS_URL ??= 'redis://127.0.0.1:6379';
process.env.JWT_SECRET ??= 'unit_test_secret_key_for_bookmyshow';
process.env.CLIENT_URL ??= 'http://localhost:5173';

const {
  computeCacheHitRatePercent,
  getMetricsSnapshot,
  recordCacheEvent,
  recordJobRun,
} = await import('../src/config/metrics.js');
const { getTwoHourReminderBounds } = await import('../src/jobs/reminderJob.js');
const { getAdminSystemHealth } = await import('../src/features/admin/admin.service.js');

describe('Observability Metrics & Cache Hit Rate', () => {
  it('computes cache hit rate percentage cleanly including zero-division guard', () => {
    assert.equal(computeCacheHitRatePercent(0, 0), 0);
    assert.equal(computeCacheHitRatePercent(3, 1), 75);
    assert.equal(computeCacheHitRatePercent(2, 1), 66.7);
  });

  it('tracks cache events and job run heartbeats inside metrics snapshot', () => {
    const before = getMetricsSnapshot();
    recordCacheEvent(true);
    recordCacheEvent(false);
    recordJobRun('showReminders', 4, null);

    const after = getMetricsSnapshot();
    assert.equal(after.cache.hits, before.cache.hits + 1);
    assert.equal(after.cache.misses, before.cache.misses + 1);
    assert.equal(after.jobs.showReminders.runs, before.jobs.showReminders.runs + 1);
    assert.equal(after.jobs.showReminders.lastProcessedCount, 4);
    assert.equal(after.jobs.showReminders.lastError, null);
    assert.ok(after.jobs.showReminders.lastRunAt);
    assert.ok(after.memoryRssMb > 0);
  });
});

describe('Two-Hour Reminder Window & System Health', () => {
  it('computes exact 2-hour forward lookup window for upcoming shows', () => {
    const base = new Date('2026-12-10T10:00:00.000Z');
    const { windowStart, windowEnd } = getTwoHourReminderBounds(base);
    assert.equal(windowStart.getTime(), base.getTime());
    assert.equal(windowEnd.getTime() - windowStart.getTime(), 2 * 60 * 60 * 1000);
  });

  it('counts active show rooms and connected socket clients safely in getAdminSystemHealth', async () => {
    const mockIo = {
      engine: { clientsCount: 7 },
      sockets: {
        adapter: {
          rooms: new Map([
            ['show:abc', new Set(['s1', 's2'])],
            ['show:xyz', new Set(['s3'])],
            ['socket-id-private', new Set(['s1'])],
          ]),
        },
      },
    };

    const health = await getAdminSystemHealth({ io: mockIo });
    assert.equal(health.realtime.connectedClients, 7);
    assert.equal(health.realtime.activeShowRooms, 2);
    assert.ok(['connected', 'disconnected', 'connecting', 'disconnecting', 'unknown'].includes(health.databases.mongo.status));
    assert.equal(health.databases.redis.latencyMs, null);
  });
});
