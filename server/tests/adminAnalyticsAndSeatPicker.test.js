import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

process.env.MONGO_URI ??= 'mongodb://127.0.0.1:27017/bookmyshow_test';
process.env.REDIS_URL ??= 'redis://127.0.0.1:6379';
process.env.JWT_SECRET ??= 'unit_test_secret_key_for_bookmyshow';
process.env.CLIENT_URL ??= 'http://localhost:5173';

const { computeMonthlyBookingAnalytics } = await import(
  '../src/features/admin/admin.service.js'
);
const { findBestContiguousSeats } = await import(
  '../../client/src/features/bookings/utils/seatPicker.js'
);

describe('Admin Monthly Revenue & Cancellation Analytics', () => {
  it('separates realized past-show revenue, active cancellable bookings, and cancelled retained charges', () => {
    const now = new Date('2026-12-15T12:00:00.000Z');
    const pastShow = new Date('2026-12-10T18:00:00.000Z');
    const futureShow = new Date('2026-12-20T18:00:00.000Z');

    const { monthly, enrichedBookings } = computeMonthlyBookingAnalytics(
      [
        {
          _id: 'b1',
          paymentStatus: 'paid',
          totalAmount: 1000,
          seats: [{ seatId: 'A1' }, { seatId: 'A2' }],
          showId: { startTime: pastShow },
        },
        {
          _id: 'b2',
          paymentStatus: 'paid',
          totalAmount: 600,
          seats: [{ seatId: 'B1' }],
          showId: { startTime: futureShow },
        },
        {
          _id: 'b3',
          paymentStatus: 'refunded',
          totalAmount: 540,
          refundAmount: 400,
          cancellationFee: 100,
          seats: [{ seatId: 'C1' }],
          showId: { startTime: futureShow },
        },
      ],
      now
    );

    assert.equal(monthly.realized.revenue, 1000);
    assert.equal(monthly.realized.tickets, 2);
    assert.equal(monthly.cancellable.revenue, 600);
    assert.equal(monthly.cancellable.tickets, 1);
    assert.equal(monthly.cancelled.refundedAmount, 400);
    assert.equal(monthly.cancelled.retainedCharges, 140);
    assert.equal(monthly.lockedInRevenue, 1140);
    assert.equal(monthly.projectedMonthlyRevenue, 1740);
    assert.deepEqual(
      enrichedBookings.map((b) => b.adminLifecycleStatus),
      ['realized', 'cancellable', 'cancelled']
    );
  });
});

describe('Contiguous Best Seat Picker', () => {
  const buildRow = (row, statuses) =>
    statuses.map((status, idx) => ({
      seatId: `${row}${idx + 1}`,
      row,
      number: idx + 1,
      isAisleAfter: idx === 1, // Aisle between col 2 and col 3
      status,
    }));

  it('picks contiguous seats without crossing aisles and skips blocked/booked seats', () => {
    const seats = [
      ...buildRow('A', ['available', 'available', 'available', 'available']),
      ...buildRow('B', ['blocked', 'available', 'available', 'available']),
    ];

    // Row B has ideal index, left of aisle only has 1 available seat (B1 blocked), right of aisle has B3+B4!
    const picked = findBestContiguousSeats(seats, 2);
    assert.deepEqual(picked, ['B3', 'B4']);
  });

  it('falls back to available seats when no contiguous block exists without crossing aisles', () => {
    const seats = buildRow('A', ['available', 'booked', 'available', 'blocked']);
    const picked = findBestContiguousSeats(seats, 2);
    assert.deepEqual(picked, ['A1', 'A3']);
  });
});
