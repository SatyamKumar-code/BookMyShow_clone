import { describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';
import { Readable, Writable } from 'node:stream';
import jwt from 'jsonwebtoken';

process.env.NODE_ENV = 'test';
process.env.MONGO_URI ??= 'mongodb://127.0.0.1:27017/bookmyshow_test';
process.env.REDIS_URL ??= 'redis://127.0.0.1:6379';
process.env.JWT_SECRET ??= 'unit_test_secret_key_for_bookmyshow';
process.env.CLIENT_URL ??= 'http://localhost:5173';
process.env.INSTANCE_ID ??= 'test-node-1';

const { createApp } = await import('../src/app.js');
const { User, computeLoyaltyTier, generateReferralCode } = await import(
  '../src/features/auth/auth.model.js'
);
const {
  AUTH_COOKIE_NAME,
  hashResetOtp,
  verifyResetOtpMatch,
} = await import('../src/features/auth/auth.service.js');
const {
  calculateEarnedLoyaltyPoints,
  validateWalletTopUpAmount,
} = await import('../src/features/bookings/bookings.service.js');

/**
 * Dispatch an HTTP request directly through the Express app pipeline without opening a TCP port.
 */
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
      ...Object.fromEntries(
        Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v])
      ),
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
      const rawText = Buffer.concat(chunks).toString('utf8');
      let json = null;
      try {
        json = rawText ? JSON.parse(rawText) : null;
      } catch {
        json = null;
      }
      resolve({ status: res.statusCode, headers: resHeaders, text: rawText, json });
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

function signCookieForUser(userId, role) {
  const token = jwt.sign({ sub: userId, role }, process.env.JWT_SECRET, { expiresIn: '1h' });
  return `${AUTH_COOKIE_NAME}=${token}`;
}

describe('Express HTTP Integration: Health, Auth 401 & RBAC 403 Guards', () => {
  const app = createApp();

  it('serves /api/health and returns 404 JSON envelope for unknown routes', async () => {
    const health = await dispatchExpress(app, { url: '/api/health' });
    assert.equal(health.status, 200);
    assert.equal(health.json?.success, true);
    assert.equal(health.json?.status, 'ok');
    assert.equal(health.json?.instanceId, 'test-node-1');

    const notFound = await dispatchExpress(app, { url: '/api/does-not-exist' });
    assert.equal(notFound.status, 404);
    assert.equal(notFound.json?.success, false);
  });

  it('rejects unauthenticated requests with 401 across protected feature routes', async () => {
    const protectedEndpoints = [
      { method: 'GET', url: '/api/auth/me' },
      { method: 'GET', url: '/api/bookings/my' },
      { method: 'GET', url: '/api/bookings/wallet' },
      { method: 'POST', url: '/api/bookings/wallet/topup', body: { amount: 500 } },
      { method: 'GET', url: '/api/notifications' },
      { method: 'GET', url: '/api/admin/events' },
      { method: 'GET', url: '/api/admin/audit-logs' },
      { method: 'POST', url: '/api/staff/scan', body: { qrPayload: 'BMS-2026-TEST' } },
    ];

    for (const ep of protectedEndpoints) {
      const res = await dispatchExpress(app, ep);
      assert.equal(res.status, 401, `Expected 401 for ${ep.method} ${ep.url}, got ${res.status}`);
      assert.equal(res.json?.success, false);
    }
  });

  it('rejects tampered JWT cookie with 401 and deactivated user with 403', async () => {
    const badJwt = await dispatchExpress(app, {
      url: '/api/auth/me',
      headers: { cookie: `${AUTH_COOKIE_NAME}=invalid.jwt.token` },
    });
    assert.equal(badJwt.status, 401);

    const findMock = mock.method(User, 'findById', () =>
      makeFakeUserQuery({
        _id: 'user-deactivated',
        role: 'user',
        isActive: false,
      })
    );

    try {
      const deactivated = await dispatchExpress(app, {
        url: '/api/auth/me',
        headers: { cookie: signCookieForUser('user-deactivated', 'user') },
      });
      assert.equal(deactivated.status, 403);
      assert.match(deactivated.json?.message || '', /deactivated/i);
    } finally {
      findMock.mock.restore();
    }
  });

  it('enforces strict RBAC isolation between Customer, Admin, and Staff roles', async () => {
    const mockUsers = {
      u1: {
        _id: 'u1',
        role: 'user',
        isActive: true,
        toSafeObject: () => ({ id: 'u1', role: 'user', isActive: true }),
      },
      a1: {
        _id: 'a1',
        role: 'admin',
        isActive: true,
        toSafeObject: () => ({ id: 'a1', role: 'admin', isActive: true }),
      },
      s1: {
        _id: 's1',
        role: 'staff',
        isActive: true,
        assignedVenueId: 'v1',
        toSafeObject: () => ({ id: 's1', role: 'staff', isActive: true, assignedVenueId: 'v1' }),
      },
    };

    const findMock = mock.method(User, 'findById', (id) => makeFakeUserQuery(mockUsers[id] || null));

    try {
      // Customer blocked from Admin & Staff routes
      const custToAdmin = await dispatchExpress(app, {
        url: '/api/admin/audit-logs',
        headers: { cookie: signCookieForUser('u1', 'user') },
      });
      assert.equal(custToAdmin.status, 403);

      const custToStaff = await dispatchExpress(app, {
        method: 'POST',
        url: '/api/staff/scan',
        headers: { cookie: signCookieForUser('u1', 'user') },
        body: { qrPayload: 'BMS-2026-TEST' },
      });
      assert.equal(custToStaff.status, 403);

      // Admin blocked from Customer discovery & Customer booking/wallet routes
      const adminToEvents = await dispatchExpress(app, {
        url: '/api/events',
        headers: { cookie: signCookieForUser('a1', 'admin') },
      });
      assert.equal(adminToEvents.status, 403);

      const adminToWalletTopUp = await dispatchExpress(app, {
        method: 'POST',
        url: '/api/bookings/wallet/topup',
        headers: { cookie: signCookieForUser('a1', 'admin') },
        body: { amount: 500 },
      });
      assert.equal(adminToWalletTopUp.status, 403);

      // Staff blocked from Admin, Customer discovery, and Customer booking routes
      const staffToAdmin = await dispatchExpress(app, {
        url: '/api/admin/events',
        headers: { cookie: signCookieForUser('s1', 'staff') },
      });
      assert.equal(staffToAdmin.status, 403);

      const staffToEvents = await dispatchExpress(app, {
        url: '/api/events',
        headers: { cookie: signCookieForUser('s1', 'staff') },
      });
      assert.equal(staffToEvents.status, 403);

      const staffToBookingLock = await dispatchExpress(app, {
        method: 'POST',
        url: '/api/bookings/lock',
        headers: { cookie: signCookieForUser('s1', 'staff') },
        body: { showId: 's', seatIds: ['A1'] },
      });
      assert.equal(staffToBookingLock.status, 403);
    } finally {
      findMock.mock.restore();
    }
  });
});

