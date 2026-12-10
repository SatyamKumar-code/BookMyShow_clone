import { describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { Readable, Writable } from 'node:stream';
import jwt from 'jsonwebtoken';

process.env.NODE_ENV = 'test';
process.env.MONGO_URI ??= 'mongodb://127.0.0.1:27017/bookmyshow_test';
process.env.REDIS_URL ??= 'redis://127.0.0.1:6379';
process.env.JWT_SECRET ??= 'unit_test_secret_key_for_bookmyshow';
process.env.CLIENT_URL ??= 'http://localhost:5173';
process.env.INSTANCE_ID ??= 'test-node-1';

const { createApp } = await import('../src/app.js');
const { redisClient } = await import('../src/config/redis.js');
const {
  computeJitteredTtl,
  getOrSetCache,
  setCacheValue,
} = await import('../src/config/cache.js');
const { User } = await import('../src/features/auth/auth.model.js');
const { AUTH_COOKIE_NAME } = await import('../src/features/auth/auth.service.js');
const { createIdempotencyMiddleware } = await import('../src/middlewares/idempotency.js');
const { Booking } = await import('../src/features/bookings/booking.model.js');
const { errorHandler } = await import('../src/middlewares/errorHandler.js');
const {
  MAX_ACTIVE_LOCKS_PER_USER,
  checkTransferOrResaleEligibility,
  computeFaceValueResaleAmount,
  evaluateMultiShowLockQuota,
} = await import('../src/features/bookings/bookings.service.js');
const {
  compareHmacSignatures,
  signQrPayload,
  verifyAndParseQrInput,
} = await import('../src/features/bookings/qrSecurity.js');
const {
  calculateGaSelectionSummary,
  computeZoneAvailability,
  normalizeGaZonesConfig,
} = await import('../src/features/bookings/gaZones.js');
const {
  buildConcessionOrderItems,
  isConcessionOrderAllowed,
} = await import('../src/features/bookings/concessions.service.js');
const { extractShowFormatLanguageOptions } = await import(
  '../src/features/events/events.service.js'
);
const { scanAndValidateTicket } = await import('../src/features/staff/staff.service.js');

function dispatchExpress(app, { method = 'GET', url = '/', headers = {}, body = null } = {}) {
  return new Promise((resolve, reject) => {
    const rawBody = body ? JSON.stringify(body) : '';
    const req = Readable.from(rawBody ? [Buffer.from(rawBody, 'utf8')] : []);

    req.method = method;
    req.url = url;
    req.originalUrl = url;
    req.headers = {
      host: 'localhost:5000',
      ...(rawBody
        ? {
            'content-type': 'application/json',
            'content-length': String(Buffer.byteLength(rawBody)),
          }
        : {}),
      ...Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v])),
    };
    req.connection = { remoteAddress: '127.0.0.1' };
    req.socket = { remoteAddress: '127.0.0.1' };
    req.httpVersion = '1.1';
    req.httpVersionMajor = 1;
    req.httpVersionMinor = 1;

    const resHeaders = {};
    const chunks = [];
    const res = new Writable({
      write(chunk, _encoding, callback) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
        callback();
      },
    });

    res.statusCode = 200;
    res.statusMessage = 'OK';
    res.headersSent = false;
    res.locals = {};
    res.setHeader = (name, value) => {
      resHeaders[name.toLowerCase()] = value;
    };
    res.getHeader = (name) => resHeaders[name.toLowerCase()];
    res.getHeaders = () => ({ ...resHeaders });
    res.hasHeader = (name) => Boolean(resHeaders[name.toLowerCase()]);
    res.removeHeader = (name) => {
      delete resHeaders[name.toLowerCase()];
    };
    res.writeHead = (code, hdrs = {}) => {
      res.statusCode = code;
      for (const [k, v] of Object.entries(hdrs)) {
        resHeaders[k.toLowerCase()] = v;
      }
      res.headersSent = true;
      return res;
    };

    const originalEnd = res.end.bind(res);
    res.end = (chunk, encoding, cb) => {
      res.headersSent = true;
      originalEnd(chunk, encoding, cb);
      const text = Buffer.concat(chunks).toString('utf8');
      let json = null;
      try {
        json = text ? JSON.parse(text) : null;
      } catch {
        json = null;
      }
      resolve({ status: res.statusCode, headers: resHeaders, text, json });
    };

    app(req, res, (err) => {
      if (err) reject(err);
    });
  });
}

