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
  computeBoxOfficeCharts,
  findOverlappingShow,
} = await import('../src/features/admin/admin.service.js');
const {
  resolveShowPricingContext,
  computeDynamicSeatPrice,
} = await import('../src/features/events/pricingEngine.js');
const { getSeatViewQuality } = await import(
  '../../client/src/features/bookings/utils/seatPicker.js'
);

describe('BMS Wallet 0%-Fee Instant Refund Breakdown', () => {
  it('waives the 20% cancellation fee when refundDestination is wallet', () => {
    const booking = {
      subtotal: 1000,
      discountAmount: 100,
      snacksTotal: 250,
      convenienceFee: 72,
      totalAmount: 1222,
    };

    const walletRes = calculateCancellationBreakdown(booking, 'wallet');
    assert.equal(walletRes.cancellationFee, 0);
    assert.equal(walletRes.refundAmount, 1150); // (1000 - 100) + 250
    assert.equal(walletRes.refundDestination, 'wallet');

    const origRes = calculateCancellationBreakdown(booking, 'original');
    assert.equal(origRes.cancellationFee, 180); // 20% of 900
    assert.equal(origRes.refundAmount, 970); // (900 - 180) + 250
  });
});

describe('Screen Conflict Guard (Duration + 20-Min Buffer)', () => {
  const existingShows = [
    {
      startTime: new Date('2026-12-22T14:00:00.000Z'),
      durationMinutes: 150, // Ends at 16:30 + 20m buffer = 16:50
      isCancelled: false,
      eventId: { title: 'Interstellar', durationMinutes: 150 },
    },
    {
      startTime: new Date('2026-12-22T10:00:00.000Z'),
      durationMinutes: 120,
      isCancelled: true, // Cancelled shows must NOT block screen
      eventId: { title: 'Cancelled Show', durationMinutes: 120 },
    },
  ];

  it('detects overlap inside show runtime or 20-min turnover buffer', () => {
    const conflict = findOverlappingShow({
      candidateStart: new Date('2026-12-22T16:40:00.000Z'),
      candidateDurationMinutes: 120,
      existingShows,
    });
    assert.ok(conflict);
    assert.equal(conflict.eventId.title, 'Interstellar');
  });

  it('allows scheduling after runtime + turnover buffer and ignores cancelled shows', () => {
    const afterBuffer = findOverlappingShow({
      candidateStart: new Date('2026-12-22T16:50:00.000Z'),
      candidateDurationMinutes: 120,
      existingShows,
    });
    assert.equal(afterBuffer, null);

    const overCancelled = findOverlappingShow({
      candidateStart: new Date('2026-12-22T10:30:00.000Z'),
      candidateDurationMinutes: 90,
      existingShows,
    });
    assert.equal(overCancelled, null);
  });
});

describe('Dynamic Pricing Engine (Early-Bird & High-Demand Surge)', () => {
  it('keeps fixed base price when dynamic pricing is disabled', () => {
    const computed = computeDynamicSeatPrice({
      basePrice: 400,
      show: {
        startTime: new Date('2026-12-25T18:00:00.000Z'),
        pricingConfig: { enabled: false },
        seats: [{ status: 'booked' }],
      },
      now: new Date('2026-12-20T12:00:00.000Z'),
    });

    assert.equal(computed.effectivePrice, 400);
    assert.equal(computed.appliedRule, 'standard');
  });

  it('applies 15% early-bird discount when show is >48h away and low occupancy', () => {
    const now = new Date('2026-12-20T12:00:00.000Z');
    const show = {
      startTime: new Date('2026-12-23T18:00:00.000Z'), // 78h away
      pricingConfig: {
        enabled: true,
        earlyBirdDiscountPercent: 15,
        earlyBirdHoursBefore: 48,
        surgeThresholdPercent: 70,
        surgeMultiplierPercent: 15,
      },
      seats: [
        { status: 'booked' },
        { status: 'available' },
        { status: 'available' },
        { status: 'available' },
      ], // 25% full
    };

    const computed = computeDynamicSeatPrice({ basePrice: 400, show, now });
    assert.equal(computed.appliedRule, 'early_bird');
    assert.equal(computed.effectivePrice, 340);
  });

  it('prioritizes high-demand surge when occupancy crosses threshold', () => {
    const now = new Date('2026-12-20T12:00:00.000Z');
    const show = {
      startTime: new Date('2026-12-23T18:00:00.000Z'),
      pricingConfig: {
        enabled: true,
        earlyBirdDiscountPercent: 15,
        earlyBirdHoursBefore: 48,
        surgeThresholdPercent: 70,
        surgeMultiplierPercent: 15,
      },
      seats: [
        { status: 'booked' },
        { status: 'booked' },
        { status: 'booked' },
        { status: 'available' },
      ], // 75% full
    };

    const ctx = resolveShowPricingContext(show, now);
    const computed = computeDynamicSeatPrice({ basePrice: 400, context: ctx });
    assert.equal(computed.appliedRule, 'high_demand_surge');
    assert.equal(computed.effectivePrice, 460);
  });
});

describe('Seat View Quality & Box Office Chart Aggregation', () => {
  it('assigns sightline quality tags based on auditorium geometry', () => {
    assert.equal(
      getSeatViewQuality({
        seat: { seatId: 'D6', number: 6, isAisleAfter: false },
        rowIndex: 3,
        totalRows: 8,
        maxCol: 12,
      }),
      'Sweet Spot Acoustic · Center'
    );

    assert.equal(
      getSeatViewQuality({
        seat: { seatId: 'C1', number: 1, isAisleAfter: true },
        rowIndex: 2,
        totalRows: 8,
        maxCol: 12,
      }),
      'Aisle Easy-Exit'
    );
  });

  it('computes daily revenue, top performers, F&B attach rate, and promo totals', () => {
    const charts = computeBoxOfficeCharts([
      {
        paymentStatus: 'paid',
        totalAmount: 1000,
        snacksTotal: 250,
        promoCode: 'BMS100',
        discountAmount: 100,
        seats: [{ seatId: 'A1' }, { seatId: 'A2' }],
        eventId: { _id: 'ev1', title: 'Interstellar', category: 'Movie' },
        createdAt: new Date(2026, 11, 5, 14, 0, 0),
      },
      {
        paymentStatus: 'paid',
        totalAmount: 500,
        snacksTotal: 0,
        promoCode: '',
        discountAmount: 0,
        seats: [{ seatId: 'B1' }],
        eventId: { _id: 'ev2', title: 'Crimson Heist', category: 'Movie' },
        createdAt: new Date(2026, 11, 5, 18, 0, 0),
      },
    ]);

    assert.equal(charts.dailyRevenueSeries.length, 1);
    assert.equal(charts.dailyRevenueSeries[0].day, '05');
    assert.equal(charts.dailyRevenueSeries[0].revenue, 1500);
    assert.equal(charts.topEvents[0].title, 'Interstellar');
    assert.equal(charts.fbAttachStats.attachRatePercent, 50);
    assert.equal(charts.fbAttachStats.snacksRevenue, 250);
    assert.equal(charts.promoRedemptionStats.promoUsedCount, 1);
    assert.equal(charts.promoRedemptionStats.totalDiscountGiven, 100);
  });
});
