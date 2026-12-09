import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

process.env.MONGO_URI ??= 'mongodb://127.0.0.1:27017/bookmyshow_test';
process.env.REDIS_URL ??= 'redis://127.0.0.1:6379';
process.env.JWT_SECRET ??= 'unit_test_secret_key_for_bookmyshow';
process.env.CLIENT_URL ??= 'http://localhost:5173';

const {
  getShowScanWindow,
  evaluateEntryWindow,
  resolveEffectiveEntryStatus,
} = await import('../src/features/bookings/entryWindow.js');
const {
  checkStaffVenueAccess,
  groupUpcomingShowsByDay,
} = await import('../src/features/staff/staff.service.js');

describe('Show Entry Window & Missed-Show Lifecycle', () => {
  const showStart = new Date('2026-12-20T18:00:00.000Z');
  const duration = 120; // 2 hours -> half-time = 19:00, opens at 17:30

  it('rejects scans more than 30 minutes before showtime as too_early', () => {
    const check = evaluateEntryWindow(
      showStart,
      duration,
      new Date('2026-12-20T17:29:00.000Z')
    );
    assert.equal(check.state, 'too_early');
  });

  it('opens scanning at exactly 30 minutes before showtime through half-time', () => {
    const atOpen = evaluateEntryWindow(
      showStart,
      duration,
      new Date('2026-12-20T17:30:00.000Z')
    );
    const atHalf = evaluateEntryWindow(
      showStart,
      duration,
      new Date('2026-12-20T19:00:00.000Z')
    );
    assert.equal(atOpen.state, 'open');
    assert.equal(atHalf.state, 'open');
  });

  it('closes entry as missed after show half-time', () => {
    const afterHalf = evaluateEntryWindow(
      showStart,
      duration,
      new Date('2026-12-20T19:01:00.000Z')
    );
    assert.equal(afterHalf.state, 'missed');
  });

  it('resolves lazy effective entryStatus preserving partially_checked_in and auto-missing stale pending', () => {
    const { halfTimeAt } = getShowScanWindow(showStart, duration);
    const pastHalf = new Date(halfTimeAt.getTime() + 60 * 1000);

    assert.equal(
      resolveEffectiveEntryStatus(
        { paymentStatus: 'paid', entryStatus: 'partially_checked_in', showId: { startTime: showStart }, eventId: { durationMinutes: 120 } },
        pastHalf
      ),
      'partially_checked_in'
    );

    assert.equal(
      resolveEffectiveEntryStatus(
        { paymentStatus: 'paid', entryStatus: 'pending', showId: { startTime: showStart }, eventId: { durationMinutes: 120 } },
        pastHalf
      ),
      'missed'
    );

    assert.equal(
      resolveEffectiveEntryStatus({ paymentStatus: 'refunded', entryStatus: 'pending' }, pastHalf),
      'cancelled'
    );
  });
});

describe('Staff Venue Isolation & 7-Day Schedule Grouping', () => {
  it('blocks staff without an assigned venue or scanning tickets from another venue', () => {
    const unassigned = checkStaffVenueAccess(
      { role: 'staff', assignedVenueId: null },
      { _id: 'venue-1', name: 'PVR Orion', city: 'Bengaluru' }
    );
    assert.equal(unassigned.allowed, false);
    assert.equal(unassigned.code, 'NO_VENUE_ASSIGNED');

    const wrongVenue = checkStaffVenueAccess(
      {
        role: 'staff',
        assignedVenueId: 'venue-1',
        assignedVenue: { name: 'PVR Orion', city: 'Bengaluru' },
      },
      { _id: 'venue-2', name: 'INOX Phoenix', city: 'Mumbai' }
    );
    assert.equal(wrongVenue.allowed, false);
    assert.equal(wrongVenue.code, 'WRONG_VENUE');

    const rightVenue = checkStaffVenueAccess(
      { role: 'staff', assignedVenueId: 'venue-1' },
      { _id: 'venue-1', name: 'PVR Orion', city: 'Bengaluru' }
    );
    assert.equal(rightVenue.allowed, true);
  });

  it('allows admins to validate tickets across all venues', () => {
    const res = checkStaffVenueAccess(
      { role: 'admin', assignedVenueId: null },
      { _id: 'venue-99', name: 'Any Theater' }
    );
    assert.equal(res.allowed, true);
  });

  it('groups upcoming shows day-wise with accurate booked ticket totals', () => {
    const days = groupUpcomingShowsByDay([
      {
        _id: 's1',
        startTime: new Date(2026, 11, 21, 14, 0, 0),
        city: 'Mumbai',
        format: '2D',
        language: 'Hindi',
        eventId: { title: 'Movie A', category: 'Movie' },
        venueId: { name: 'PVR Juhu', screenName: 'Audi 1' },
        seats: [{ status: 'booked' }, { status: 'available' }, { status: 'booked' }],
      },
      {
        _id: 's2',
        startTime: new Date(2026, 11, 21, 18, 0, 0),
        city: 'Mumbai',
        format: 'IMAX',
        language: 'English',
        eventId: { title: 'Movie B', category: 'Movie' },
        venueId: { name: 'PVR Juhu', screenName: 'Audi 2' },
        seats: [{ status: 'booked' }, { status: 'available' }],
      },
    ]);

    assert.equal(days.length, 1);
    assert.equal(days[0].date, '2026-12-21');
    assert.equal(days[0].totalBookedTickets, 3);
    assert.equal(days[0].totalCapacity, 5);
    assert.equal(days[0].shows.length, 2);
  });
});
