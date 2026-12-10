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
const { AUTH_COOKIE_NAME } = await import('../src/features/auth/auth.service.js');
const { Show } = await import('../src/features/events/show.model.js');
const { scoreRecommendedEvents } = await import('../src/features/events/events.service.js');
const { summarizeOfflineSyncResults } = await import('../src/features/staff/staff.service.js');
const { validateCorporateSeatCount, validateIndianGstin } = await import(
  '../src/features/bookings/corporate.service.js'
);
const { SupportTicket } = await import('../src/features/support/supportTicket.model.js');
const { resolveSupportTicket, validateGoodwillCreditAmount } = await import(
  '../src/features/support/support.service.js'
);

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

describe('Customer Support Desk & Goodwill Wallet Credit Guards (Phase 49)', () => {
  const app = createApp();

  it('validates goodwill credit bounds (₹0–₹5,000) and blocks duplicate goodwill issuance', async () => {
    assert.equal(validateGoodwillCreditAmount(''), 0);
    assert.equal(validateGoodwillCreditAmount(250), 250);
    assert.throws(() => validateGoodwillCreditAmount(-10), /between ₹0 and ₹5,000/);
    assert.throws(() => validateGoodwillCreditAmount(7000), /between ₹0 and ₹5,000/);

    const existingTicket = {
      _id: 'sup1',
      ticketCode: 'SUP-2026-001',
      goodwillCreditAmount: 300,
    };
    const stMock = mock.method(SupportTicket, 'findById', () => ({
      populate: () => Promise.resolve(existingTicket),
    }));

    try {
      await assert.rejects(
        () =>
          resolveSupportTicket({
            ticketId: 'sup1',
            status: 'resolved',
            goodwillCreditAmount: 100,
            adminUser: { id: 'a1' },
          }),
        /already been issued/
      );
    } finally {
      stMock.mock.restore();
    }
  });

  it('enforces RBAC boundaries across /api/support and /api/admin/support routes', async () => {
    assert.equal((await dispatchExpress(app, { url: '/api/support/my' })).status, 401);
    assert.equal((await dispatchExpress(app, { url: '/api/admin/support' })).status, 401);

    const users = {
      u1: { _id: 'u1', role: 'user', isActive: true, toSafeObject: () => ({ id: 'u1', role: 'user' }) },
      a1: { _id: 'a1', role: 'admin', isActive: true, toSafeObject: () => ({ id: 'a1', role: 'admin' }) },
    };
    const findMock = mock.method(User, 'findById', (id) => makeFakeUserQuery(users[id] || null));

    try {
      const custToAdminSupport = await dispatchExpress(app, {
        url: '/api/admin/support',
        headers: { cookie: signCookie({ userId: 'u1', role: 'user' }) },
      });
      assert.equal(custToAdminSupport.status, 403);

      const adminToCustomerSupport = await dispatchExpress(app, {
        method: 'POST',
        url: '/api/support',
        headers: { cookie: signCookie({ userId: 'a1', role: 'admin' }) },
        body: { subject: 'Test', description: 'Trying customer support as admin' },
      });
      assert.equal(adminToCustomerSupport.status, 403);
    } finally {
      findMock.mock.restore();
    }
  });
});

describe('Offline Gate Manifest & Batch Sync (Phase 50)', () => {
  const app = createApp();

  it('summarizes offline batch sync counts accurately across valid, duplicate, and rejected scans', () => {
    const summary = summarizeOfflineSyncResults([
      { valid: true, code: 'VALID' },
      { valid: true, code: 'PARTIAL_ENTRY' },
      { valid: false, code: 'ALREADY_SCANNED' },
      { valid: false, code: 'FORGED_QR' },
      { valid: false, code: 'WRONG_VENUE' },
    ]);

    assert.equal(summary.totalProcessed, 5);
    assert.equal(summary.syncedCount, 2);
    assert.equal(summary.skippedAlreadyCheckedIn, 1);
    assert.equal(summary.rejectedCount, 2);
  });

  it('blocks customers from manifest/sync endpoints and enforces Staff venue isolation on manifests', async () => {
    const staffUser = {
      _id: 's1',
      role: 'staff',
      isActive: true,
      assignedVenueId: 'venue_assigned',
      toSafeObject: () => ({
        id: 's1',
        role: 'staff',
        assignedVenueId: 'venue_assigned',
        assignedVenue: { name: 'Assigned PVR', city: 'Mumbai' },
      }),
    };
    const custUser = {
      _id: 'u1',
      role: 'user',
      isActive: true,
      toSafeObject: () => ({ id: 'u1', role: 'user' }),
    };

    const userMock = mock.method(User, 'findById', (id) =>
      makeFakeUserQuery(id === 's1' ? staffUser : custUser)
    );
    const showMock = mock.method(Show, 'findById', () => ({
      populate() {
        return {
          populate() {
            return {
              lean: () =>
                Promise.resolve({
                  _id: 'show99',
                  venueId: { _id: 'venue_other', name: 'Other INOX', city: 'Pune' },
                  eventId: { title: 'Movie' },
                }),
            };
          },
        };
      },
    }));

    try {
      const custManifest = await dispatchExpress(app, {
        url: '/api/staff/manifest/show99',
        headers: { cookie: signCookie({ userId: 'u1', role: 'user' }) },
      });
      assert.equal(custManifest.status, 403);

      const wrongVenueManifest = await dispatchExpress(app, {
        url: '/api/staff/manifest/show99',
        headers: { cookie: signCookie({ userId: 's1', role: 'staff' }) },
      });
      assert.equal(wrongVenueManifest.status, 403);
      assert.match(wrongVenueManifest.json?.message || '', /Wrong Venue/i);
    } finally {
      userMock.mock.restore();
      showMock.mock.restore();
    }
  });
});