function makeFakeUserQuery(userDoc) {
  return {
    populate() {
      return Promise.resolve(userDoc);
    },
    select() {
      return {
        lean() {
          return Promise.resolve(userDoc);
        },
      };
    },
  };
}

function signCookie({ userId, role = 'user', ver = 0 }) {
  const token = jwt.sign({ sub: userId, role, ver }, process.env.JWT_SECRET, { expiresIn: '1h' });
  return `${AUTH_COOKIE_NAME}=${token}`;
}

describe('Checkout Idempotency Guard & Multi-Show Anti-Scalper Quota (Phase 55)', () => {
  it('caches 2xx responses by X-Idempotency-Key and replays without re-executing handler', async () => {
    const testApp = express();
    testApp.use(express.json());
    testApp.use((req, _res, next) => {
      req.user = { id: 'cust1' };
      next();
    });

    const memoryStore = new Map();
    let invocations = 0;
    testApp.post(
      '/pay',
      createIdempotencyMiddleware({ scope: 'test-pay', memoryStore, useRedis: false }),
      (req, res) => {
        if (req.body?.shouldFail) {
          return res.status(400).json({ error: 'Promo invalid' });
        }
        invocations += 1;
        return res.status(201).json({ orderId: `ORD-${invocations}`, count: invocations });
      }
    );
    testApp.use(errorHandler);

    // Malformed idempotency key -> 400
    const badRes = await dispatchExpress(testApp, {
      method: 'POST',
      url: '/pay',
      headers: { 'x-idempotency-key': 'bad key with spaces!' },
      body: {},
    });
    assert.equal(badRes.status, 400);

    // First failed attempt (400) releases key so subsequent corrected retry runs cleanly
    const failedTry = await dispatchExpress(testApp, {
      method: 'POST',
      url: '/pay',
      headers: { 'x-idempotency-key': 'retry-key-001' },
      body: { shouldFail: true },
    });
    assert.equal(failedTry.status, 400);
    assert.equal(invocations, 0);

    // First successful call runs handler
    const first = await dispatchExpress(testApp, {
      method: 'POST',
      url: '/pay',
      headers: { 'x-idempotency-key': 'retry-key-001' },
      body: { shouldFail: false },
    });
    assert.equal(first.status, 201);
    assert.equal(first.json.count, 1);
    assert.equal(first.headers['x-idempotency-replay'], undefined);

    // Duplicate retry replays cached response & never calls handler again
    const replay = await dispatchExpress(testApp, {
      method: 'POST',
      url: '/pay',
      headers: { 'x-idempotency-key': 'retry-key-001' },
      body: { shouldFail: false },
    });
    assert.equal(replay.status, 201);
    assert.equal(replay.json.count, 1);
    assert.equal(replay.headers['x-idempotency-replay'], 'true');
    assert.equal(invocations, 1);
  });

  it('enforces MAX_ACTIVE_LOCKS_PER_USER across concurrent showtimes', () => {
    assert.equal(MAX_ACTIVE_LOCKS_PER_USER, 10);
    const ok = evaluateMultiShowLockQuota({ otherActiveLocksCount: 7, requestedCount: 3 });
    assert.equal(ok.allowed, true);
    assert.equal(ok.remainingQuota, 3);

    const blocked = evaluateMultiShowLockQuota({ otherActiveLocksCount: 8, requestedCount: 3 });
    assert.equal(blocked.allowed, false);
    assert.equal(blocked.totalHeld, 11);
  });
});

