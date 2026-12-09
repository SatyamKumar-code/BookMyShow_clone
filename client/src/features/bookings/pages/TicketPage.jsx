import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, MapPin, Printer, Ticket } from 'lucide-react';
import { queryKeys } from '../../../app/queryKeys.js';
import { formatCurrency, formatShortDate, formatShowTime } from '../../../shared/utils/formatters.js';
import { bookingsApi } from '../api/bookingsApi.js';

export function TicketPage() {
  const { bookingCode } = useParams();

  const { data: booking, isLoading, isError, error } = useQuery({
    queryKey: queryKeys.bookingDetail(bookingCode),
    queryFn: () => bookingsApi.getBookingByCode(bookingCode),
    enabled: Boolean(bookingCode),
  });

  if (isLoading) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center text-sm text-bms-muted">
        Loading your M-Ticket...
      </div>
    );
  }

  if (isError || !booking) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center">
        <p className="font-semibold text-bms-crimson">{error?.message || 'Ticket not found'}</p>
        <Link to="/bookings" className="mt-4 inline-block text-sm font-semibold underline">
          Go to My Bookings
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-md px-4 py-10">
      <div className="mb-4 flex items-center justify-center gap-2 text-sm font-bold text-bms-green">
        <CheckCircle2 className="h-5 w-5" />
        Booking Confirmed!
      </div>

      {/* Perforated M-Ticket Card */}
      <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-lg">
        {/* Top Event Banner */}
        <div className="flex gap-4 bg-bms-slate p-5 text-white">
          <img
            src={booking.eventId?.posterUrl}
            alt={booking.eventId?.title}
            className="h-24 w-16 shrink-0 rounded-md object-cover shadow"
          />
          <div className="flex-1">
            <span className="rounded bg-bms-crimson px-2 py-0.5 text-[10px] font-bold uppercase">
              M-Ticket
            </span>
            <h1 className="mt-1.5 text-lg font-bold leading-snug">{booking.eventId?.title}</h1>
            <p className="mt-1 text-xs text-gray-300">
              {booking.showId?.language} · {booking.showId?.format}
            </p>
            <p className="mt-1 text-xs font-medium text-white">
              {formatShortDate(booking.showId?.startTime)} ·{' '}
              {formatShowTime(booking.showId?.startTime)}
            </p>
          </div>
        </div>

        {/* Venue & Seats */}
        <div className="space-y-3 border-b border-dashed border-gray-300 p-5 text-sm">
          <div className="flex items-start gap-2 text-xs text-bms-muted">
            <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-bms-crimson" />
            <div>
              <p className="font-semibold text-bms-text">{booking.venueId?.name}</p>
              <p>
                {booking.venueId?.screenName} · {booking.venueId?.city}
              </p>
            </div>
          </div>

          <div className="flex items-center justify-between rounded-lg bg-gray-50 px-3.5 py-2.5">
            <div>
              <p className="text-[11px] uppercase text-bms-muted">Seats</p>
              <p className="font-bold text-bms-text">
                {booking.seats?.map((s) => s.seatId).join(', ')}
              </p>
            </div>
            <div className="text-right">
              <p className="text-[11px] uppercase text-bms-muted">Total Paid</p>
              <p className="font-bold text-bms-green">{formatCurrency(booking.totalAmount)}</p>
            </div>
          </div>
        </div>

        {/* QR Code Section */}
        <div className="flex flex-col items-center p-6 text-center">
          {booking.qrCodeDataUrl ? (
            <img
              src={booking.qrCodeDataUrl}
              alt={`QR Code for ${booking.bookingCode}`}
              className="h-44 w-44 rounded-lg border border-gray-200 p-1"
            />
          ) : (
            <div className="flex h-40 w-40 items-center justify-center rounded-lg bg-gray-100 text-xs text-bms-muted">
              QR Unavailable
            </div>
          )}

          <p className="mt-3 text-[11px] uppercase tracking-wider text-bms-muted">Booking ID</p>
          <p className="font-mono text-base font-bold tracking-wide text-bms-text">
            {booking.bookingCode}
          </p>
          <p className="mt-1 text-xs text-bms-muted">
            Show this QR code at the venue entrance for contactless entry.
          </p>
        </div>
      </div>

      <div className="mt-5 flex items-center justify-center gap-3">
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-4 py-2 text-xs font-semibold text-bms-text hover:bg-gray-50"
        >
          <Printer className="h-3.5 w-3.5" /> Print Ticket
        </button>
        <Link
          to="/bookings"
          className="inline-flex items-center gap-1.5 rounded-md bg-bms-crimson px-4 py-2 text-xs font-semibold text-white hover:bg-bms-crimson-hover"
        >
          <Ticket className="h-3.5 w-3.5" /> All My Tickets
        </Link>
      </div>
    </div>
  );
}
