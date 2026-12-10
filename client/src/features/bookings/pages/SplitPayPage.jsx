import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Clock, Copy, MapPin, Ticket, Users, Wallet } from 'lucide-react';
import { useAuth } from '../../auth/context/AuthContext.jsx';
import { useToast } from '../../../shared/components/Toast.jsx';
import { formatCurrency, formatShortDate, formatShowTime } from '../../../shared/utils/formatters.js';
import { bookingsApi } from '../api/bookingsApi.js';
import { useLockTimer } from '../hooks/useLockTimer.js';

export function SplitPayPage() {
  const { splitCode } = useParams();
  const queryClient = useQueryClient();
  const { isAuthenticated, user, openAuthModal } = useAuth();
  const { showToast } = useToast();
  const [useWallet, setUseWallet] = useState(false);

  const sessionQuery = useQuery({
    queryKey: ['split-session', splitCode],
    queryFn: () => bookingsApi.getSplitSession(splitCode),
    refetchInterval: (query) => (query.state.data?.status === 'open' ? 5000 : false),
    enabled: Boolean(splitCode),
  });

  const walletQuery = useQuery({
    queryKey: ['bookings', 'wallet'],
    queryFn: bookingsApi.getWallet,
    enabled: Boolean(isAuthenticated && user?.role === 'user'),
  });

  const payMutation = useMutation({
    mutationFn: bookingsApi.paySplitShare,
    onSuccess: (res) => {
      queryClient.setQueryData(['split-session', splitCode], res.splitSession);
      queryClient.invalidateQueries({ queryKey: ['bookings', 'wallet'] });
      if (res.completed) {
        queryClient.invalidateQueries({ queryKey: ['bookings', 'my'] });
        showToast('All shares paid! Group tickets are confirmed.', 'success');
      } else {
        showToast('Your seat share has been paid!', 'success');
      }
    },
    onError: (err) => showToast(err.message, 'error'),
  });

  const split = sessionQuery.data;
  const { formattedTime } = useLockTimer(
    split?.status === 'open' ? split?.expiresAt : null,
    () => sessionQuery.refetch()
  );

  if (sessionQuery.isLoading) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center text-sm text-bms-muted">
        Loading Group Split-Pay session...
      </div>
    );
  }

  if (sessionQuery.isError || !split) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center">
        <p className="font-semibold text-bms-crimson">
          {sessionQuery.error?.message || 'Split-Pay session not found'}
        </p>
        <Link to="/" className="mt-4 inline-block text-xs font-bold text-bms-slate underline">
          Back to Events
        </Link>
      </div>
    );
  }

  const paidCount = split.participants.filter((p) => p.paid).length;
  const totalCount = split.participants.length;
  const walletBalance = walletQuery.data?.walletBalance || 0;

  return (
    <div className="mx-auto max-w-2xl px-4 py-10">
      <div className="rounded-2xl border border-gray-200 bg-white shadow-sm">
        {/* Header */}
        <div className="rounded-t-2xl bg-bms-slate p-6 text-white">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded bg-bms-crimson px-2.5 py-0.5 text-[11px] font-bold uppercase">
              <Users className="h-3.5 w-3.5" /> Group Split-Pay · {split.splitCode}
            </span>
            {split.status === 'open' && (
              <span className="inline-flex items-center gap-1 rounded bg-amber-400 px-2.5 py-0.5 font-mono text-xs font-bold text-amber-950">
                <Clock className="h-3.5 w-3.5" /> {formattedTime}
              </span>
            )}
          </div>
          <h1 className="mt-3 text-xl font-bold">{split.eventId?.title}</h1>
          <p className="mt-1 flex items-center gap-1.5 text-xs text-gray-300">
            <MapPin className="h-3.5 w-3.5 text-bms-crimson" />
            {split.venueId?.name} ({split.venueId?.screenName}) ·{' '}
            {formatShortDate(split.showId?.startTime)} · {formatShowTime(split.showId?.startTime)}
          </p>
        </div>

        <div className="space-y-5 p-6">
          {/* Status Banner */}
          {split.status === 'completed' ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-bms-green/30 bg-bms-green/10 p-4">
              <div className="flex items-center gap-2.5 text-xs font-bold text-bms-green">
                <CheckCircle2 className="h-5 w-5 shrink-0" />
                <span>
                  All {totalCount} shares paid! Booking {split.bookingCode} is confirmed.
                </span>
              </div>
              {split.bookingCode && (
                <Link
                  to={`/tickets/${split.bookingCode}`}
                  className="inline-flex items-center gap-1 rounded-md bg-bms-crimson px-3.5 py-1.5 text-xs font-bold text-white"
                >
                  <Ticket className="h-3.5 w-3.5" /> View Group Ticket
                </Link>
              )}
            </div>
          ) : split.status === 'expired' ? (
            <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-xs font-semibold text-bms-crimson">
              This Split-Pay session expired before all seats were paid. Seats returned to the pool.
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-gray-200 bg-gray-50 p-3.5 text-xs">
              <span>
                Progress: <strong>{paidCount}</strong> of <strong>{totalCount}</strong> seat shares paid
                · Total <strong>{formatCurrency(split.totalAmount)}</strong>
              </span>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(window.location.href);
                    showToast('Split-Pay invite link copied! Share with your friends.', 'success');
                  } catch {
                    showToast('Copy URL manually from browser address bar', 'info');
                  }
                }}
                className="inline-flex items-center gap-1 rounded border border-bms-slate bg-white px-3 py-1 font-bold text-bms-slate hover:bg-gray-100"
              >
                <Copy className="h-3 w-3" /> Copy Share Link
              </button>
            </div>
          )}

          {isAuthenticated && split.status === 'open' && walletBalance > 0 && (
            <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-bms-green/30 bg-bms-green/5 px-3.5 py-2.5 text-xs font-semibold text-bms-text">
              <input
                type="checkbox"
                checked={useWallet}
                onChange={(e) => setUseWallet(e.target.checked)}
                className="rounded text-bms-green focus:ring-bms-green"
              />
              <Wallet className="h-4 w-4 text-bms-green" />
              Pay my share using BMS Wallet ({formatCurrency(walletBalance)} available)
            </label>
          )}

          {/* Participant Shares List */}
          <div className="divide-y divide-gray-100 rounded-xl border border-gray-200">
            {split.participants.map((part) => (
              <div
                key={part.seatId}
                className="flex flex-wrap items-center justify-between gap-3 p-4 text-xs"
              >
                <div>
                  <p className="font-bold text-bms-text">
                    Seat {part.seatId}{' '}
                    <span className="font-normal text-bms-muted">
                      ({part.tier} · {part.label})
                    </span>
                  </p>
                  {part.paid ? (
                    <p className="mt-0.5 font-semibold text-bms-green">
                      Paid by {part.paidByName || 'Friend'}
                    </p>
                  ) : (
                    <p className="mt-0.5 text-bms-muted">Awaiting payment</p>
                  )}
                </div>

                <div className="flex items-center gap-3">
                  <span className="text-sm font-bold text-bms-text">
                    {formatCurrency(part.amount)}
                  </span>
                  {part.paid ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-bms-green/10 px-2.5 py-1 text-[11px] font-bold text-bms-green">
                      <CheckCircle2 className="h-3.5 w-3.5" /> Paid
                    </span>
                  ) : split.status === 'open' ? (
                    <button
                      type="button"
                      disabled={payMutation.isPending}
                      onClick={() => {
                        if (!isAuthenticated) {
                          openAuthModal('login');
                          return;
                        }
                        payMutation.mutate({
                          splitCode: split.splitCode,
                          seatId: part.seatId,
                          useWallet,
                        });
                      }}
                      className="rounded-md bg-bms-crimson px-3.5 py-1.5 font-bold text-white hover:bg-bms-crimson-hover disabled:opacity-60"
                    >
                      {isAuthenticated ? `Pay ${formatCurrency(part.amount)}` : 'Sign In to Pay'}
                    </button>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