describe('Per-Show Language/Format Aggregation & Coming Soon Alert RBAC (Phase 56)', () => {
  const app = createApp();

  it('extracts distinct languages, formats, and combo counts across upcoming shows', () => {
    const result = extractShowFormatLanguageOptions([
      { language: 'Hindi', format: '2D' },
      { language: 'Hindi', format: '2D' },
      { language: 'English', format: 'IMAX 3D' },
      { language: 'Hindi', format: '4DX' },
    ]);

    assert.deepEqual(result.availableLanguages, ['Hindi', 'English']);
    assert.deepEqual(result.availableFormats, ['2D', 'IMAX 3D', '4DX']);
    assert.equal(result.formatLanguageCombos.length, 3);
    assert.equal(
      result.formatLanguageCombos.find((c) => c.language === 'Hindi' && c.format === '2D')?.count,
      2
    );
  });

  it('guards /api/events/:id/notify-release against unauthenticated and Admin/Staff users', async () => {
    assert.equal(
      (await dispatchExpress(app, { method: 'POST', url: '/api/events/ev1/notify-release' })).status,
      401
    );

    const users = {
      a1: {
        _id: 'a1',
        role: 'admin',
        isActive: true,
        tokenVersion: 0,
        toSafeObject: () => ({ id: 'a1', role: 'admin' }),
      },
      s1: {
        _id: 's1',
        role: 'staff',
        isActive: true,
        tokenVersion: 0,
        toSafeObject: () => ({ id: 's1', role: 'staff' }),
      },
    };
    const userMock = mock.method(User, 'findById', (id) => makeFakeUserQuery(users[id]));

    try {
      const adminRes = await dispatchExpress(app, {
        method: 'POST',
        url: '/api/events/ev1/notify-release',
        headers: { cookie: signCookie({ userId: 'a1', role: 'admin' }) },
      });
      assert.equal(adminRes.status, 403);

      const staffRes = await dispatchExpress(app, {
        method: 'POST',
        url: '/api/events/ev1/notify-release',
        headers: { cookie: signCookie({ userId: 's1', role: 'staff' }) },
      });
      assert.equal(staffRes.status, 403);
    } finally {
      userMock.mock.restore();
    }
  });
});

describe('Redis Jittered TTL & Automatic Cache Read/Write Sync', () => {
  it('computes randomized jittered TTL bounds to avoid stampedes', () => {
    for (let i = 0; i < 20; i += 1) {
      const ttl = computeJitteredTtl(120, 30);
      assert.ok(ttl >= 120 && ttl <= 150, `Expected 120..150, got ${ttl}`);
    }
    assert.equal(computeJitteredTtl(60, 0), 60);
  });

  it('reads from Redis on hit, populates with jittered EX on miss, and syncs updates on write', async () => {
    const store = new Map();
    const originalStatusDesc = Object.getOwnPropertyDescriptor(redisClient, 'status');
    Object.defineProperty(redisClient, 'status', {
      configurable: true,
      get: () => 'ready',
    });

    let lastSetTtl = null;
    const getMock = mock.method(redisClient, 'get', async (k) => store.get(k) || null);
    const setMock = mock.method(redisClient, 'set', async (k, val, _ex, ttl) => {
      store.set(k, val);
      lastSetTtl = ttl;
      return 'OK';
    });

    try {
      let dbReads = 0;
      const missRes = await getOrSetCache({
        key: 'bookings:snacks:active',
        ttlSeconds: 300,
        jitterSeconds: 60,
        loader: async () => {
          dbReads += 1;
          return [{ name: 'Nachos', price: 220 }];
        },
      });
      assert.equal(missRes.cacheHit, false);
      assert.equal(dbReads, 1);
      assert.ok(lastSetTtl >= 300 && lastSetTtl <= 360);

      const hitRes = await getOrSetCache({
        key: 'bookings:snacks:active',
        ttlSeconds: 300,
        jitterSeconds: 60,
        loader: async () => {
          dbReads += 1;
          return [{ name: 'ShouldNotReadDb', price: 999 }];
        },
      });
      assert.equal(hitRes.cacheHit, true);
      assert.equal(dbReads, 1);
      assert.equal(hitRes.data[0].name, 'Nachos');

      // DB update triggers automatic Redis write-through sync
      await setCacheValue({
        key: 'bookings:snacks:active',
        value: [{ name: 'Popcorn Combo', price: 320 }],
        ttlSeconds: 300,
        jitterSeconds: 60,
      });

      const refreshedHit = await getOrSetCache({
        key: 'bookings:snacks:active',
        ttlSeconds: 300,
        jitterSeconds: 60,
        loader: async () => [],
      });
      assert.equal(refreshedHit.cacheHit, true);
      assert.equal(refreshedHit.data[0].name, 'Popcorn Combo');
    } finally {
      getMock.mock.restore();
      setMock.mock.restore();
      if (originalStatusDesc) {
        Object.defineProperty(redisClient, 'status', originalStatusDesc);
      } else {
        delete redisClient.status;
      }
    }
  });
});

