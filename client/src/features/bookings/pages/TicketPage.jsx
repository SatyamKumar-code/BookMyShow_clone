import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Ban, CheckCircle2, Clock, LayoutDashboard, MapPin, Printer, Share2, Ticket } from 'lucide-react';
import { queryKeys } from '../../../app/queryKeys.js';
import { useToast } from '../../../shared/components/Toast.jsx';
import { formatCurrency, formatShortDate, formatShowTime } from '../../../shared/utils/formatters.js';
import { useAuth } from '../../auth/context/AuthContext.jsx';
import { bookingsApi } from '../api/bookingsApi.js';
import { CancelBookingModal } from '../components/CancelBookingModal.jsx';

export function TicketPage() {
  const { bookingCode } = useParams();
  const queryClient = useQueryClient();
  const { isAdmin } = useAuth();
  const { showToast } = useToast();
  const [cancelOpen, setCancelOpen] = useState(false);

  const { data: booking, isLoading, isError, error } = useQuery({
    queryKey: queryKeys.bookingDetail(bookingCode),
    queryFn: () => bookingsApi.getBookingByCode(bookingCode),
    enabled: Boolean(bookingCode),
  });

  const cancelMutation = useMutation({
    mutationFn: bookingsApi.cancelBooking,
    onSuccess: (res) => {
      setCancelOpen(false);
      queryClient.setQueryData(queryKeys.bookingDetail(bookingCode), res.booking);
      queryClient.invalidateQueries({ queryKey: queryKeys.myBookings });
      queryClient.invalidateQueries({ queryKey: ['bookings', 'wallet'] });
      showToast(
        `Ticket cancelled. ${formatCurrency(res.refundSummary.refundAmount)} refunded to ${res.refundSummary.refundedTo}.`,
        'success'
      );
    },
    onError: (err) => showToast(err.message, 'error'),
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

  const isCancelled = booking.paymentStatus === 'refunded';
  const isPastShow = booking.lifecycleStatus === 'past';
  const isCheckedIn = booking.entryStatus === 'checked_in';
  const isPartiallyCheckedIn = booking.entryStatus === 'partially_checked_in';
  const isMissedShow = booking.entryStatus === 'missed';

  async function handleSharePass() {
    if (!booking) return;
    const summaryText = `🎬 ${booking.eventId?.title}\n📍 ${booking.venueId?.name} (${booking.venueId?.screenName})\n🗓 ${formatShortDate(
      booking.showId?.startTime
    )} at ${formatShowTime(booking.showId?.startTime)}\n💺 Seats: ${booking.seats
      ?.map((s) => s.seatId)
      .join(', ')}\n🎟 Booking ID: ${booking.bookingCode}`;

    try {
      if (navigator.share) {
        await navigator.share({
          title: `M-Ticket: ${booking.eventId?.title}`,
          text: summaryText,
          url: window.location.href,
        });
      } else if (navigator.clipboard) {
        await navigator.clipboard.writeText(`${summaryText}\n${window.location.href}`);
        showToast('Ticket summary copied to clipboard!', 'success');
      }
    } catch {
      // User dismissed share sheet
    }
  }

  return (
    <div className="mx-auto max-w-md px-4 py-10">
      {isCancelled ? (
        <div className="mb-4 flex items-center justify-center gap-2 text-sm font-bold text-bms-crimson">
          <Ban className="h-5 w-5" />
          Ticket Cancelled &amp; Refunded
        </div>
      ) : isCheckedIn ? (
        <div className="mb-4 flex items-center justify-center gap-2 text-sm font-bold text-emerald-700">
          <CheckCircle2 className="h-5 w-5" />
          Checked In — Entry Verified
        </div>
      ) : isPartiallyCheckedIn ? (
        <div className="mb-4 flex items-center justify-center gap-2 text-sm font-bold text-amber-700">
          <CheckCircle2 className="h-5 w-5" />
          Partially Checked In ({booking.checkedInSeats?.length || 0}/{booking.seats?.length || 0} seats)
        </div>
      ) : isMissedShow ? (
        <div className="mb-4 flex items-center justify-center gap-2 text-sm font-bold text-orange-700">
          <Clock className="h-5 w-5" />
          Missed Show (Entry Closed After Half-Time)
        </div>
      ) : isPastShow ? (
        <div className="mb-4 flex items-center justify-center gap-2 text-sm font-bold text-bms-muted">
          <Clock className="h-5 w-5" />
          Show Completed (Past History)
        </div>
      ) : (
        <div className="mb-4 flex items-center justify-center gap-2 text-sm font-bold text-bms-green">
          <CheckCircle2 className="h-5 w-5" />
          Booking Confirmed!
        </div>
      )}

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
            <span
              className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                isCancelled ? 'bg-gray-500' : 'bg-bms-crimson'
              }`}
            >
              {isCancelled ? 'Cancelled' : 'M-Ticket'}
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
              <p className="text-[11px] uppercase text-bms-muted">
                {isCancelled ? 'Refunded' : 'Total Paid'}
              </p>
              <p className={`font-bold ${isCancelled ? 'text-bms-crimson' : 'text-bms-green'}`}>
                {formatCurrency(isCancelled ? booking.refundAmount : booking.totalAmount)}
              </p>
            </div>
          </div>

          <p className="text-[11px] text-bms-muted">
            Paid via: <strong className="text-bms-text">{booking.paymentMethodLabel || 'UPI'}</strong>
            {booking.promoCode && (
              <span className="ml-2 font-semibold text-bms-green">
                · Promo {booking.promoCode} (-{formatCurrency(booking.discountAmount)})
              </span>
            )}
          </p>

          {booking.snacks?.length > 0 && (
            <div className="rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs">
              <p className="font-bold text-amber-950">Pre-ordered Food &amp; Beverages:</p>
              <p className="mt-0.5 text-amber-900">
                {booking.snacks.map((s) => `${s.name} × ${s.quantity}`).join(', ')} (
                {formatCurrency(booking.snacksTotal)})
              </p>
            </div>
          )}
        </div>

        {/* QR Code OR Refund Receipt Section */}
        {isCancelled ? (
          <div className="space-y-2 bg-red-50/40 p-6 text-center text-xs">
            <p className="font-bold text-bms-crimson">This ticket is no longer valid for entry</p>
            <p className="text-bms-muted">
              Cancellation Fee: <strong>{formatCurrency(booking.cancellationFee)}</strong> · Net
              Refunded: <strong className="text-bms-green">{formatCurrency(booking.refundAmount)}</strong>
            </p>
            <p className="text-bms-muted">
              Refunded to: <strong>{booking.paymentMethodLabel || 'Original Payment Source'}</strong>
            </p>
            {booking.razorpayRefundId && (
              <p className="font-mono text-[11px] text-bms-muted">
                Refund Ref: {booking.razorpayRefundId}
              </p>
            )}
          </div>
        ) : (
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
              {isCheckedIn
                ? 'This ticket has already been scanned and checked in at the gate.'
                : isPartiallyCheckedIn
                  ? `Checked in: ${booking.checkedInSeats?.join(', ') || '-'}. Remaining guests can scan this same QR pass at the gate.`
                  : isMissedShow
                    ? 'Show half-time has passed without gate check-in. Entry is closed (Missed Show).'
                    : isPastShow
                      ? 'This showtime has already concluded.'
                      : 'Show this QR code at the venue entrance (opens 30 mins before showtime).'}
            </p>
          </div>
        )}
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
        {!isCancelled && (
          <>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-4 py-2 text-xs font-semibold text-bms-text hover:bg-gray-50"
            >
              <Printer className="h-3.5 w-3.5" /> Print Ticket
            </button>
            <button
              type="button"
              onClick={handleSharePass}
              className="inline-flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-4 py-2 text-xs font-semibold text-bms-text hover:bg-gray-50"
            >
              <Share2 className="h-3.5 w-3.5 text-bms-crimson" /> Share Pass
            </button>
          </>
        )}

        {!isAdmin && booking.canCancel && (
          <button
            type="button"
            onClick={() => setCancelOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-md border border-bms-crimson bg-white px-4 py-2 text-xs font-semibold text-bms-crimson hover:bg-bms-crimson/10"
          >
            <Ban className="h-3.5 w-3.5" /> Cancel Ticket
          </button>
        )}

        {isAdmin ? (
          <Link
            to="/admin"
            className="inline-flex items-center gap-1.5 rounded-md bg-bms-slate px-4 py-2 text-xs font-semibold text-white hover:bg-bms-slate-dark"
          >
            <LayoutDashboard className="h-3.5 w-3.5" /> Back to Admin Studio
          </Link>
        ) : (
          <Link
            to="/bookings"
            className="inline-flex items-center gap-1.5 rounded-md bg-bms-crimson px-4 py-2 text-xs font-semibold text-white hover:bg-bms-crimson-hover"
          >
            <Ticket className="h-3.5 w-3.5" /> All My Tickets
          </Link>
        )}
      </div>

      {!isAdmin && cancelOpen && (
        <CancelBookingModal
          booking={booking}
          onClose={() => setCancelOpen(false)}
          onConfirm={cancelMutation.mutate}
          isSubmitting={cancelMutation.isPending}
        />
      )}
    </div>
  );
}
