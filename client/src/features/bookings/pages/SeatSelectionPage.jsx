import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, BellRing, Radio, Share2, ShieldCheck, Sparkles } from 'lucide-react';
import { queryKeys } from '../../../app/queryKeys.js';
import { useToast } from '../../../shared/components/Toast.jsx';
import { MAX_SEATS_PER_BOOKING } from '../../../shared/utils/constants.js';
import { formatCurrency, formatShortDate, formatShowTime } from '../../../shared/utils/formatters.js';
import { useAuth } from '../../auth/context/AuthContext.jsx';
import { eventsApi } from '../../events/api/eventsApi.js';
import { bookingsApi } from '../api/bookingsApi.js';
import { SeatCountModal } from '../components/SeatCountModal.jsx';
import { SeatGrid } from '../components/SeatGrid.jsx';
import { SeatLegend } from '../components/SeatLegend.jsx';
import { TheaterScreen } from '../components/TheaterScreen.jsx';
import { useSeatSocket } from '../hooks/useSeatSocket.js';
import { findBestContiguousSeats } from '../utils/seatPicker.js';

export function SeatSelectionPage() {
  const { showId } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user, isAuthenticated, isAdmin, isStaff, openAuthModal } = useAuth();
  const isReadOnlyRole = isAdmin || isStaff;
  const { showToast } = useToast();

  const [selectedSeatIds, setSelectedSeatIds] = useState([]);
  const [seatCountModalOpen, setSeatCountModalOpen] = useState(false);
  const [hasPromptedCount, setHasPromptedCount] = useState(false);

  const { isConnected } = useSeatSocket(showId);

  const showQuery = useQuery({
    queryKey: queryKeys.showSeats(showId),
    queryFn: () => eventsApi.getShowSeats(showId),
    enabled: Boolean(showId),
  });

  const show = showQuery.data;

  useEffect(() => {
    if (show?.seats?.length && !hasPromptedCount && !isReadOnlyRole) {
      setHasPromptedCount(true);
      setSeatCountModalOpen(true);
    }
  }, [show?.seats?.length, hasPromptedCount, isReadOnlyRole]);

  function handleAutoPickSeats(desiredCount) {
    if (!show?.seats) return;
    const picked = findBestContiguousSeats(show.seats, desiredCount, user?.id);
    setSelectedSeatIds(picked);
    setSeatCountModalOpen(false);
    if (picked.length > 0) {
      showToast(`Selected ${picked.join(', ')}`, 'success');
    } else {
      showToast('No seats available to auto-pick for this show', 'info');
    }
  }

  // Automatically remove seats from local selection if another user locks or books them
  useEffect(() => {
    if (!show?.seats || selectedSeatIds.length === 0) return;

    const now = Date.now();
    const unavailableSelected = [];

    for (const seatId of selectedSeatIds) {
      const seat = show.seats.find((s) => s.seatId === seatId);
      if (!seat) continue;

      const isBooked = seat.status === 'booked';
      const isLockedByOther =
        seat.status === 'locked' &&
        seat.lockExpiresAt &&
        new Date(seat.lockExpiresAt).getTime() > now &&
        seat.lockedBy?.toString() !== user?.id;

      if (isBooked || isLockedByOther) {
        unavailableSelected.push(seatId);
      }
    }

    if (unavailableSelected.length > 0) {
      setSelectedSeatIds((prev) => prev.filter((id) => !unavailableSelected.includes(id)));
      showToast(
        `Seat(s) ${unavailableSelected.join(', ')} were just taken by another viewer.`,
        'error'
      );
    }
  }, [show, selectedSeatIds, user?.id, showToast]);

  const lockAndCheckoutMutation = useMutation({
    mutationFn: () => bookingsApi.lockSeats({ showId, seatIds: selectedSeatIds }),
    onSuccess: (lockResult) => {
      navigate('/checkout', {
        state: {
          lockData: {
            showId,
            seats: lockResult.lockedSeats,
            subtotal: lockResult.subtotal,
            convenienceFee: lockResult.convenienceFee,
            lockExpiresAt: lockResult.lockExpiresAt,
            show: {
              _id: show._id,
              startTime: show.startTime,
              format: show.format,
              language: show.language,
              event: show.event,
              venue: show.venue,
            },
          },
        },
      });
    },
    onError: (err) => {
      showToast(err.message, 'error');
      queryClient.invalidateQueries({ queryKey: queryKeys.showSeats(showId) });
    },
  });

  function handleToggleSeat(seat) {
    if (isReadOnlyRole) {
      showToast('Admin and Staff accounts are in view-only mode and cannot book seats.', 'info');
      return;
    }
    setSelectedSeatIds((prev) => {
      if (prev.includes(seat.seatId)) {
        return prev.filter((id) => id !== seat.seatId);
      }
      if (prev.length >= MAX_SEATS_PER_BOOKING) {
        showToast(`Maximum ${MAX_SEATS_PER_BOOKING} seats allowed per booking`, 'info');
        return prev;
      }
      return [...prev, seat.seatId];
    });
  }

  const selectedSeats = useMemo(() => {
    if (!show?.seats) return [];
    const set = new Set(selectedSeatIds);
    return show.seats.filter((s) => set.has(s.seatId));
  }, [show?.seats, selectedSeatIds]);

  const availableSeatsCount = useMemo(() => {
    if (!show?.seats) return 0;
    const now = Date.now();
    return show.seats.filter(
      (s) =>
        s.status === 'available' ||
        (s.status === 'locked' && s.lockExpiresAt && new Date(s.lockExpiresAt).getTime() <= now)
    ).length;
  }, [show?.seats]);

  const waitlistMutation = useMutation({
    mutationFn: () => eventsApi.joinWaitlist({ showId, seatsWanted: 2 }),
    onSuccess: (res) => showToast(res.message || 'Joined waitlist!', 'success'),
    onError: (err) => showToast(err.message, 'error'),
  });

  const totalPrice = useMemo(
    () => selectedSeats.reduce((sum, s) => sum + Number(s.price), 0),
    [selectedSeats]
  );

  function handleProceed() {
    if (selectedSeatIds.length === 0) return;
    if (!isAuthenticated) {
      openAuthModal('login');
      return;
    }
    lockAndCheckoutMutation.mutate();
  }

  if (showQuery.isLoading) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-16 text-center text-sm text-bms-muted">
        Loading auditorium seat layout...
      </div>
    );
  }

  if (showQuery.isError || !show) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <p className="font-semibold text-bms-crimson">
          {showQuery.error?.message || 'Showtime not found'}
        </p>
        <Link to="/" className="mt-4 inline-block text-sm font-semibold text-bms-slate underline">
          Return Home
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-[calc(100vh-140px)] pb-28">
      {/* Show Header Strip */}
      <div className="border-b border-gray-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-3.5">
          <div className="flex items-center gap-3">
            <Link
              to={`/events/${show.event?._id}`}
              className="rounded-full p-1.5 text-bms-muted hover:bg-gray-100 hover:text-bms-text"
              aria-label="Back to showtimes"
            >
              <ArrowLeft className="h-5 w-5" />
            </Link>
            <div>
              <h1 className="text-base font-bold text-bms-text sm:text-lg">
                {show.event?.title}
                <span className="ml-2 rounded bg-gray-100 px-2 py-0.5 text-xs font-semibold text-bms-muted">
                  {show.format} · {show.language}
                </span>
              </h1>
              <p className="text-xs text-bms-muted">
                {show.venue?.name} ({show.venue?.screenName}) · {formatShortDate(show.startTime)},{' '}
                {formatShowTime(show.startTime)}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={async () => {
                try {
                  const shareText = `Join me for ${show.event?.title} at ${show.venue?.name} (${formatShowTime(
                    show.startTime
                  )})${selectedSeatIds.length ? ` — looking at seats ${selectedSeatIds.join(', ')}` : ''}!`;
                  if (navigator.share) {
                    await navigator.share({ title: show.event?.title, text: shareText, url: window.location.href });
                  } else if (navigator.clipboard) {
                    await navigator.clipboard.writeText(`${shareText} ${window.location.href}`);
                    showToast('Showtime invite link copied!', 'success');
                  }
                } catch {
                  // Ignore cancelled share
                }
              }}
              className="inline-flex items-center gap-1 rounded-full border border-gray-200 bg-white px-3 py-1 text-xs font-semibold text-bms-text hover:bg-gray-50"
            >
              <Share2 className="h-3.5 w-3.5 text-bms-crimson" />
              Share Show
            </button>
            {!isReadOnlyRole && (
              <button
                type="button"
                onClick={() => setSeatCountModalOpen(true)}
                className="inline-flex items-center gap-1 rounded-full border border-bms-crimson/40 bg-bms-crimson/5 px-3 py-1 text-xs font-semibold text-bms-crimson hover:bg-bms-crimson/10"
              >
                <Sparkles className="h-3.5 w-3.5" />
                {selectedSeatIds.length ? `${selectedSeatIds.length} Seats` : 'Auto-Pick'}
              </button>
            )}
            <div className="flex items-center gap-2 rounded-full border border-gray-200 bg-gray-50 px-3 py-1 text-xs">
              <Radio
                className={`h-3.5 w-3.5 ${
                  isConnected ? 'text-bms-green animate-pulse' : 'text-gray-400'
                }`}
              />
              <span className="font-medium text-bms-text">
                {isConnected ? 'Live Seats Connected' : 'Connecting...'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Seat Map Workspace */}
      <div className="mx-auto max-w-6xl px-4 py-8">
        {isReadOnlyRole && (
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-bms-slate/20 bg-white px-5 py-3 text-xs shadow-sm">
            <div className="flex items-center gap-2 text-bms-slate">
              <ShieldCheck className="h-4 w-4 text-bms-crimson" />
              <span>
                <strong>
                  {isAdmin ? 'Admin Control Mode' : 'Staff Gate View'} (Read-Only):
                </strong>{' '}
                You can monitor live booked and locked seats here. Ticket booking is disabled.
              </span>
            </div>
            <Link
              to={isAdmin ? '/admin' : '/staff'}
              className="rounded bg-bms-slate px-3 py-1.5 font-semibold text-white hover:bg-bms-slate-dark"
            >
              {isAdmin ? 'Open Admin Studio' : 'Open Gate Scanner'}
            </Link>
          </div>
        )}

        {!isReadOnlyRole && show.seats?.length > 0 && availableSeatsCount === 0 && (
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-5 py-3.5 text-xs">
            <div className="flex items-center gap-2 text-amber-900">
              <BellRing className="h-4 w-4 text-amber-600" />
              <span>
                <strong>Show Housefull!</strong> Join the waitlist to get notified immediately if
                another user cancels their tickets.
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                if (!isAuthenticated) {
                  openAuthModal('login');
                  return;
                }
                waitlistMutation.mutate();
              }}
              disabled={waitlistMutation.isPending}
              className="rounded-md bg-amber-600 px-4 py-1.5 font-semibold text-white hover:bg-amber-700 disabled:opacity-60"
            >
              {waitlistMutation.isPending ? 'Joining...' : 'Notify Me (Waitlist)'}
            </button>
          </div>
        )}

        {show.pricingMeta?.enabled && show.pricingMeta?.badgeLabel && (
          <div
            className={`mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border px-5 py-2.5 text-xs font-semibold shadow-sm ${
              show.pricingMeta.appliedRule === 'early_bird'
                ? 'border-bms-green/30 bg-bms-green/10 text-bms-green'
                : show.pricingMeta.appliedRule === 'standard'
                  ? 'border-gray-200 bg-white text-bms-text'
                  : 'border-amber-300 bg-amber-50 text-amber-900'
            }`}
          >
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4" />
              <span>Dynamic Pricing Active: {show.pricingMeta.badgeLabel}</span>
            </div>
            <span className="text-[11px] font-medium opacity-80">
              Current Auditorium Occupancy: {show.pricingMeta.occupancyPercent}%
            </span>
          </div>
        )}

        <TheaterScreen />

        <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm sm:p-8">
          <SeatGrid
            seats={show.seats}
            selectedSeatIds={isReadOnlyRole ? [] : selectedSeatIds}
            currentUserId={user?.id}
            onToggleSeat={handleToggleSeat}
          />
        </div>

        <div className="mt-6 flex justify-center">
          <SeatLegend />
        </div>
      </div>

      {/* Sticky Bottom Checkout Bar */}
      {!isReadOnlyRole && selectedSeats.length > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-gray-200 bg-white shadow-[0_-4px_20px_rgba(0,0,0,0.08)]">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3.5">
            <div>
              <p className="text-xs text-bms-muted">
                {selectedSeats.length} Seat{selectedSeats.length > 1 ? 's' : ''} Selected
              </p>
              <p className="text-sm font-bold text-bms-text">
                {selectedSeats.map((s) => s.seatId).join(', ')}
              </p>
            </div>

            <button
              type="button"
              onClick={handleProceed}
              disabled={lockAndCheckoutMutation.isPending}
              className="rounded-lg bg-bms-crimson px-8 py-3 text-sm font-bold text-white shadow transition hover:bg-bms-crimson-hover disabled:opacity-60"
            >
              {lockAndCheckoutMutation.isPending
                ? 'Locking Seats...'
                : `Pay ${formatCurrency(totalPrice)}`}
            </button>
          </div>
        </div>
      )}

      <SeatCountModal
        isOpen={seatCountModalOpen}
        initialCount={selectedSeatIds.length || 2}
        onClose={() => setSeatCountModalOpen(false)}
        onConfirm={handleAutoPickSeats}
      />
    </div>
  );
}