describe('P2P Ticket Transfer qrNonce Rotation & Face-Value Resale (Phase 57)', () => {
  const app = createApp();

  it('invalidates prior QR signatures when qrNonce is rotated on ticket transfer', () => {
    const showTime = new Date('2026-12-25T18:30:00Z');
    const originalQr = signQrPayload({
      bookingCode: 'BMS-2026-TRN1',
      seats: ['A1', 'A2'],
      showTime,
    });
    const transferredQr = signQrPayload({
      bookingCode: 'BMS-2026-TRN1',
      seats: ['A1', 'A2'],
      showTime,
      qrNonce: '9f8e7d6c5b4a',
    });

    assert.notEqual(originalQr.sig, transferredQr.sig);

    const verifiedTransferred = verifyAndParseQrInput(JSON.stringify(transferredQr));
    assert.equal(verifiedTransferred.forged, false);

    // Screenshot from original sender fails signature comparison against rotated DB qrSignature
    assert.equal(compareHmacSignatures(transferredQr.sig, originalQr.sig), false);
    assert.equal(compareHmacSignatures(transferredQr.sig, transferredQr.sig), true);
  });

  it('enforces >= 2h cutoff, pending status, and 0%-markup face value on resale/transfer', () => {
    const now = new Date('2026-12-10T10:00:00Z');
    const eligibleBooking = {
      paymentStatus: 'paid',
      entryStatus: 'pending',
      resaleStatus: 'none',
      totalAmount: 1180,
      showId: { startTime: new Date('2026-12-10T13:30:00Z') }, // 3.5h out
    };
    assert.equal(checkTransferOrResaleEligibility({ booking: eligibleBooking, now }).eligible, true);
    assert.equal(computeFaceValueResaleAmount(eligibleBooking), 1180);

    const tooClose = {
      ...eligibleBooking,
      showId: { startTime: new Date('2026-12-10T11:15:00Z') }, // 1.25h out
    };
    assert.equal(checkTransferOrResaleEligibility({ booking: tooClose, now }).eligible, false);
  });

  it('blocks Admin/Staff from customer transfer & resale claim routes', async () => {
    assert.equal(
      (await dispatchExpress(app, { method: 'POST', url: '/api/bookings/BMS-1/transfer' })).status,
      401
    );

    const users = {
      a1: {
        _id: 'a1',
        role: 'admin',
        isActive: true,
        tokenVersion: 0,
        toSafeObject: () => ({ id: 'a1', role: 'admin' }),
      },
    };
    const userMock = mock.method(User, 'findById', (id) => makeFakeUserQuery(users[id]));
    try {
      const res = await dispatchExpress(app, {
        method: 'POST',
        url: '/api/bookings/shows/sh1/resale/claim',
        headers: { cookie: signCookie({ userId: 'a1', role: 'admin' }) },
        body: { bookingCode: 'BMS-1' },
      });
      assert.equal(res.status, 403);
    } finally {
      userMock.mock.restore();
    }
  });
});

