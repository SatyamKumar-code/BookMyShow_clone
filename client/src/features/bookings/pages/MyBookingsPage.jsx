import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRightLeft, Award, Ban, Clock, Copy, Gift, Plus, QrCode, RefreshCw, Send, Tag, Ticket, Wallet } from 'lucide-react';
import { queryKeys } from '../../../app/queryKeys.js';
import { useToast } from '../../../shared/components/Toast.jsx';
import { formatCurrency, formatShortDate, formatShowTime } from '../../../shared/utils/formatters.js';
import { bookingsApi } from '../api/bookingsApi.js';
import { CancelBookingModal } from '../components/CancelBookingModal.jsx';
import { GiftCardsPanel } from '../components/GiftCardsPanel.jsx';
import { RescheduleModal } from '../components/RescheduleModal.jsx';
import { SuperstarPassPanel } from '../components/SuperstarPassPanel.jsx';
import { SupportTicketsPanel } from '../components/SupportTicketsPanel.jsx';
import { TransferTicketModal } from '../components/TransferTicketModal.jsx';

export function MyBookingsPage() {
  const [searchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const initialTab = searchParams.get('tab');
  const initialBookingCode = searchParams.get('bookingCode') || '';

  const [activeTab, setActiveTab] = useState(
    ['upcoming', 'past', 'cancelled', 'gift-cards', 'superstar-pass', 'support'].includes(initialTab)
      ? initialTab
      : 'upcoming'
  );

  useEffect(() => {
    if (initialTab && ['upcoming', 'past', 'cancelled', 'gift-cards', 'superstar-pass', 'support'].includes(initialTab)) {
      setActiveTab(initialTab);
    }
  }, [initialTab]);
  const [selectedForCancel, setSelectedForCancel] = useState(null);
  const [selectedForReschedule, setSelectedForReschedule] = useState(null);
  const [selectedForTransfer, setSelectedForTransfer] = useState(null);
  const [showWalletLedger, setShowWalletLedger] = useState(false);
  const [showTopUpBox, setShowTopUpBox] = useState(false);
  const [topUpAmount, setTopUpAmount] = useState('500');

  const { data: bookings = [], isLoading, isError, error } = useQuery({
    queryKey: queryKeys.myBookings,
    queryFn: bookingsApi.getMyBookings,
  });

  const walletQuery = useQuery({
    queryKey: ['bookings', 'wallet'],
    queryFn: bookingsApi.getWallet,
  });

  const topUpMutation = useMutation({
    mutationFn: bookingsApi.topUpWallet,
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['bookings', 'wallet'] });
      setShowTopUpBox(false);
      showToast(
        `Added ${formatCurrency(res.transaction?.amount || topUpAmount)}! New Wallet balance: ${formatCurrency(res.walletBalance)}`,
        'success'
      );
    },
    onError: (err) => showToast(err.message, 'error'),
  });

  const cancelMutation = useMutation({
    mutationFn: bookingsApi.cancelBooking,
    onSuccess: (res) => {
      setSelectedForCancel(null);
      queryClient.invalidateQueries({ queryKey: queryKeys.myBookings });
      queryClient.invalidateQueries({ queryKey: ['bookings', 'wallet'] });
      showToast(
        `Booking cancelled! ${formatCurrency(res.refundSummary.refundAmount)} refunded to ${res.refundSummary.refundedTo}.`,
        'success'
      );
    },
    onError: (err) => showToast(err.message, 'error'),
  });

  const rescheduleMutation = useMutation({
    mutationFn: bookingsApi.rescheduleBooking,
    onSuccess: (res) => {
      setSelectedForReschedule(null);
      queryClient.invalidateQueries({ queryKey: queryKeys.myBookings });
      queryClient.invalidateQueries({ queryKey: ['bookings', 'wallet'] });
      const msg =
        res.fareSummary?.walletCreditAmount > 0
          ? `Rescheduled! ${formatCurrency(res.fareSummary.walletCreditAmount)} credited to BMS Wallet.`
          : 'Showtime & seats rescheduled! Updated QR ticket ready.';
      showToast(msg, 'success');
    },
    onError: (err) => showToast(err.message, 'error'),
  });

  const transferMutation = useMutation({
    mutationFn: bookingsApi.transferBooking,
    onSuccess: (res) => {
      setSelectedForTransfer(null);
      queryClient.invalidateQueries({ queryKey: queryKeys.myBookings });
      showToast(`Ticket ${res.bookingCode} transferred to ${res.recipientEmail}!`, 'success');
    },
    onError: (err) => showToast(err.message, 'error'),
  });

  const listResaleMutation = useMutation({
    mutationFn: bookingsApi.listForResale,
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.myBookings });
      showToast(
        `Listed ${res.bookingCode} on Official Resale at ${formatCurrency(res.resalePrice)}!`,
        'success'
      );
    },
    onError: (err) => showToast(err.message, 'error'),
  });

  const cancelResaleMutation = useMutation({
    mutationFn: bookingsApi.cancelResaleListing,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.myBookings });
      showToast('Ticket delisted from Official Resale.', 'info');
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
      <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-bms-text">My Bookings &amp; History</h1>
          <p className="text-sm text-bms-muted">
            Manage upcoming QR tickets, cancel before showtime for a refund, or review past show history.
          </p>
        </div>

        {/* BMS Wallet Summary Pill */}
        <div className="flex items-center gap-3 rounded-xl border border-bms-green/30 bg-white px-4 py-2.5 shadow-sm">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-bms-green/10 text-bms-green">
            <Wallet className="h-5 w-5" />
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-bms-muted">
              BMS Wallet Balance
            </p>
            <p className="text-base font-bold text-bms-green">
              {formatCurrency(walletQuery.data?.walletBalance || 0)}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowTopUpBox((v) => !v)}
            className="ml-2 inline-flex items-center gap-1 rounded bg-bms-green px-2.5 py-1 text-[11px] font-bold text-white hover:opacity-90"
          >
            <Plus className="h-3 w-3" /> Add Money
          </button>
          <button
            type="button"
            onClick={() => setShowWalletLedger((v) => !v)}
            className="rounded border border-gray-200 px-2.5 py-1 text-[11px] font-semibold text-bms-text hover:bg-gray-50"
          >
            {showWalletLedger ? 'Hide Ledger' : 'History'}
          </button>
        </div>
      </div>

      {showTopUpBox && (
        <div className="mb-6 rounded-xl border border-bms-green/30 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-bms-text">Top Up BMS Wallet</h2>
              <p className="text-xs text-bms-muted">
                Instant 1-tap balance for faster ticket &amp; F&amp;B checkout (₹100 – ₹10,000).
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {[250, 500, 1000, 2000].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setTopUpAmount(String(preset))}
                  className={`rounded-full border px-3 py-1 text-xs font-semibold ${
                    Number(topUpAmount) === preset
                      ? 'border-bms-green bg-bms-green text-white'
                      : 'border-gray-300 bg-white text-bms-text hover:bg-gray-50'
                  }`}
                >
                  +₹{preset}
                </button>
              ))}
              <input
                type="number"
                min={100}
                max={10000}
                value={topUpAmount}
                onChange={(e) => setTopUpAmount(e.target.value)}
                className="w-24 rounded-md border border-gray-300 px-2.5 py-1 text-xs font-bold"
              />
              <button
                type="button"
                disabled={topUpMutation.isPending}
                onClick={() => topUpMutation.mutate({ amount: Number(topUpAmount) })}
                className="rounded-md bg-bms-crimson px-4 py-1.5 text-xs font-bold text-white hover:bg-bms-crimson-hover disabled:opacity-60"
              >
                {topUpMutation.isPending ? 'Adding...' : `Add ₹${topUpAmount || 0}`}
              </button>
            </div>
          </div>
        </div>
      )}

      {showWalletLedger && (
        <div className="mb-6 rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between border-b border-gray-100 pb-2.5">
            <h2 className="text-sm font-bold text-bms-text">
              BMS Wallet Transactions ({walletQuery.data?.transactions?.length || 0})
            </h2>
            <span className="text-[11px] text-bms-muted">
              Tip: Choose BMS Wallet when cancelling tickets for 0% cancellation fee!
            </span>
          </div>
          {!walletQuery.data?.transactions?.length ? (
            <p className="py-4 text-xs text-bms-muted">
              No wallet credits or debits yet.
            </p>
          ) : (
            <div className="mt-3 divide-y divide-gray-100 text-xs">
              {walletQuery.data.transactions.slice(0, 8).map((tx) => (
                <div key={tx._id} className="flex items-center justify-between py-2">
                  <div>
                    <p className="font-semibold text-bms-text">{tx.description}</p>
                    <p className="text-[11px] text-bms-muted">
                      {formatShortDate(tx.createdAt)} · Balance after:{' '}
                      {formatCurrency(tx.balanceAfter)}
                    </p>
                  </div>
                  <span
                    className={`font-bold ${
                      tx.type === 'credit' ? 'text-bms-green' : 'text-bms-crimson'
                    }`}
                  >
                    {tx.type === 'credit' ? '+' : '-'} {formatCurrency(tx.amount)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Loyalty Tier & Refer & Earn Banner */}
      {walletQuery.data && (
        <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="flex items-center justify-between rounded-xl border border-amber-200 bg-gradient-to-r from-amber-50 to-white p-4 shadow-sm">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-amber-100 text-amber-700">
                <Award className="h-5 w-5" />
              </div>
              <div>
                <p className="flex items-center gap-2 text-xs font-bold text-bms-text">
                  <span>Loyalty Tier:</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                      walletQuery.data.loyaltyTier === 'Platinum'
                        ? 'bg-bms-slate text-white'
                        : walletQuery.data.loyaltyTier === 'Gold'
                          ? 'bg-amber-400 text-amber-950'
                          : 'bg-gray-200 text-bms-text'
                    }`}
                  >
                    {walletQuery.data.loyaltyTier}
                  </span>
                </p>
                <p className="mt-0.5 text-[11px] text-bms-muted">
                  <strong>{walletQuery.data.loyaltyPoints} pts</strong> earned (1 pt / ₹20 · Gold at 500, Platinum at 1,500)
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 rounded-xl border border-bms-crimson/25 bg-gradient-to-r from-bms-crimson/5 to-white p-4 shadow-sm">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-bms-crimson/10 text-bms-crimson">
                <Gift className="h-5 w-5" />
              </div>
              <div>
                <p className="text-xs font-bold text-bms-text">
                  Refer &amp; Earn ₹100 BMS Wallet
                </p>
                <p className="mt-0.5 text-[11px] text-bms-muted">
                  Code:{' '}
                  <strong className="font-mono text-bms-text">
                    {walletQuery.data.referralCode || '—'}
                  </strong>{' '}
                  · {walletQuery.data.referralCount || 0} friend(s) rewarded
                </p>
              </div>
            </div>
            {walletQuery.data.referralCode && (
              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(walletQuery.data.referralCode);
                    showToast('Referral code copied! Share with friends for ₹100 each.', 'success');
                  } catch {
                    showToast('Copy failed — copy code manually', 'info');
                  }
                }}
                className="inline-flex shrink-0 items-center gap-1 rounded-md border border-bms-crimson/40 bg-white px-2.5 py-1.5 text-[11px] font-bold text-bms-crimson hover:bg-bms-crimson hover:text-white"
              >
                <Copy className="h-3 w-3" /> Copy
              </button>
            )}
          </div>
        </div>
      )}

      {/* Lifecycle Tabs */}
      <div className="mb-6 border-b border-gray-200">
        <div className="flex gap-6 overflow-x-auto text-sm font-semibold">
          {[
            { id: 'upcoming', label: `Upcoming Shows (${grouped.upcoming.length})` },
            { id: 'past', label: `Past Show History (${grouped.past.length})` },
            { id: 'cancelled', label: `Cancelled & Refunded (${grouped.cancelled.length})` },
            { id: 'gift-cards', label: 'Gift Cards' },
            { id: 'superstar-pass', label: 'Superstar Pass' },
            { id: 'support', label: 'Help & Support' },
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

      {activeTab === 'gift-cards' ? (
        <GiftCardsPanel />
      ) : activeTab === 'superstar-pass' ? (
        <SuperstarPassPanel />
      ) : activeTab === 'support' ? (
        <SupportTicketsPanel bookings={bookings} defaultBookingCode={initialBookingCode} />
      ) : (
        <>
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
                    ) : booking.entryStatus === 'partially_checked_in' ? (
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold uppercase text-amber-800">
                        Partial Check-In ({booking.checkedInSeats?.length || 0}/{booking.seats?.length || 0})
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

                  {booking.canReschedule && (
                    <button
                      type="button"
                      onClick={() => setSelectedForReschedule(booking)}
                      className="inline-flex items-center gap-1 rounded-md border border-bms-slate px-3 py-1.5 text-xs font-semibold text-bms-slate hover:bg-gray-100"
                    >
                      <ArrowRightLeft className="h-3.5 w-3.5" /> Reschedule
                    </button>
                  )}

                  {booking.canTransfer && (
                    <button
                      type="button"
                      onClick={() => setSelectedForTransfer(booking)}
                      className="inline-flex items-center gap-1 rounded-md border border-gray-300 px-3 py-1.5 text-xs font-semibold text-bms-text hover:bg-gray-100"
                    >
                      <Send className="h-3.5 w-3.5" /> Transfer
                    </button>
                  )}

                  {booking.resaleStatus === 'listed' ? (
                    <button
                      type="button"
                      onClick={() => cancelResaleMutation.mutate(booking.bookingCode)}
                      disabled={cancelResaleMutation.isPending}
                      className="inline-flex items-center gap-1 rounded-md border border-amber-400 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100"
                    >
                      <Tag className="h-3.5 w-3.5" /> Delist Resale ({formatCurrency(booking.resalePrice)})
                    </button>
                  ) : (
                    booking.canListResale && (
                      <button
                        type="button"
                        onClick={() => listResaleMutation.mutate(booking.bookingCode)}
                        disabled={listResaleMutation.isPending}
                        className="inline-flex items-center gap-1 rounded-md border border-emerald-600 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-50"
                      >
                        <Tag className="h-3.5 w-3.5" /> List at Face Value
                      </button>
                    )
                  )}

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
        </>
      )}

      {selectedForCancel && (
        <CancelBookingModal
          booking={selectedForCancel}
          onClose={() => setSelectedForCancel(null)}
          onConfirm={cancelMutation.mutate}
          isSubmitting={cancelMutation.isPending}
        />
      )}

      {selectedForReschedule && (
        <RescheduleModal
          booking={selectedForReschedule}
          onClose={() => setSelectedForReschedule(null)}
          onConfirm={rescheduleMutation.mutate}
          isSubmitting={rescheduleMutation.isPending}
        />
      )}

      {selectedForTransfer && (
        <TransferTicketModal
          booking={selectedForTransfer}
          onClose={() => setSelectedForTransfer(null)}
          onConfirm={transferMutation.mutate}
          isSubmitting={transferMutation.isPending}
        />
      )}
    </div>
  );
}
