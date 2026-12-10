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
const { User } = await import('../src/features/auth/auth.model.js');
const { AUTH_COOKIE_NAME, hashResetOtp } = await import('../src/features/auth/auth.service.js');
const { classifyShowOccupancy } = await import('../src/features/events/events.service.js');
const { Booking } = await import('../src/features/bookings/booking.model.js');
const {
  RESCHEDULE_CUTOFF_MS,
  calculateOrderTotals,
  calculateRescheduleFareSummary,
  checkRescheduleEligibility,
} = await import('../src/features/bookings/bookings.service.js');
const { BMS_PASS_PLANS, formatBmsPassStatus } = await import(
  '../src/features/bookings/pass.service.js'
);
const {
  buildSplitShares,
  signFriendPassToken,
  verifyFriendPassToken,
} = await import('../src/features/bookings/splitPay.service.js');
const { buildGstInvoiceBreakdown } = await import('../../client/src/shared/utils/taxInvoice.js');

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

function signCookie({ userId, role = 'user', ver = 0 }) {
  const token = jwt.sign({ sub: userId, role, ver }, process.env.JWT_SECRET, { expiresIn: '1h' });
  return `${AUTH_COOKIE_NAME}=${token}`;
}

describe('Live Show Occupancy Classifier (Phase 42)', () => {
  it('classifies available, filling_fast (>=60%), almost_full (>=85%), and sold_out accurately', () => {
    assert.deepEqual(classifyShowOccupancy({ totalSeats: 100, availableCount: 60 }), {
      bookedPercent: 40,
      occupancyStatus: 'available',
    });
    assert.deepEqual(classifyShowOccupancy({ totalSeats: 100, availableCount: 35 }), {
      bookedPercent: 65,
      occupancyStatus: 'filling_fast',
    });
    assert.deepEqual(classifyShowOccupancy({ totalSeats: 100, availableCount: 10 }), {
      bookedPercent: 90,
      occupancyStatus: 'almost_full',
    });
    assert.deepEqual(classifyShowOccupancy({ totalSeats: 100, availableCount: 0 }), {
      bookedPercent: 100,
      occupancyStatus: 'sold_out',
    });
  });
});

describe('Showtime Reschedule Eligibility & Fare Math (Phase 43)', () => {
  it('enforces >= 2h cutoff and pending entry status before permitting reschedule', () => {
    const now = new Date('2026-12-25T10:00:00.000Z');
    const farShow = new Date(now.getTime() + RESCHEDULE_CUTOFF_MS + 60 * 1000);
    const soonShow = new Date(now.getTime() + 60 * 60 * 1000);

    assert.equal(
      checkRescheduleEligibility({
        booking: { paymentStatus: 'paid', entryStatus: 'pending', showId: { startTime: farShow } },
        now,
      }).eligible,
      true
    );

    assert.equal(
      checkRescheduleEligibility({
        booking: { paymentStatus: 'paid', entryStatus: 'pending', showId: { startTime: soonShow } },
        now,
      }).eligible,
      false
    );

    assert.equal(
      checkRescheduleEligibility({
        booking: { paymentStatus: 'paid', entryStatus: 'checked_in', showId: { startTime: farShow } },
        now,
      }).eligible,
      false
    );
  });

  it('computes BMS Wallet credit on downgrade and additional payable on seat upgrade', () => {
    const downgrade = calculateRescheduleFareSummary({
      previousTotalAmount: 1080,
      newSeats: [{ price: 300 }, { price: 300 }], // subtotal 600 + fee 48 = 648
      existingDiscountAmount: 0,
      existingSnacksTotal: 0,
    });
    assert.equal(downgrade.newTotalAmount, 648);
    assert.equal(downgrade.walletCreditAmount, 432);
    assert.equal(downgrade.additionalPayable, 0);

    const upgrade = calculateRescheduleFareSummary({
      previousTotalAmount: 540,
      newSeats: [{ price: 500 }, { price: 500 }], // subtotal 1000 + fee 80 - promo 100 + snacks 200 = 1180
      existingDiscountAmount: 100,
      existingSnacksTotal: 200,
    });
    assert.equal(upgrade.newTotalAmount, 1180);
    assert.equal(upgrade.walletCreditAmount, 0);
    assert.equal(upgrade.additionalPayable, 640);
  });
});