describe('Password Reset OTP, Wallet Top-Up Validation & Loyalty Math', () => {
  it('validates 6-digit reset OTP hash and rejects expired or mismatched codes', () => {
    const now = new Date('2026-12-20T12:00:00.000Z');
    const validExpiry = new Date('2026-12-20T12:10:00.000Z');
    const expiredAt = new Date('2026-12-20T11:59:00.000Z');
    const otpHash = hashResetOtp('482910');

    assert.equal(
      verifyResetOtpMatch({
        expectedHash: otpHash,
        expiresAt: validExpiry,
        candidateOtp: '482910',
        now,
      }),
      true
    );
    assert.equal(
      verifyResetOtpMatch({
        expectedHash: otpHash,
        expiresAt: validExpiry,
        candidateOtp: '482911',
        now,
      }),
      false
    );
    assert.equal(
      verifyResetOtpMatch({
        expectedHash: otpHash,
        expiresAt: expiredAt,
        candidateOtp: '482910',
        now,
      }),
      false
    );
  });

  it('enforces ₹100–₹10,000 Wallet Top-Up bounds and computes Loyalty tiers accurately', () => {
    assert.equal(validateWalletTopUpAmount(500), 500);
    assert.throws(() => validateWalletTopUpAmount(50), /between ₹100 and ₹10,000/);
    assert.throws(() => validateWalletTopUpAmount(15000), /between ₹100 and ₹10,000/);

    assert.equal(calculateEarnedLoyaltyPoints(0), 0);
    assert.equal(calculateEarnedLoyaltyPoints(80), 5);
    assert.equal(calculateEarnedLoyaltyPoints(1000), 50);

    assert.equal(computeLoyaltyTier(0), 'Silver');
    assert.equal(computeLoyaltyTier(499), 'Silver');
    assert.equal(computeLoyaltyTier(500), 'Gold');
    assert.equal(computeLoyaltyTier(1499), 'Gold');
    assert.equal(computeLoyaltyTier(1500), 'Platinum');

    const ref = generateReferralCode('Aarav Mehta');
    assert.match(ref, /^BMSAARA[0-9A-F]{4}$/);
  });
});
