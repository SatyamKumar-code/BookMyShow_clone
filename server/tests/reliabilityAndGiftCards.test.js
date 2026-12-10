import { describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { Readable, Writable } from 'node:stream';
import jwt from 'jsonwebtoken';

process.env.NODE_ENV = 'test';
process.env.MONGO_URI ??= 'mongodb://127.0.0.1:27017/bookmyshow_test';
process.env.REDIS_URL ??= 'redis://127.0.0.1:6379';
process.env.JWT_SECRET ??= 'unit_test_secret_key_for_bookmyshow';
process.env.CLIENT_URL ??= 'http://localhost:5173';
process.env.INSTANCE_ID ??= 'test-node-1';

const { env } = await import('../src/config/env.js');
const { createApp } = await import('../src/app.js');
const { User } = await import('../src/features/auth/auth.model.js');
const { AUTH_COOKIE_NAME } = await import('../src/features/auth/auth.service.js');
const { Booking } = await import('../src/features/bookings/booking.model.js');
const { GiftCard, hashGiftCardPin, verifyGiftCardPin } = await import(
  '../src/features/bookings/giftCard.model.js'
);
const {
  computeGiftCardRedeemableAmount,
  resolveGiftCardPin,
  validateGiftCardForOrder,
  validateGiftCardPurchaseAmount,
} = await import('../src/features/bookings/giftCards.service.js');
const { verifyRazorpayWebhookSignature } = await import(
  '../src/features/bookings/bookings.service.js'
);
const { buildTicketIcsContent } = await import('../../client/src/shared/utils/calendarPass.js');

function dispatchExpress(app, { method = 'GET', url = '/', headers = {}, rawTextBody = null, body = null } = {}) {
  return new Promise((resolve, reject) => {
    const rawBody = rawTextBody !== null ? rawTextBody : body ? JSON.stringify(body) : '';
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

function signSessionCookie({ userId, role = 'user', ver = 0 }) {
  const token = jwt.sign({ sub: userId, role, ver }, process.env.JWT_SECRET, { expiresIn: '1h' });
  return `${AUTH_COOKIE_NAME}=${token}`;
}

describe('Razorpay Webhook HMAC Signature & HTTP Recovery Guard', () => {
  const app = createApp();

  it('verifies constant-time HMAC SHA-256 signature and rejects tampered bytes', () => {
    const secret = 'rzp_wh_test_secret_123';
    const rawBody = '{"event":"payment.captured","payload":{"payment":{"entity":{"id":"pay_1","order_id":"order_1"}}}}';
    const validSig = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');

    assert.equal(verifyRazorpayWebhookSignature({ rawBody, signatureHeader: validSig, secret }), true);
    assert.equal(verifyRazorpayWebhookSignature({ rawBody: `${rawBody} `, signatureHeader: validSig, secret }), false);
    assert.equal(verifyRazorpayWebhookSignature({ rawBody, signatureHeader: 'deadbeef', secret }), false);
    assert.equal(verifyRazorpayWebhookSignature({ rawBody, signatureHeader: validSig, secret: '' }), false);
  });

  it('captures req.rawBody in Express pipeline, rejects invalid webhook HMAC with 401, and handles idempotent skips', async () => {
    const prevSecret = env.razorpayWebhookSecret;
    env.razorpayWebhookSecret = 'whsec_integration_test_key';
    const rawPayload = JSON.stringify({
      event: 'payment.captured',
      payload: { payment: { entity: { id: 'pay_99', order_id: 'order_99', method: 'upi' } } },
    });
    const validSig = crypto
      .createHmac('sha256', env.razorpayWebhookSecret)
      .update(rawPayload)
      .digest('hex');

    const bookingFindMock = mock.method(Booking, 'findOne', () => ({
      select() {
        return {
          lean() {
            return Promise.resolve({
              _id: 'b1',
              userId: 'u1',
              paymentStatus: 'paid',
              bookingCode: 'BMS-2026-REC001',
            });
          },
        };
      },
    }));

    try {
      const badSigRes = await dispatchExpress(app, {
        method: 'POST',
        url: '/api/bookings/webhook/razorpay',
        headers: { 'x-razorpay-signature': '0'.repeat(64) },
        rawTextBody: rawPayload,
      });
      assert.equal(badSigRes.status, 401);

      const goodRes = await dispatchExpress(app, {
        method: 'POST',
        url: '/api/bookings/webhook/razorpay',
        headers: { 'x-razorpay-signature': validSig },
        rawTextBody: rawPayload,
      });
      assert.equal(goodRes.status, 200);
      assert.equal(goodRes.json?.handled, true);
      assert.equal(goodRes.json?.idempotentSkip, true);
      assert.equal(goodRes.json?.bookingCode, 'BMS-2026-REC001');
    } finally {
      bookingFindMock.mock.restore();
      env.razorpayWebhookSecret = prevSecret;
    }
  });
});

describe('Global Session Revocation (tokenVersion) & Admin System Health RBAC', () => {
  const app = createApp();

  it('rejects stale JWT tokens after tokenVersion increment while accepting current version', async () => {
    const users = {
      u1: {
        _id: 'u1',
        role: 'user',
        isActive: true,
        tokenVersion: 2,
        toSafeObject: () => ({ id: 'u1', name: 'Test User', role: 'user', tokenVersion: 2 }),
      },
      a1: {
        _id: 'a1',
        role: 'admin',
        isActive: true,
        tokenVersion: 0,
        toSafeObject: () => ({ id: 'a1', name: 'Admin', role: 'admin', tokenVersion: 0 }),
      },
    };

    const findMock = mock.method(User, 'findById', (id) => makeFakeUserQuery(users[id] || null));

    try {
      const staleRes = await dispatchExpress(app, {
        url: '/api/auth/me',
        headers: { cookie: signSessionCookie({ userId: 'u1', role: 'user', ver: 1 }) },
      });
      assert.equal(staleRes.status, 401);
      assert.match(staleRes.json?.message || '', /Session invalidated/i);

      const currentRes = await dispatchExpress(app, {
        url: '/api/auth/me',
        headers: { cookie: signSessionCookie({ userId: 'u1', role: 'user', ver: 2 }) },
      });
      assert.equal(currentRes.status, 200);
      assert.equal(currentRes.json?.user?.id, 'u1');

      const custHealth = await dispatchExpress(app, {
        url: '/api/admin/system-health',
        headers: { cookie: signSessionCookie({ userId: 'u1', role: 'user', ver: 2 }) },
      });
      assert.equal(custHealth.status, 403);

      const adminHealth = await dispatchExpress(app, {
        url: '/api/admin/system-health',
        headers: { cookie: signSessionCookie({ userId: 'a1', role: 'admin', ver: 0 }) },
      });
      assert.equal(adminHealth.status, 200);
      assert.equal(adminHealth.json?.success, true);
      assert.ok(adminHealth.json?.health?.databases?.mongo);
      assert.ok(adminHealth.json?.health?.databases?.redis);
      assert.ok(adminHealth.json?.health?.cache);
      assert.ok(adminHealth.json?.health?.jobs);
    } finally {
      findMock.mock.restore();
    }
  });
});

describe('iCalendar (.ics) Ticket Pass Generator', () => {
  it('builds RFC-compliant VCALENDAR payload with escaped text and accurate DTSTART/DTEND', () => {
    assert.equal(buildTicketIcsContent(null), '');

    const startTime = '2026-12-25T14:30:00.000Z';
    const ics = buildTicketIcsContent({
      bookingCode: 'BMS-2026-ICS1',
      eventId: { title: 'Dune, Part Two; IMAX', durationMinutes: 150 },
      venueId: { name: 'PVR Icon', screenName: 'Audi 1', city: 'Mumbai' },
      showId: { startTime },
      seats: [{ seatId: 'A1' }, { seatId: 'A2' }],
    });

    assert.match(ics, /^BEGIN:VCALENDAR\r\n/);
    assert.match(ics, /UID:BMS-2026-ICS1@bookmyshow\.local/);
    assert.match(ics, /DTSTART:20261225T143000Z/);
    assert.match(ics, /DTEND:20261225T170000Z/);
    assert.match(ics, /SUMMARY:Dune\\, Part Two\\; IMAX \(BMS-2026-ICS1\)/);
    assert.match(ics, /Seats: A1, A2/);
    assert.match(ics, /END:VCALENDAR$/);
  });
});

describe('BMS Gift Cards PIN Security, Redemption Math & Endpoint Guards', () => {
  const app = createApp();

  it('validates Gift Card amounts, 4-digit PIN format, HMAC hash match, and partial balance capping', () => {
    assert.equal(validateGiftCardPurchaseAmount(500), 500);
    assert.throws(() => validateGiftCardPurchaseAmount(100), /between ₹250 and ₹10,000/);
    assert.throws(() => validateGiftCardPurchaseAmount(15000), /between ₹250 and ₹10,000/);

    assert.match(resolveGiftCardPin(''), /^\d{4}$/);
    assert.equal(resolveGiftCardPin('4829'), '4829');
    assert.throws(() => resolveGiftCardPin('12a4'), /4-digit numeric code/);

    const pinHash = hashGiftCardPin('BMSGIFT-AA11-BB22', '4829');
    assert.equal(verifyGiftCardPin('bmsgift-aa11-bb22', '4829', pinHash), true);
    assert.equal(verifyGiftCardPin('BMSGIFT-AA11-BB22', '9999', pinHash), false);
    assert.equal(verifyGiftCardPin('BMSGIFT-OTHER', '4829', pinHash), false);

    assert.equal(computeGiftCardRedeemableAmount(1000, 420), 420);
    assert.equal(computeGiftCardRedeemableAmount(300, 750), 300);
  });

  it('validates active Gift Card PIN and rejects expired/zero-balance cards cleanly', async () => {
    const now = new Date('2026-12-10T10:00:00.000Z');
    const code = 'BMSGIFT-TEST-2026';
    const pinHash = hashGiftCardPin(code, '1234');

    const activeCard = {
      _id: 'gc1',
      code,
      pinHash,
      initialAmount: 1000,
      balanceRemaining: 650,
      expiresAt: new Date('2027-12-10T10:00:00.000Z'),
      isActive: true,
    };

    let currentMockCard = activeCard;
    const gcMock = mock.method(GiftCard, 'findOne', () => ({
      lean: () => Promise.resolve(currentMockCard),
    }));

    try {
      const ok = await validateGiftCardForOrder({
        code: 'bmsgift-test-2026',
        pin: '1234',
        payableAmount: 400,
        now,
      });
      assert.equal(ok.redeemableAmount, 400);
      assert.equal(ok.giftCard.pinHash, undefined);
      assert.equal(ok.giftCard.balanceRemaining, 650);

      await assert.rejects(
        () => validateGiftCardForOrder({ code, pin: '0000', payableAmount: 400, now }),
        /Incorrect 4-digit Gift Card PIN/
      );

      currentMockCard = { ...activeCard, balanceRemaining: 0 };
      await assert.rejects(
        () => validateGiftCardForOrder({ code, pin: '1234', payableAmount: 400, now }),
        /zero remaining balance/
      );

      currentMockCard = { ...activeCard, expiresAt: new Date('2026-01-01T00:00:00.000Z') };
      await assert.rejects(
        () => validateGiftCardForOrder({ code, pin: '1234', payableAmount: 400, now }),
        /has expired/
      );
    } finally {
      gcMock.mock.restore();
    }
  });

  it('guards Gift Card endpoints from unauthenticated and Admin/Staff requests', async () => {
    const unauth = await dispatchExpress(app, { url: '/api/bookings/gift-cards/my' });
    assert.equal(unauth.status, 401);

    const findMock = mock.method(User, 'findById', () =>
      makeFakeUserQuery({
        _id: 'a1',
        role: 'admin',
        isActive: true,
        tokenVersion: 0,
        toSafeObject: () => ({ id: 'a1', role: 'admin' }),
      })
    );
    try {
      const adminPurchase = await dispatchExpress(app, {
        method: 'POST',
        url: '/api/bookings/gift-cards/purchase',
        headers: { cookie: signSessionCookie({ userId: 'a1', role: 'admin', ver: 0 }) },
        body: { amount: 500 },
      });
      assert.equal(adminPurchase.status, 403);
    } finally {
      findMock.mock.restore();
    }
  });
});