describe('BMS Superstar Pass & Convenience Fee Waiver (Phase 44)', () => {
  it('validates pass plans, active waiver eligibility, and 0% convenience fee order totals', () => {
    const now = new Date('2026-12-20T12:00:00.000Z');
    assert.equal(BMS_PASS_PLANS.SUPERSTAR_MONTHLY.price, 299);
    assert.equal(BMS_PASS_PLANS.SUPERSTAR_QUARTERLY.convenienceWaivers, 12);

    const active = formatBmsPassStatus(
      {
        isActive: true,
        planCode: 'SUPERSTAR_MONTHLY',
        expiresAt: new Date('2027-01-19T12:00:00.000Z'),
        convenienceWaiversRemaining: 2,
      },
      now
    );
    assert.equal(active.isActive, true);
    assert.equal(active.canWaiveConvenienceFee, true);

    const expired = formatBmsPassStatus(
      {
        isActive: true,
        expiresAt: new Date('2026-12-19T12:00:00.000Z'),
        convenienceWaiversRemaining: 2,
      },
      now
    );
    assert.equal(expired.isActive, false);
    assert.equal(expired.canWaiveConvenienceFee, false);

    const totals = calculateOrderTotals({
      seats: [{ price: 500 }, { price: 500 }],
      snacks: [{ price: 200, quantity: 1 }],
      waiveConvenienceFee: true,
    });
    assert.equal(totals.convenienceFee, 0);
    assert.equal(totals.convenienceFeeSaved, 80);
    assert.equal(totals.totalAmount, 1200);
  });
});

describe('Group Split-Pay Shares & Friend Pass HMAC Route (Phase 45)', () => {
  const app = createApp();

  it('distributes split shares + odd remainder fee cleanly and signs Friend Pass tokens', () => {
    const split = buildSplitShares({
      heldSeats: [
        { seatId: 'A1', tier: 'Executive', price: 300 },
        { seatId: 'A2', tier: 'Executive', price: 300 },
        { seatId: 'A3', tier: 'Recliner', price: 500 },
      ],
      convenienceFee: 88, // 88 / 3 = 29 each, remainder 1 on first
      labels: ['Organizer', 'Riya', 'Kabir'],
    });

    assert.equal(split.totalAmount, 1188);
    assert.equal(split.participants.length, 3);
    const sum = split.participants.reduce((s, p) => s + p.amount, 0);
    assert.equal(sum, split.totalAmount);
    assert.equal(split.participants[0].amount, 330);
    assert.equal(split.participants[1].amount, 329);
    assert.equal(split.participants[2].amount, 529);

    const token = signFriendPassToken({ bookingCode: 'BMS-2026-ABCD12', seatId: 'A2' });
    assert.equal(verifyFriendPassToken({ bookingCode: 'bms-2026-abcd12', seatId: 'a2', token }), true);
    assert.equal(verifyFriendPassToken({ bookingCode: 'BMS-2026-ABCD12', seatId: 'A3', token }), false);
  });

  it('enforces HMAC share token on GET /api/bookings/:code/friend-pass/:seatId and auth on split initiate', async () => {
    const unauthSplit = await dispatchExpress(app, {
      method: 'POST',
      url: '/api/bookings/split/initiate',
      body: { showId: 's1', seatIds: ['A1', 'A2'] },
    });
    assert.equal(unauthSplit.status, 401);

    const mockBookingDoc = {
      bookingCode: 'BMS-2026-FP001',
      userId: 'u_org',
      paymentStatus: 'paid',
      entryStatus: 'pending',
      checkedInSeats: [],
      seats: [{ seatId: 'A1', tier: 'Gold' }],
      qrCodeDataUrl: 'data:image/png;base64,test',
      eventId: { title: 'Test Movie' },
      venueId: { name: 'PVR', city: 'Mumbai', screenName: 'Audi 1' },
      showId: { startTime: '2026-12-25T15:00:00.000Z', format: '2D', language: 'Hindi' },
    };

    const findMock = mock.method(Booking, 'findOne', () => ({
      populate() {
        return {
          populate() {
            return {
              populate() {
                return {
                  lean: () => Promise.resolve(mockBookingDoc),
                };
              },
            };
          },
        };
      },
    }));

    try {
      const missingToken = await dispatchExpress(app, {
        url: '/api/bookings/BMS-2026-FP001/friend-pass/A1',
      });
      assert.equal(missingToken.status, 403);

      const validToken = signFriendPassToken({ bookingCode: 'BMS-2026-FP001', seatId: 'A1' });
      const okRes = await dispatchExpress(app, {
        url: `/api/bookings/BMS-2026-FP001/friend-pass/A1?token=${validToken}`,
      });
      assert.equal(okRes.status, 200);
      assert.equal(okRes.json?.friendPass?.seatId, 'A1');
      assert.equal(okRes.json?.friendPass?.bookingCode, 'BMS-2026-FP001');
    } finally {
      findMock.mock.restore();
    }
  });
});

