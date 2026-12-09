import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

process.env.MONGO_URI ??= 'mongodb://127.0.0.1:27017/bookmyshow_test';
process.env.REDIS_URL ??= 'redis://127.0.0.1:6379';
process.env.JWT_SECRET ??= 'unit_test_secret_key_for_bookmyshow';
process.env.CLIENT_URL ??= 'http://localhost:5173';

const { calculateCancellationBreakdown } = await import(
  '../src/features/bookings/bookings.service.js'
);
const {
  signQrPayload,
  verifyAndParseQrInput,
  compareHmacSignatures,
} = await import('../src/features/bookings/qrSecurity.js');
const { generateSeatsFromLayout } = await import(
  '../src/features/events/show.model.js'
);

describe('Cancellation Breakdown & Refund Math', () => {
  it('deducts 20% ticket cancellation fee and retains non-refundable convenience fee', () => {
    const res = calculateCancellationBreakdown({
      subtotal: 500,
      discountAmount: 0,
      snacksTotal: 0,
      convenienceFee: 40,
      totalAmount: 540,
    });

    assert.equal(res.totalPaid, 540);
    assert.equal(res.cancellationFee, 100);
    assert.equal(res.nonRefundableFee, 40);
    assert.equal(res.refundAmount, 400);
    assert.equal(res.retainedAmount, 140);
  });

  it('calculates 20% fee on post-promo ticket value and refunds 100% of F&B snacks', () => {
    const res = calculateCancellationBreakdown({
      subtotal: 1000,
      discountAmount: 200,
      snacksTotal: 350,
      convenienceFee: 64,
      totalAmount: 1214,
    });

    // Effective ticket = 1000 - 200 = 800; 20% fee = 160; refund = (800 - 160) + 350 = 990
    assert.equal(res.cancellationFee, 160);
    assert.equal(res.snacksRefunded, 350);
    assert.equal(res.refundAmount, 990);
    assert.equal(res.retainedAmount, 224);
  });
});

describe('HMAC SHA-256 QR Signing & Anti-Tamper Verification', () => {
  const testSecret = 'test_hmac_secret_2026';

  it('signs and verifies an authentic QR payload cleanly', () => {
    const signed = signQrPayload(
      {
        bookingCode: 'BMS-2026-AB12CD',
        event: 'Interstellar',
        venue: 'PVR ICON (Audi 1)',
        showTime: '2026-12-20T14:30:00.000Z',
        seats: ['C4', 'C5'],
      },
      testSecret
    );

    assert.equal(signed.v, 2);
    assert.equal(typeof signed.sig, 'string');
    assert.equal(signed.sig.length, 64);

    const parsed = verifyAndParseQrInput(JSON.stringify(signed), testSecret);
    assert.equal(parsed.bookingCode, 'BMS-2026-AB12CD');
    assert.equal(parsed.isJson, true);
    assert.equal(parsed.hasSignature, true);
    assert.equal(parsed.forged, false);
  });

  it('flags tampered seat lists or forged signatures as forged=true', () => {
    const signed = signQrPayload(
      {
        bookingCode: 'BMS-2026-AB12CD',
        showTime: '2026-12-20T14:30:00.000Z',
        seats: ['C4'],
      },
      testSecret
    );

    const tamperedSeats = { ...signed, seats: ['C4', 'C5', 'C6'] };
    const res = verifyAndParseQrInput(JSON.stringify(tamperedSeats), testSecret);
    assert.equal(res.forged, true);

    assert.equal(compareHmacSignatures(signed.sig, signed.sig), true);
    assert.equal(compareHmacSignatures(signed.sig, '0'.repeat(64)), false);
  });

  it('supports plain uppercase booking code lookup for manual entry', () => {
    const parsed = verifyAndParseQrInput('  bms-2026-ff1122 ', testSecret);
    assert.equal(parsed.bookingCode, 'BMS-2026-FF1122');
    assert.equal(parsed.isJson, false);
    assert.equal(parsed.forged, false);
  });
});

describe('Show Seat Layout Generation', () => {
  it('generates seat grid with row tiers, aisles, and default available state', () => {
    const seats = generateSeatsFromLayout({
      rows: 2,
      cols: 4,
      aisles: [2],
      tiers: [
        { name: 'Recliner', rows: ['A'], price: 500 },
        { name: 'Normal', rows: ['B'], price: 220 },
      ],
    });

    assert.equal(seats.length, 8);
    const a2 = seats.find((s) => s.seatId === 'A2');
    const b3 = seats.find((s) => s.seatId === 'B3');
    assert.equal(a2.tier, 'Recliner');
    assert.equal(a2.price, 500);
    assert.equal(a2.isAisleAfter, true);
    assert.equal(b3.tier, 'Normal');
    assert.equal(b3.price, 220);
    assert.equal(b3.isAisleAfter, false);
    assert.equal(seats.every((s) => s.status === 'available'), true);
  });
});