describe('B2B GSTIN Validation & Corporate Bulk Seat Bounds (Phase 51)', () => {
  const app = createApp();

  it('validates 15-character Indian GSTIN regex and corporate 7–40 seat request bounds', () => {
    assert.equal(validateIndianGstin(''), '');
    assert.equal(validateIndianGstin('27aabcu9603r1zm'), '27AABCU9603R1ZM');
    assert.throws(() => validateIndianGstin('27BADGSTIN'), /Invalid 15-character Indian GSTIN/);

    assert.equal(validateCorporateSeatCount(7), 7);
    assert.equal(validateCorporateSeatCount(40), 40);
    assert.throws(() => validateCorporateSeatCount(6), /between 7 and 40 seats/);
    assert.throws(() => validateCorporateSeatCount(45), /between 7 and 40 seats/);
  });

  it('guards corporate bulk endpoints with Customer-only and Admin-only RBAC', async () => {
    assert.equal(
      (
        await dispatchExpress(app, {
          method: 'POST',
          url: '/api/bookings/corporate-request',
          body: { showId: 's1', seatsRequested: 10 },
        })
      ).status,
      401
    );

    const custUser = {
      _id: 'u1',
      role: 'user',
      isActive: true,
      toSafeObject: () => ({ id: 'u1', role: 'user' }),
    };
    const findMock = mock.method(User, 'findById', () => makeFakeUserQuery(custUser));
    try {
      const custToAdminCorp = await dispatchExpress(app, {
        url: '/api/admin/corporate-requests',
        headers: { cookie: signCookie({ userId: 'u1', role: 'user' }) },
      });
      assert.equal(custToAdminCorp.status, 403);
    } finally {
      findMock.mock.restore();
    }
  });
});

describe('Personalized Event Ranking & Follow Cinema Guards (Phase 52)', () => {
  const app = createApp();

  it('ranks events matching preferred genres and followed cinemas above generic events', () => {
    const events = [
      { _id: 'e1', title: 'Generic Drama', rating: 9.0, genres: ['Drama'], isFeatured: false },
      { _id: 'e2', title: 'Action Sci-Fi Match', rating: 8.2, genres: ['Action', 'Sci-Fi'], isFeatured: false },
      { _id: 'e3', title: 'Followed Cinema Hit', rating: 8.5, genres: ['Action'], isFeatured: true },
    ];

    const ranked = scoreRecommendedEvents({
      events,
      preferredGenres: ['Action', 'Sci-Fi'],
      followedEventIds: ['e3'],
    });

    assert.equal(ranked[0]._id, 'e3'); // Followed venue (+40) + Action (+25) + Featured (+10)
    assert.equal(ranked[1]._id, 'e2'); // 2 genre matches (+50)
    assert.equal(ranked[2]._id, 'e1'); // No genre/venue match
  });

  it('requires Customer authentication on /api/events/recommended and /api/events/venues/:id/follow', async () => {
    assert.equal((await dispatchExpress(app, { url: '/api/events/recommended' })).status, 401);
    assert.equal(
      (
        await dispatchExpress(app, {
          method: 'POST',
          url: '/api/events/venues/v1/follow',
        })
      ).status,
      401
    );

    const adminUser = {
      _id: 'a1',
      role: 'admin',
      isActive: true,
      toSafeObject: () => ({ id: 'a1', role: 'admin' }),
    };
    const findMock = mock.method(User, 'findById', () => makeFakeUserQuery(adminUser));
    try {
      const adminRec = await dispatchExpress(app, {
        url: '/api/events/recommended',
        headers: { cookie: signCookie({ userId: 'a1', role: 'admin' }) },
      });
      assert.equal(adminRec.status, 403);
    } finally {
      findMock.mock.restore();
    }
  });
});