describe('General Admission Zones & Multi-Headcount Gate Scan (Phase 58)', () => {
  it('normalizes GA zones, subtracts active locks, ignores expired locks, and caps bookings', () => {
    const zones = normalizeGaZonesConfig([
      { name: 'Fan Pit', price: 1999, capacity: 100 },
      { name: 'VIP Lounge', price: 3499, capacity: 20 },
    ]);
    assert.equal(zones[0].zoneId, 'FAN_PIT');
    assert.equal(zones[1].zoneId, 'VIP_LOUNGE');

    const now = new Date('2026-12-10T12:00:00Z');
    const gaLocks = [
      { userId: 'u1', zoneId: 'VIP_LOUNGE', quantity: 15, lockExpiresAt: new Date(now.getTime() + 60_000) },
      { userId: 'u2', zoneId: 'VIP_LOUNGE', quantity: 4, lockExpiresAt: new Date(now.getTime() - 10_000) }, // expired
    ];

    const vipAvail = computeZoneAvailability({
      zone: { ...zones[1], totalCapacity: 20, bookedCount: 2 },
      gaLocks,
      now,
    });
    assert.equal(vipAvail.remainingCapacity, 3); // 20 - 2 booked - 15 active

    const summary = calculateGaSelectionSummary({
      zones: [
        { ...zones[0], totalCapacity: 100, bookedCount: 10 },
        { ...zones[1], totalCapacity: 20, bookedCount: 2 },
      ],
      selections: [
        { zoneId: 'FAN_PIT', quantity: 2 },
        { zoneId: 'VIP_LOUNGE', quantity: 3 },
      ],
      gaLocks,
      now,
    });
    assert.equal(summary.valid, true);
    assert.equal(summary.totalHeadcount, 5);
    assert.equal(summary.subtotal, 2 * 1999 + 3 * 3499);

    const overCap = calculateGaSelectionSummary({
      zones: [{ ...zones[1], totalCapacity: 20, bookedCount: 2 }],
      selections: [{ zoneId: 'VIP_LOUNGE', quantity: 4 }],
      gaLocks,
      now,
    });
    assert.equal(overCap.valid, false);
    assert.match(overCap.reason, /Only 3 spot/);
  });

  it('supports checkInCount partial gate entry for multi-pass GA tickets', async () => {
    const now = new Date('2026-12-10T18:10:00Z');
    const showTime = new Date('2026-12-10T18:30:00Z'); // inside [-30m, +halfTime]
    const bookingDoc = {
      _id: 'b_ga_1',
      bookingCode: 'BMS-GA-001',
      paymentStatus: 'paid',
      entryStatus: 'pending',
      seatingMode: 'general_admission',
      seats: [
        { seatId: 'FAN_PIT#1', tier: 'Fan Pit', price: 1999 },
        { seatId: 'FAN_PIT#2', tier: 'Fan Pit', price: 1999 },
        { seatId: 'FAN_PIT#3', tier: 'Fan Pit', price: 1999 },
        { seatId: 'FAN_PIT#4', tier: 'Fan Pit', price: 1999 },
      ],
      checkedInSeats: [],
      userId: { name: 'Riya', email: 'riya@example.com' },
      eventId: { title: 'Sunburn Arena', durationMinutes: 180 },
      venueId: { _id: 'v_arena', name: 'Jio World Garden', screenName: 'Main Stage', city: 'Mumbai' },
      showId: { startTime: showTime, format: 'Live', language: 'English' },
    };

    const findOneMock = mock.method(Booking, 'findOne', () => ({
      populate() { return this; },
      lean() { return Promise.resolve(bookingDoc); },
    }));
    const findOneAndUpdateMock = mock.method(Booking, 'findOneAndUpdate', () => ({
      populate() { return this; },
      lean() {
        return Promise.resolve({
          ...bookingDoc,
          entryStatus: 'partially_checked_in',
          checkedInSeats: ['FAN_PIT#1', 'FAN_PIT#2'],
          scannedAt: now,
        });
      },
    }));

    try {
      const partialRes = await scanAndValidateTicket({
        qrPayload: 'BMS-GA-001',
        scannerUser: { id: '650000000000000000000001', role: 'admin' },
        checkInCount: 2,
        now,
      });
      assert.equal(partialRes.valid, true);
      assert.equal(partialRes.code, 'PARTIAL_ENTRY');
      assert.deepEqual(partialRes.ticket.checkedInSeats, ['FAN_PIT#1', 'FAN_PIT#2']);
      assert.deepEqual(partialRes.ticket.remainingSeats, ['FAN_PIT#3', 'FAN_PIT#4']);

      const overRes = await scanAndValidateTicket({
        qrPayload: 'BMS-GA-001',
        scannerUser: { id: '650000000000000000000001', role: 'admin' },
        checkInCount: 6,
        now,
      });
      assert.equal(overRes.valid, false);
      assert.equal(overRes.code, 'INVALID_HEADCOUNT');
    } finally {
      findOneMock.mock.restore();
      findOneAndUpdateMock.mock.restore();
    }
  });
});

