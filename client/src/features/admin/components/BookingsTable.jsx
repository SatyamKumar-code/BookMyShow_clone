import { formatCurrency, formatShortDate, formatShowTime } from '../../../shared/utils/formatters.js';

export function BookingsTable({ bookings }) {
  if (!bookings?.length) {
    return (
      <div className="rounded-xl border border-gray-200 bg-white p-10 text-center text-sm text-bms-muted shadow-sm">
        No ticket bookings recorded yet. Once users book seats, live transactions appear here.
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-gray-200 text-left text-sm">
          <thead className="bg-gray-50 text-xs font-semibold uppercase text-bms-muted">
            <tr>
              <th className="px-4 py-3">Booking Code</th>
              <th className="px-4 py-3">Customer</th>
              <th className="px-4 py-3">Event &amp; Venue</th>
              <th className="px-4 py-3">Seats</th>
              <th className="px-4 py-3">Amount</th>
              <th className="px-4 py-3">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {bookings.map((booking) => {
              const seatList = booking.seats?.map((s) => s.seatId).join(', ') || '-';
              const statusColor =
                booking.paymentStatus === 'paid'
                  ? 'bg-bms-green/10 text-bms-green'
                  : booking.paymentStatus === 'pending'
                    ? 'bg-amber-100 text-amber-700'
                    : 'bg-red-100 text-bms-crimson';

              return (
                <tr key={booking._id} className="hover:bg-gray-50/60">
                  <td className="whitespace-nowrap px-4 py-3 font-mono text-xs font-semibold text-bms-text">
                    {booking.bookingCode}
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-medium text-bms-text">{booking.userId?.name || 'Guest'}</p>
                    <p className="text-xs text-bms-muted">{booking.userId?.email}</p>
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-medium text-bms-text">{booking.eventId?.title || 'Event'}</p>
                    <p className="text-xs text-bms-muted">
                      {booking.venueId?.name} ·{' '}
                      {booking.showId?.startTime
                        ? `${formatShortDate(booking.showId.startTime)}, ${formatShowTime(
                            booking.showId.startTime
                          )}`
                        : ''}
                    </p>
                  </td>
                  <td className="px-4 py-3 text-xs font-medium text-bms-text">{seatList}</td>
                  <td className="whitespace-nowrap px-4 py-3 font-semibold text-bms-text">
                    {formatCurrency(booking.totalAmount)}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3">
                    <span
                      className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${statusColor}`}
                    >
                      {booking.paymentStatus}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
