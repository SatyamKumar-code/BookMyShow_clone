import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Ban, Clock, QrCode, RefreshCw, Ticket } from 'lucide-react';
import { queryKeys } from '../../../app/queryKeys.js';
import { useToast } from '../../../shared/components/Toast.jsx';
import { formatCurrency, formatShortDate, formatShowTime } from '../../../shared/utils/formatters.js';
import { bookingsApi } from '../api/bookingsApi.js';
import { CancelBookingModal } from '../components/CancelBookingModal.jsx';

export function MyBookingsPage() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const [activeTab, setActiveTab] = useState('upcoming');
  const [selectedForCancel, setSelectedForCancel] = useState(null);

  const { data: bookings = [], isLoading, isError, error } = useQuery({
    queryKey: queryKeys.myBookings,
    queryFn: bookingsApi.getMyBookings,
  });

  const cancelMutation = useMutation({
    mutationFn: bookingsApi.cancelBooking,
    onSuccess: (res) => {
      setSelectedForCancel(null);
      queryClient.invalidateQueries({ queryKey: queryKeys.myBookings });
      showToast(
        `Booking cancelled! ${formatCurrency(res.refundSummary.refundAmount)} refunded to ${res.refundSummary.refundedTo}.`,
        'success'
      );
    },
    onError: (err) => showToast(err.message, 'error'),
  });

  const grouped = useMemo(() => {
    const upcoming = [];
    const past = [];
    const cancelled = [];

    for (const b of bookings) {
      if (b.lifecycleStatus === 'cancelled' || b.paymentStatus === 'refunded') {
        cancelled.push(b);
      } else if (b.lifecycleStatus === 'past') {
        past.push(b);
      } else {
        upcoming.push(b);
      }
    }

    return { upcoming, past, cancelled };
  }, [bookings]);

  const currentList = grouped[activeTab] || [];

  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-bms-text">My Bookings &amp; History</h1>
        <p className="text-sm text-bms-muted">
          Manage upcoming QR tickets, cancel before showtime for a refund, or review past show history.
        </p>
      </div>

      {/* Lifecycle Tabs */}
      <div className="mb-6 border-b border-gray-200">
        <div className="flex gap-6 overflow-x-auto text-sm font-semibold">
          {[
            { id: 'upcoming', label: `Upcoming Shows (${grouped.upcoming.length})` },
            { id: 'past', label: `Past Show History (${grouped.past.length})` },
            { id: 'cancelled', label: `Cancelled & Refunded (${grouped.cancelled.length})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`whitespace-nowrap border-b-2 pb-3 transition ${
                activeTab === tab.id
                  ? 'border-bms-crimson text-bms-crimson'
                  : 'border-transparent text-bms-muted hover:text-bms-text'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {isLoading && <p className="text-sm text-bms-muted">Loading your bookings...</p>}

      {isError && (
        <div className="rounded-lg border border-bms-crimson/30 bg-white p-4 text-sm text-bms-crimson">
          {error.message}
        </div>
      )}

      {!isLoading && !isError && currentList.length === 0 && (
        <div className="rounded-xl border border-gray-200 bg-white p-12 text-center shadow-sm">
          <Ticket className="mx-auto h-10 w-10 text-gray-300" />
          <h2 className="mt-3 text-base font-bold text-bms-text">
            {activeTab === 'upcoming'
              ? 'No upcoming tickets'
              : activeTab === 'past'
                ? 'No past shows watched yet'
                : 'No cancelled bookings'}
          </h2>
          <p className="mt-1 text-xs text-bms-muted">
            {activeTab === 'upcoming'
              ? 'Pick a movie or live event and lock your favorite seats in real time.'
              : 'Your completed and refunded booking records appear here automatically.'}
          </p>
          {activeTab === 'upcoming' && (
            <Link
              to="/"
              className="mt-4 inline-block rounded-md bg-bms-crimson px-5 py-2 text-xs font-semibold text-white hover:bg-bms-crimson-hover"
            >
              Explore Events
            </Link>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {currentList.map((booking) => {
          const isCancelled = booking.paymentStatus === 'refunded';
          const isPast = booking.lifecycleStatus === 'past';

          return (
            <div
              key={booking._id}
              className="flex gap-4 rounded-xl border border-gray-200 bg-white p-4 shadow-sm"
            >
              <img
                src={booking.eventId?.posterUrl}
                alt={booking.eventId?.title}
                className="h-32 w-20 shrink-0 rounded-md object-cover bg-gray-100"
              />

              <div className="flex flex-1 flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-bold text-bms-muted">
                      {booking.bookingCode}
                    </span>
                    {isCancelled ? (
                      <span className="rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-bold uppercase text-bms-crimson">
                        Refunded
                      </span>
                    ) : booking.entryStatus === 'checked_in' ? (
                      <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-800">
                        Checked In · Attended
                      </span>
                    ) : booking.entryStatus === 'missed' ? (
                      <span className="rounded-full bg-orange-100 px-2 py-0.5 text-[10px] font-bold uppercase text-orange-800">
                        Missed Show
                      </span>
                    ) : isPast ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-gray-100 px-2 py-0.5 text-[10px] font-bold uppercase text-bms-muted">
                        <Clock className="h-3 w-3" /> Show Completed
                      </span>
                    ) : (
                      <span className="rounded-full bg-bms-green/10 px-2 py-0.5 text-[10px] font-bold uppercase text-bms-green">
                        Confirmed
                      </span>
                    )}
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

                  {isCancelled && (
                    <div className="mt-1.5 rounded bg-red-50 px-2 py-1 text-[11px] text-bms-muted">
                      <span className="inline-flex items-center gap-1 font-semibold text-bms-green">
                        <RefreshCw className="h-3 w-3" /> Refunded{' '}
                        {formatCurrency(booking.refundAmount)}
                      </span>{' '}
                      (Fee: {formatCurrency(booking.cancellationFee)}) to{' '}
                      <strong>{booking.paymentMethodLabel || 'Original Method'}</strong>
                    </div>
                  )}
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <Link
                    to={`/tickets/${booking.bookingCode}`}
                    className="inline-flex items-center gap-1.5 rounded-md bg-bms-crimson px-3 py-1.5 text-xs font-semibold text-white hover:bg-bms-crimson-hover"
                  >
                    <QrCode className="h-3.5 w-3.5" />{' '}
                    {isCancelled ? 'View Refund Receipt' : 'View QR Ticket'}
                  </Link>

                  {booking.canCancel && (
                    <button
                      type="button"
                      onClick={() => setSelectedForCancel(booking)}
                      className="inline-flex items-center gap-1 rounded-md border border-bms-crimson px-3 py-1.5 text-xs font-semibold text-bms-crimson hover:bg-bms-crimson/10"
                    >
                      <Ban className="h-3.5 w-3.5" /> Cancel &amp; Refund
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {selectedForCancel && (
        <CancelBookingModal
          booking={selectedForCancel}
          onClose={() => setSelectedForCancel(null)}
          onConfirm={cancelMutation.mutate}
          isSubmitting={cancelMutation.isPending}
        />
      )}
    </div>
  );
}