describe('Post-Booking F&B Concession Orders & Staff Queue RBAC (Phase 59)', () => {
  const app = createApp();

  it('computes authoritative F&B concession totals and checks booking eligibility', () => {
    const { items, totalAmount } = buildConcessionOrderItems({
      requestedItems: [
        { snackId: 'snk1', quantity: 2 },
        { snackId: 'snk2', quantity: 1 },
      ],
      catalogSnacks: [
        { _id: 'snk1', name: 'Caramel Popcorn Tub', price: 320 },
        { _id: 'snk2', name: 'Cold Coffee 350ml', price: 180 },
      ],
    });
    assert.equal(items.length, 2);
    assert.equal(totalAmount, 820);

    const now = new Date('2026-12-10T18:00:00Z');
    assert.equal(
      isConcessionOrderAllowed({
        booking: {
          paymentStatus: 'paid',
          entryStatus: 'pending',
          showId: { startTime: new Date('2026-12-10T19:00:00Z') },
          eventId: { durationMinutes: 120 },
        },
        now,
      }).allowed,
      true
    );
    assert.equal(
      isConcessionOrderAllowed({
        booking: {
          paymentStatus: 'paid',
          entryStatus: 'missed',
        },
        now,
      }).allowed,
      false
    );
  });

  it('enforces Customer-only and Staff/Admin RBAC on concession routes', async () => {
    assert.equal(
      (await dispatchExpress(app, { url: '/api/staff/concessions' })).status,
      401
    );

    const users = {
      u1: {
        _id: 'u1',
        role: 'user',
        isActive: true,
        tokenVersion: 0,
        toSafeObject: () => ({ id: 'u1', role: 'user' }),
      },
      a1: {
        _id: 'a1',
        role: 'admin',
        isActive: true,
        tokenVersion: 0,
        toSafeObject: () => ({ id: 'a1', role: 'admin' }),
      },
    };
    const userMock = mock.method(User, 'findById', (id) => makeFakeUserQuery(users[id]));

    try {
      // Customer blocked from staff concession kitchen queue
      const custStaffQueue = await dispatchExpress(app, {
        url: '/api/staff/concessions',
        headers: { cookie: signCookie({ userId: 'u1', role: 'user' }) },
      });
      assert.equal(custStaffQueue.status, 403);

      // Admin blocked from placing customer post-booking snack orders
      const adminOrderRes = await dispatchExpress(app, {
        method: 'POST',
        url: '/api/bookings/BMS-1/concessions',
        headers: { cookie: signCookie({ userId: 'a1', role: 'admin' }) },
        body: { items: [{ snackId: 'snk1', quantity: 1 }] },
      });
      assert.equal(adminOrderRes.status, 403);
    } finally {
      userMock.mock.restore();
    }
  });
});

describe('Redis Jittered TTL & Automatic Cache Read/Write Sync', () => {
  it('computes randomized jittered TTL bounds to avoid stampedes', () => {
    for (let i = 0; i < 20; i += 1) {
      const ttl = computeJitteredTtl(120, 30);
      assert.ok(ttl >= 120 && ttl <= 150, `Expected 120..150, got ${ttl}`);
    }
    assert.equal(computeJitteredTtl(60, 0), 60);
  });

  it('reads from Redis on hit, populates with jittered EX on miss, and syncs updates on write', async () => {
    const store = new Map();
    const originalStatusDesc = Object.getOwnPropertyDescriptor(redisClient, 'status');
    Object.defineProperty(redisClient, 'status', {
      configurable: true,
      get: () => 'ready',
    });

    let lastSetTtl = null;
    const getMock = mock.method(redisClient, 'get', async (k) => store.get(k) || null);
    const setMock = mock.method(redisClient, 'set', async (k, val, _ex, ttl) => {
      store.set(k, val);
      lastSetTtl = ttl;
      return 'OK';
    });

    try {
      let dbReads = 0;
      const missRes = await getOrSetCache({
        key: 'bookings:snacks:active',
        ttlSeconds: 300,
        jitterSeconds: 60,
        loader: async () => {
          dbReads += 1;
          return [{ name: 'Nachos', price: 220 }];
        },
      });
      assert.equal(missRes.cacheHit, false);
      assert.equal(dbReads, 1);
      assert.ok(lastSetTtl >= 300 && lastSetTtl <= 360);

      const hitRes = await getOrSetCache({
        key: 'bookings:snacks:active',
        ttlSeconds: 300,
        jitterSeconds: 60,
        loader: async () => {
          dbReads += 1;
          return [{ name: 'ShouldNotReadDb', price: 999 }];
        },
      });
      assert.equal(hitRes.cacheHit, true);
      assert.equal(dbReads, 1);
      assert.equal(hitRes.data[0].name, 'Nachos');

      // DB update triggers automatic Redis write-through sync
      await setCacheValue({
        key: 'bookings:snacks:active',
        value: [{ name: 'Popcorn Combo', price: 320 }],
        ttlSeconds: 300,
        jitterSeconds: 60,
      });

      const refreshedHit = await getOrSetCache({
        key: 'bookings:snacks:active',
        ttlSeconds: 300,
        jitterSeconds: 60,
        loader: async () => [],
      });
      assert.equal(refreshedHit.cacheHit, true);
      assert.equal(refreshedHit.data[0].name, 'Popcorn Combo');
    } finally {
      getMock.mock.restore();
      setMock.mock.restore();
      if (originalStatusDesc) {
        Object.defineProperty(redisClient, 'status', originalStatusDesc);
      } else {
        delete redisClient.status;
      }
    }
  });
});
