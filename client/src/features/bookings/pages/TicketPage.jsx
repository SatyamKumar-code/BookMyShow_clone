import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRightLeft, Ban, CalendarPlus, CheckCircle2, Clock, Coffee, FileText, LayoutDashboard, LifeBuoy, MapPin, Printer, Send, Share2, Tag, Ticket, X } from 'lucide-react';
import { queryKeys } from '../../../app/queryKeys.js';
import { useToast } from '../../../shared/components/Toast.jsx';
import { buildTicketIcsContent } from '../../../shared/utils/calendarPass.js';
import { buildGstInvoiceBreakdown } from '../../../shared/utils/taxInvoice.js';
import { formatCurrency, formatShortDate, formatShowTime } from '../../../shared/utils/formatters.js';
import { useAuth } from '../../auth/context/AuthContext.jsx';
import { bookingsApi } from '../api/bookingsApi.js';
import { CancelBookingModal } from '../components/CancelBookingModal.jsx';
import { ConcessionOrderModal } from '../components/ConcessionOrderModal.jsx';
import { RescheduleModal } from '../components/RescheduleModal.jsx';
import { TransferTicketModal } from '../components/TransferTicketModal.jsx';

export function TicketPage() {
  const { bookingCode } = useParams();
  const queryClient = useQueryClient();
  const { isAdmin } = useAuth();
  const { showToast } = useToast();
  const [cancelOpen, setCancelOpen] = useState(false);
  const [rescheduleOpen, setRescheduleOpen] = useState(false);
  const [transferOpen, setTransferOpen] = useState(false);
  const [concessionOpen, setConcessionOpen] = useState(false);
  const [invoiceOpen, setInvoiceOpen] = useState(false);

  const { data: booking, isLoading, isError, error } = useQuery({
    queryKey: queryKeys.bookingDetail(bookingCode),
    queryFn: () => bookingsApi.getBookingByCode(bookingCode),
    enabled: Boolean(bookingCode),
  });

  const concessionsQuery = useQuery({
    queryKey: ['bookings', bookingCode, 'concessions'],
    queryFn: () => bookingsApi.getBookingConcessions(bookingCode),
    enabled: Boolean(bookingCode && booking?.paymentStatus === 'paid'),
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

  const rescheduleMutation = useMutation({
    mutationFn: bookingsApi.rescheduleBooking,
    onSuccess: (res) => {
      setRescheduleOpen(false);
      queryClient.setQueryData(queryKeys.bookingDetail(bookingCode), res.booking);
      queryClient.invalidateQueries({ queryKey: queryKeys.myBookings });
      queryClient.invalidateQueries({ queryKey: ['bookings', 'wallet'] });
      const msg =
        res.fareSummary?.walletCreditAmount > 0
          ? `Showtime swapped! ${formatCurrency(res.fareSummary.walletCreditAmount)} added to BMS Wallet.`
          : 'Showtime swapped! QR ticket updated.';
      showToast(msg, 'success');
    },
    onError: (err) => showToast(err.message, 'error'),
  });

  const transferMutation = useMutation({
    mutationFn: bookingsApi.transferBooking,
    onSuccess: (res) => {
      setTransferOpen(false);
      queryClient.invalidateQueries({ queryKey: queryKeys.myBookings });
      showToast(
        `Ticket ${res.bookingCode} transferred to ${res.recipientEmail}. Previous QR invalidated.`,
        'success'
      );
    },
    onError: (err) => showToast(err.message, 'error'),
  });

  const listResaleMutation = useMutation({
    mutationFn: bookingsApi.listForResale,
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.bookingDetail(bookingCode) });
      queryClient.invalidateQueries({ queryKey: queryKeys.myBookings });
      showToast(`Listed on Official Resale at ${formatCurrency(res.resalePrice)}.`, 'success');
    },
    onError: (err) => showToast(err.message, 'error'),
  });

  const cancelResaleMutation = useMutation({
    mutationFn: bookingsApi.cancelResaleListing,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.bookingDetail(bookingCode) });
      queryClient.invalidateQueries({ queryKey: queryKeys.myBookings });
      showToast('Ticket delisted from Official Resale.', 'info');
    },
    onError: (err) => showToast(err.message, 'error'),
  });

  const concessionOrderMutation = useMutation({
    mutationFn: bookingsApi.createConcessionOrder,
    onSuccess: (res) => {
      setConcessionOpen(false);
      queryClient.invalidateQueries({ queryKey: ['bookings', bookingCode, 'concessions'] });
      queryClient.invalidateQueries({ queryKey: ['bookings', 'wallet'] });
      showToast(
        `Snacks ordered! Code ${res.order.orderCode} · Pickup PIN: ${res.order.pickupPin}`,
        'success'
      );
    },
    onError: (err) => showToast(err.message, 'error'),
  });

  const concessionOrders = concessionsQuery.data || [];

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
              className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${isCancelled ? 'bg-gray-500' : 'bg-bms-crimson'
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

          {concessionOrders.length > 0 && (
            <div className="space-y-2 rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-2.5 text-xs">
              <p className="font-bold text-emerald-950">Post-Booking Concession Orders:</p>
              {concessionOrders.map((ord) => (
                <div
                  key={ord.orderCode}
                  className="flex flex-wrap items-center justify-between gap-2 rounded border border-emerald-200 bg-white px-2.5 py-2"
                >
                  <div>
                    <p className="font-semibold text-bms-text">
                      {ord.items.map((i) => `${i.name} × ${i.quantity}`).join(', ')}
                    </p>
                    <p className="text-[11px] text-bms-muted">
                      {ord.orderCode} ·{' '}
                      {ord.deliveryMode === 'in_seat'
                        ? `Seat Delivery (${ord.seatLabel})`
                        : 'Counter Pickup'}{' '}
                      · PIN: <strong className="font-mono text-bms-text">{ord.pickupPin}</strong>
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                      ord.status === 'ready'
                        ? 'bg-emerald-600 text-white'
                        : ord.status === 'delivered'
                          ? 'bg-gray-200 text-gray-700'
                          : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {ord.status}
                  </span>
                </div>
              ))}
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

            {!isAdmin && booking.friendPasses?.length > 1 && (
              <div className="mt-4 w-full rounded-lg border border-gray-200 bg-gray-50 p-3 text-left">
                <p className="text-[11px] font-bold uppercase text-bms-muted">
                  Share Individual Friend Seat Passes
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {booking.friendPasses.map((fp) => (
                    <button
                      key={fp.seatId}
                      type="button"
                      onClick={async () => {
                        const url = `${window.location.origin}${fp.path}`;
                        try {
                          await navigator.clipboard.writeText(url);
                          showToast(`Copied Friend Pass link for Seat ${fp.seatId}!`, 'success');
                        } catch {
                          showToast('Copy failed — copy pass link manually', 'info');
                        }
                      }}
                      className="inline-flex items-center gap-1 rounded border border-bms-slate/30 bg-white px-2.5 py-1 text-[11px] font-semibold text-bms-slate hover:bg-bms-slate hover:text-white"
                    >
                      <Share2 className="h-3 w-3" /> Seat {fp.seatId}
                    </button>
                  ))}
                </div>
              </div>
            )}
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
              onClick={() => setInvoiceOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-4 py-2 text-xs font-semibold text-bms-text hover:bg-gray-50"
            >
              <FileText className="h-3.5 w-3.5 text-bms-slate" /> GST Invoice
            </button>
            {!isAdmin && booking.paymentStatus === 'paid' && booking.entryStatus !== 'missed' && (
              <button
                type="button"
                onClick={() => setConcessionOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-md border border-amber-400 bg-amber-50 px-4 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100"
              >
                <Coffee className="h-3.5 w-3.5 text-amber-600" /> Order Snacks
              </button>
            )}
            {!isAdmin && (
              <Link
                to={`/bookings?tab=support&bookingCode=${booking.bookingCode}`}
                className="inline-flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-4 py-2 text-xs font-semibold text-bms-text hover:bg-gray-50"
              >
                <LifeBuoy className="h-3.5 w-3.5 text-amber-600" /> Report Issue
              </Link>
            )}
            <button
              type="button"
              onClick={handleSharePass}
              className="inline-flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-4 py-2 text-xs font-semibold text-bms-text hover:bg-gray-50"
            >
              <Share2 className="h-3.5 w-3.5 text-bms-crimson" /> Share Pass
            </button>
            <button
              type="button"
              onClick={() => {
                const ics = buildTicketIcsContent(booking);
                if (!ics) return;
                const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
                const url = window.URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.setAttribute('download', `${booking.bookingCode}.ics`);
                document.body.appendChild(a);
                a.click();
                a.remove();
                window.URL.revokeObjectURL(url);
                showToast('Calendar invite (.ics) downloaded!', 'success');
              }}
              className="inline-flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-4 py-2 text-xs font-semibold text-bms-text hover:bg-gray-50"
            >
              <CalendarPlus className="h-3.5 w-3.5 text-bms-green" /> Calendar (.ics)
            </button>
          </>
        )}

        {!isAdmin && booking.canReschedule && (
          <button
            type="button"
            onClick={() => setRescheduleOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-md border border-bms-slate bg-white px-4 py-2 text-xs font-semibold text-bms-slate hover:bg-gray-50"
          >
            <ArrowRightLeft className="h-3.5 w-3.5" /> Reschedule
          </button>
        )}

        {!isAdmin && booking.canTransfer && (
          <button
            type="button"
            onClick={() => setTransferOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-4 py-2 text-xs font-semibold text-bms-text hover:bg-gray-50"
          >
            <Send className="h-3.5 w-3.5" /> Transfer
          </button>
        )}

        {!isAdmin && booking.resaleStatus === 'listed' && (
          <button
            type="button"
            onClick={() => cancelResaleMutation.mutate(booking.bookingCode)}
            disabled={cancelResaleMutation.isPending}
            className="inline-flex items-center gap-1.5 rounded-md border border-amber-400 bg-amber-50 px-4 py-2 text-xs font-semibold text-amber-800 hover:bg-amber-100"
          >
            <Tag className="h-3.5 w-3.5" /> Delist Resale
          </button>
        )}

        {!isAdmin && booking.canListResale && (
          <button
            type="button"
            onClick={() => listResaleMutation.mutate(booking.bookingCode)}
            disabled={listResaleMutation.isPending}
            className="inline-flex items-center gap-1.5 rounded-md border border-emerald-600 bg-white px-4 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-50"
          >
            <Tag className="h-3.5 w-3.5" /> List at Face Value
          </button>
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

      {!isAdmin && rescheduleOpen && (
        <RescheduleModal
          booking={booking}
          onClose={() => setRescheduleOpen(false)}
          onConfirm={rescheduleMutation.mutate}
          isSubmitting={rescheduleMutation.isPending}
        />
      )}

      {!isAdmin && transferOpen && (
        <TransferTicketModal
          booking={booking}
          onClose={() => setTransferOpen(false)}
          onConfirm={transferMutation.mutate}
          isSubmitting={transferMutation.isPending}
        />
      )}

      {!isAdmin && concessionOpen && (
        <ConcessionOrderModal
          booking={booking}
          onClose={() => setConcessionOpen(false)}
          onConfirm={concessionOrderMutation.mutate}
          isSubmitting={concessionOrderMutation.isPending}
        />
      )}

      {invoiceOpen && (
        <GstInvoiceModal booking={booking} onClose={() => setInvoiceOpen(false)} />
      )}
    </div>
  );
}

function GstInvoiceModal({ booking, onClose }) {
  const invoice = buildGstInvoiceBreakdown(booking);
  if (!invoice) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      onClick={onClose}
    >
      <div
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl bg-white p-6 text-xs text-bms-text shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between border-b border-gray-200 pb-3">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-bms-crimson">
              Tax Invoice · SAC {invoice.sacCode}
            </p>
            <h2 className="mt-0.5 text-base font-bold">{invoice.invoiceNumber}</h2>
            <p className="text-[11px] text-bms-muted">
              Issued {formatShortDate(invoice.issuedAt)} · Booking {booking.bookingCode}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1 text-bms-muted hover:bg-gray-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-2 rounded-lg border border-gray-200 bg-gray-50 p-3.5">
          <p className="font-bold">{booking.eventId?.title}</p>
          <p className="text-bms-muted">
            {booking.venueId?.name} ({booking.venueId?.screenName}) · {booking.venueId?.city}
          </p>
          <p className="text-bms-muted">
            Seats: <strong>{booking.seats?.map((s) => s.seatId).join(', ')}</strong> · Showtime:{' '}
            {formatShortDate(booking.showId?.startTime)} {formatShowTime(booking.showId?.startTime)}
          </p>
          {(invoice.companyName || invoice.customerGstin) && (
            <p className="border-t border-dashed border-gray-300 pt-1.5 text-[11px] font-semibold text-bms-slate">
              B2B Buyer: {invoice.companyName || 'Corporate Customer'}
              {invoice.customerGstin ? ` · GSTIN: ${invoice.customerGstin}` : ''}
            </p>
          )}
        </div>

        <div className="mt-4 divide-y divide-gray-100 rounded-lg border border-gray-200">
          <div className="flex justify-between px-3.5 py-2">
            <span>Ticket Face Value (Net of Promo)</span>
            <span className="font-semibold">{formatCurrency(invoice.ticketNetSubtotal)}</span>
          </div>
          <div className="px-3.5 py-2">
            <div className="flex justify-between">
              <span>Convenience Fee Base Value</span>
              <span className="font-semibold">{formatCurrency(invoice.feeBase)}</span>
            </div>
            <div className="mt-0.5 flex justify-between text-[11px] text-bms-muted">
              <span>CGST (9%) + SGST (9%) on Convenience Fee</span>
              <span>
                {formatCurrency(invoice.feeCgst)} + {formatCurrency(invoice.feeSgst)}
              </span>
            </div>
          </div>
          {invoice.snacksGross > 0 && (
            <div className="px-3.5 py-2">
              <div className="flex justify-between">
                <span>Food &amp; Beverages Base Value</span>
                <span className="font-semibold">{formatCurrency(invoice.snacksBase)}</span>
              </div>
              <div className="mt-0.5 flex justify-between text-[11px] text-bms-muted">
                <span>CGST (2.5%) + SGST (2.5%) on F&amp;B</span>
                <span>
                  {formatCurrency(invoice.snacksCgst)} + {formatCurrency(invoice.snacksSgst)}
                </span>
              </div>
            </div>
          )}
          <div className="flex justify-between bg-gray-50 px-3.5 py-2 font-semibold">
            <span>Total GST Collected (CGST + SGST)</span>
            <span>{formatCurrency(invoice.totalTax)}</span>
          </div>
          <div className="flex justify-between bg-bms-slate/5 px-3.5 py-2.5 text-sm font-bold">
            <span>Invoice Total</span>
            <span className="text-bms-crimson">{formatCurrency(invoice.grandTotal)}</span>
          </div>
        </div>

        <div className="mt-3 space-y-1 text-[11px] text-bms-muted">
          {invoice.passFeeSaved > 0 && (
            <p className="font-semibold text-bms-green">
              Superstar Pass Convenience Fee Waived: {formatCurrency(invoice.passFeeSaved)}
            </p>
          )}
          {invoice.giftCardAmountUsed > 0 && (
            <p>
              Gift Card ({invoice.giftCardCode}): -{formatCurrency(invoice.giftCardAmountUsed)}
            </p>
          )}
          {invoice.walletAmountUsed > 0 && (
            <p>BMS Wallet Used: -{formatCurrency(invoice.walletAmountUsed)}</p>
          )}
          <p>
            Payment Rail: <strong>{booking.paymentMethodLabel || 'Online'}</strong> · Ref:{' '}
            <span className="font-mono">{booking.razorpayPaymentId || 'N/A'}</span>
          </p>
        </div>

        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-gray-300 px-4 py-2 font-semibold hover:bg-gray-50"
          >
            Close
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-md bg-bms-crimson px-4 py-2 font-bold text-white hover:bg-bms-crimson-hover"
          >
            <Printer className="h-3.5 w-3.5" /> Print / Save PDF
          </button>
        </div>
      </div>
    </div>
  );
}