describe('GST Tax Invoice Breakdown & Email 2FA Guards (Phase 46)', () => {
  const app = createApp();

  it('computes accurate 18% GST on convenience fees and 5% GST on F&B combos', () => {
    const invoice = buildGstInvoiceBreakdown({
      bookingCode: 'BMS-2026-INV1',
      subtotal: 1000,
      discountAmount: 100,
      convenienceFee: 118,
      snacksTotal: 210,
      totalAmount: 1228,
      passFeeSaved: 0,
    });

    assert.equal(invoice.invoiceNumber, 'INV-BMS-2026-INV1');
    assert.equal(invoice.ticketNetSubtotal, 900);
    assert.equal(invoice.feeBase, 100);
    assert.equal(invoice.feeCgst, 9);
    assert.equal(invoice.feeSgst, 9);
    assert.equal(invoice.snacksBase, 200);
    assert.equal(invoice.snacksCgst, 5);
    assert.equal(invoice.snacksSgst, 5);
    assert.equal(invoice.totalTax, 28);
    assert.equal(invoice.grandTotal, 1228);
  });

  it('requires Email 2FA OTP challenge before issuing session cookie when twoFactorEnabled is true', async () => {
    const unauthToggle = await dispatchExpress(app, {
      method: 'POST',
      url: '/api/auth/2fa/toggle',
      body: { enabled: true },
    });
    assert.equal(unauthToggle.status, 401);

    const fake2faUser = {
      _id: 'u_2fa',
      name: 'Two Factor User',
      email: '2fa@bookmyshow.local',
      role: 'user',
      isActive: true,
      tokenVersion: 0,
      twoFactorEnabled: true,
      loginOtpHash: hashResetOtp('654321'),
      loginOtpExpiresAt: new Date(Date.now() + 5 * 60 * 1000),
      comparePassword: async () => true,
      save: async () => {},
      toSafeObject: () => ({ id: 'u_2fa', name: 'Two Factor User', role: 'user', twoFactorEnabled: true }),
    };

    const findOneMock = mock.method(User, 'findOne', () => ({
      select() {
        return {
          populate: () => Promise.resolve(fake2faUser),
        };
      },
    }));

    try {
      const challengeRes = await dispatchExpress(app, {
        method: 'POST',
        url: '/api/auth/login',
        body: { email: '2fa@bookmyshow.local', password: 'secretPassword' },
      });
      assert.equal(challengeRes.status, 200);
      assert.equal(challengeRes.json?.requiresTwoFactor, true);
      assert.equal(challengeRes.headers['set-cookie'], undefined);
      assert.notEqual(fake2faUser.loginOtpHash, hashResetOtp('654321'));

      const badOtpRes = await dispatchExpress(app, {
        method: 'POST',
        url: '/api/auth/login/verify-2fa',
        body: { email: '2fa@bookmyshow.local', otp: '000000' },
      });
      assert.equal(badOtpRes.status, 401);

      const expectedOtp = challengeRes.json?.devOtpPreview || '654321';
      if (!challengeRes.json?.devOtpPreview) {
        fake2faUser.loginOtpHash = hashResetOtp('654321');
      }

      const validOtpRes = await dispatchExpress(app, {
        method: 'POST',
        url: '/api/auth/login/verify-2fa',
        body: { email: '2fa@bookmyshow.local', otp: expectedOtp },
      });
      assert.equal(validOtpRes.status, 200);
      assert.ok(validOtpRes.headers['set-cookie']);
      assert.equal(validOtpRes.json?.user?.id, 'u_2fa');
    } finally {
      findOneMock.mock.restore();
    }

    // Authenticated user toggling 2FA works
    const findByIdMock = mock.method(User, 'findById', () => ({
      populate: () => Promise.resolve(fake2faUser),
    }));
    const findByIdAndUpdateMock = mock.method(User, 'findByIdAndUpdate', () => ({
      populate: () => Promise.resolve(fake2faUser),
    }));
    try {
      const toggleRes = await dispatchExpress(app, {
        method: 'POST',
        url: '/api/auth/2fa/toggle',
        headers: { cookie: signCookie({ userId: 'u_2fa', role: 'user', ver: 0 }) },
        body: { enabled: true },
      });
      assert.equal(toggleRes.status, 200);
      assert.equal(toggleRes.json?.success, true);
    } finally {
      findByIdMock.mock.restore();
      findByIdAndUpdateMock.mock.restore();
    }
  });
});
