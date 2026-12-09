import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { QrCode, Ticket } from 'lucide-react';
import { queryKeys } from '../../../app/queryKeys.js';
import { formatCurrency, formatShortDate, formatShowTime } from '../../../shared/utils/formatters.js';
import { bookingsApi } from '../api/bookingsApi.js';

export function MyBookingsPage() {
  const { data: bookings = [], isLoading, isError, error } = useQuery({
    queryKey: queryKeys.myBookings,
    queryFn: bookingsApi.getMyBookings,
  });

  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-bms-text">My Bookings</h1>
        <p className="text-sm text-bms-muted">
          Access your confirmed QR tickets and upcoming show details.
        </p>
      </div>

      {isLoading && <p className="text-sm text-bms-muted">Loading your bookings...</p>}

      {isError && (
        <div className="rounded-lg border border-bms-crimson/30 bg-white p-4 text-sm text-bms-crimson">
          {error.message}
        </div>
      )}

      {!isLoading && !isError && bookings.length === 0 && (
        <div className="rounded-xl border border-gray-200 bg-white p-12 text-center shadow-sm">
          <Ticket className="mx-auto h-10 w-10 text-gray-300" />
          <h2 className="mt-3 text-base font-bold text-bms-text">No tickets booked yet</h2>
          <p className="mt-1 text-xs text-bms-muted">
            Pick a movie or live event and lock your favorite seats in real time.
          </p>
          <Link
            to="/"
            className="mt-4 inline-block rounded-md bg-bms-crimson px-5 py-2 text-xs font-semibold text-white hover:bg-bms-crimson-hover"
          >
            Explore Events
          </Link>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {bookings.map((booking) => (
          <div
            key={booking._id}
            className="flex gap-4 rounded-xl border border-gray-200 bg-white p-4 shadow-sm"
          >
            <img
              src={booking.eventId?.posterUrl}
              alt={booking.eventId?.title}
              className="h-28 w-20 shrink-0 rounded-md object-cover bg-gray-100"
            />

            <div className="flex flex-1 flex-col justify-between">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] font-bold text-bms-muted">
                    {booking.bookingCode}
                  </span>
                  <span className="rounded-full bg-bms-green/10 px-2 py-0.5 text-[10px] font-bold uppercase text-bms-green">
                    Confirmed
                  </span>
                </div>

                <h3 className="mt-1 line-clamp-1 text-base font-bold text-bms-text">
                  {booking.eventId?.title}
                </h3>
                <p className="text-xs text-bms-muted">
                  {booking.venueId?.name} ({booking.venueId?.screenName})
                </p>
                <p className="mt-0.5 text-xs text-bms-text">
                  {formatShortDate(booking.showId?.startTime)} ·{' '}
                  {formatShowTime(booking.showId?.startTime)}
                </p>
                <p className="mt-1 text-xs font-semibold text-bms-text">
                  Seats: {booking.seats?.map((s) => s.seatId).join(', ')} ·{' '}
                  {formatCurrency(booking.totalAmount)}
                </p>
              </div>

              <div className="mt-3">
                <Link
                  to={`/tickets/${booking.bookingCode}`}
                  className="inline-flex items-center gap-1.5 rounded-md bg-bms-crimson px-3 py-1.5 text-xs font-semibold text-white hover:bg-bms-crimson-hover"
                >
                  <QrCode className="h-3.5 w-3.5" /> View QR Ticket
                </Link>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
