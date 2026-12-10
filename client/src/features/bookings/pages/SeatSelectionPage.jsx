import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, BellRing, Building2, Minus, Plus, Radio, Share2, ShieldCheck, Sparkles, Tag, Users } from 'lucide-react';
import { queryKeys } from '../../../app/queryKeys.js';
import { useToast } from '../../../shared/components/Toast.jsx';
import { MAX_SEATS_PER_BOOKING } from '../../../shared/utils/constants.js';
import { formatCurrency, formatShortDate, formatShowTime } from '../../../shared/utils/formatters.js';
import { useAuth } from '../../auth/context/AuthContext.jsx';
import { eventsApi } from '../../events/api/eventsApi.js';
import { bookingsApi } from '../api/bookingsApi.js';
import { CorporateBulkModal } from '../components/CorporateBulkModal.jsx';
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
  const [zoneQuantities, setZoneQuantities] = useState({});
  const [seatCountModalOpen, setSeatCountModalOpen] = useState(false);
  const [corporateModalOpen, setCorporateModalOpen] = useState(false);
  const [hasPromptedCount, setHasPromptedCount] = useState(false);

  const { isConnected } = useSeatSocket(showId);

  const showQuery = useQuery({
    queryKey: queryKeys.showSeats(showId),
    queryFn: () => eventsApi.getShowSeats(showId),
    enabled: Boolean(showId),
  });

  const show = showQuery.data;
  const isGaShow = show?.seatingMode === 'general_admission';

  useEffect(() => {
    if (!isGaShow && show?.seats?.length && !hasPromptedCount && !isReadOnlyRole) {
      setHasPromptedCount(true);
      setSeatCountModalOpen(true);
    }
  }, [isGaShow, show?.seats?.length, hasPromptedCount, isReadOnlyRole]);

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

  const gaSelectionsList = useMemo(() => {
    if (!isGaShow || !show?.zones) return [];
    return show.zones
      .map((z) => ({
        zoneId: z.zoneId,
        name: z.name,
        price: Number(z.price) || 0,
        quantity: Number(zoneQuantities[z.zoneId]) || 0,
      }))
      .filter((item) => item.quantity > 0);
  }, [isGaShow, show?.zones, zoneQuantities]);

  const gaTotalHeadcount = useMemo(
    () => gaSelectionsList.reduce((sum, item) => sum + item.quantity, 0),
    [gaSelectionsList]
  );

  const lockAndCheckoutMutation = useMutation({
    mutationFn: () =>
      isGaShow
        ? bookingsApi.lockZones({
            showId,
            selections: gaSelectionsList.map(({ zoneId, quantity }) => ({ zoneId, quantity })),
          })
        : bookingsApi.lockSeats({ showId, seatIds: selectedSeatIds }),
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
    if (isGaShow && show?.zones) {
      return show.zones.reduce((sum, z) => sum + (Number(z.remainingCapacity) || 0), 0);
    }
    if (!show?.seats) return 0;
    const now = Date.now();
    return show.seats.filter(
      (s) =>
        s.status === 'available' ||
        (s.status === 'locked' && s.lockExpiresAt && new Date(s.lockExpiresAt).getTime() <= now)
    ).length;
  }, [isGaShow, show?.zones, show?.seats]);

  const waitlistMutation = useMutation({
    mutationFn: () => eventsApi.joinWaitlist({ showId, seatsWanted: 2 }),
    onSuccess: (res) => showToast(res.message || 'Joined waitlist!', 'success'),
    onError: (err) => showToast(err.message, 'error'),
  });

  const resaleQuery = useQuery({
    queryKey: ['bookings', 'resale', showId],
    queryFn: () => bookingsApi.getShowResaleListings(showId),
    enabled: Boolean(showId),
  });

  const claimResaleMutation = useMutation({
    mutationFn: (bookingCode) =>
      bookingsApi.claimResaleListing({ showId, bookingCode, useWallet: true }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['bookings', 'resale', showId] });
      queryClient.invalidateQueries({ queryKey: queryKeys.myBookings });
      queryClient.invalidateQueries({ queryKey: ['bookings', 'wallet'] });
      showToast(`Claimed official resale pass ${res.bookingCode}!`, 'success');
      navigate(`/tickets/${res.bookingCode}`, { replace: true });
    },
    onError: (err) => showToast(err.message, 'error'),
  });

  const resaleListings = resaleQuery.data || [];

  const totalPrice = useMemo(() => {
    if (isGaShow) {
      return gaSelectionsList.reduce((sum, item) => sum + item.price * item.quantity, 0);
    }
    return selectedSeats.reduce((sum, s) => sum + Number(s.price), 0);
  }, [isGaShow, gaSelectionsList, selectedSeats]);

  function updateZoneQuantity(zone, delta) {
    if (isReadOnlyRole) {
      showToast('Admin and Staff accounts are in view-only mode and cannot book passes.', 'info');
      return;
    }
    setZoneQuantities((prev) => {
      const current = prev[zone.zoneId] || 0;
      const otherHeadcount = Object.entries(prev).reduce(
        (sum, [k, v]) => (k === zone.zoneId ? sum : sum + (Number(v) || 0)),
        0
      );
      const maxForZone = Math.min(
        zone.remainingCapacity || 0,
        Math.max(0, MAX_SEATS_PER_BOOKING - otherHeadcount)
      );
      const next = Math.min(maxForZone, Math.max(0, current + delta));
      return { ...prev, [zone.zoneId]: next };
    });
  }

  function handleProceed() {
    if (isGaShow ? gaTotalHeadcount === 0 : selectedSeatIds.length === 0) return;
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
              <>
                {!isGaShow && (
                  <button
                    type="button"
                    onClick={() => setSeatCountModalOpen(true)}
                    className="inline-flex items-center gap-1 rounded-full border border-bms-crimson/40 bg-bms-crimson/5 px-3 py-1 text-xs font-semibold text-bms-crimson hover:bg-bms-crimson/10"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    {selectedSeatIds.length ? `${selectedSeatIds.length} Seats` : 'Auto-Pick'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    if (!isAuthenticated) {
                      openAuthModal('login');
                      return;
                    }
                    setCorporateModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1 rounded-full border border-bms-slate/30 bg-white px-3 py-1 text-xs font-semibold text-bms-slate hover:bg-gray-50"
                >
                  <Building2 className="h-3.5 w-3.5 text-bms-crimson" />
                  7+ Bulk Quote
                </button>
              </>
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

        {!isReadOnlyRole && (isGaShow ? availableSeatsCount === 0 : show.seats?.length > 0 && availableSeatsCount === 0) && (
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

        {!isReadOnlyRole && resaleListings.length > 0 && (
          <div className="mb-6 rounded-xl border border-emerald-200 bg-emerald-50 p-4 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-emerald-900">
                <Tag className="h-4 w-4 text-emerald-600" />
                <span>Official Face-Value Resale Tickets Available (0% Markup)</span>
              </div>
              <span className="text-[11px] text-emerald-700">
                Verified QR transfer with instant seller protection
              </span>
            </div>
            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {resaleListings.map((item) => (
                <div
                  key={item.bookingCode}
                  className="flex items-center justify-between rounded-lg border border-emerald-200 bg-white px-3.5 py-2.5 text-xs"
                >
                  <div>
                    <p className="font-bold text-bms-text">
                      Seats: {(item.seats || []).map((s) => s.seatId).join(', ')}
                    </p>
                    <p className="text-[11px] text-bms-muted">
                      Face Value: <strong>{formatCurrency(item.resalePrice)}</strong> · Ref {item.bookingCode}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={claimResaleMutation.isPending}
                    onClick={() => {
                      if (!isAuthenticated) {
                        openAuthModal('login');
                        return;
                      }
                      claimResaleMutation.mutate(item.bookingCode);
                    }}
                    className="rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-60"
                  >
                    {claimResaleMutation.isPending ? 'Claiming...' : `Claim ${formatCurrency(item.resalePrice)}`}
                  </button>
                </div>
              ))}
            </div>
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

        {isGaShow ? (
          <div className="space-y-4">
            <div className="rounded-xl bg-bms-slate px-5 py-3 text-center text-xs font-bold uppercase tracking-widest text-white shadow">
              Main Stage / Arena Center · Standing &amp; General Admission Zones
            </div>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {(show.zones || []).map((zone) => {
                const qty = zoneQuantities[zone.zoneId] || 0;
                const soldOut = (zone.remainingCapacity || 0) <= 0;
                const fillPct = Math.min(
                  100,
                  Math.round(
                    (((zone.totalCapacity || 0) - (zone.remainingCapacity || 0)) /
                      Math.max(1, zone.totalCapacity || 1)) *
                      100
                  )
                );

                return (
                  <div
                    key={zone.zoneId}
                    className={`flex flex-col justify-between rounded-xl border bg-white p-5 shadow-sm transition ${
                      qty > 0 ? 'border-bms-green ring-1 ring-bms-green' : 'border-gray-200'
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="inline-flex items-center gap-1 text-base font-bold text-bms-text">
                            <Users className="h-4 w-4 text-bms-crimson" />
                            {zone.name}
                          </span>
                          <p className="mt-0.5 text-xs text-bms-muted">
                            {soldOut
                              ? 'Sold Out'
                              : `${zone.remainingCapacity} of ${zone.totalCapacity} passes available`}
                          </p>
                        </div>
                        <span className="text-lg font-extrabold text-bms-text">
                          {formatCurrency(zone.price)}
                        </span>
                      </div>

                      <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-gray-100">
                        <div
                          className={`h-full transition-all ${
                            fillPct >= 85
                              ? 'bg-bms-crimson'
                              : fillPct >= 60
                                ? 'bg-amber-500'
                                : 'bg-bms-green'
                          }`}
                          style={{ width: `${fillPct}%` }}
                        />
                      </div>
                    </div>

                    <div className="mt-4 flex items-center justify-between border-t border-gray-100 pt-3">
                      <span className="text-[11px] text-bms-muted">
                        Max {MAX_SEATS_PER_BOOKING} passes per order
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={soldOut || qty === 0 || isReadOnlyRole}
                          onClick={() => updateZoneQuantity(zone, -1)}
                          className="flex h-8 w-8 items-center justify-center rounded-md border border-gray-300 text-bms-text hover:bg-gray-100 disabled:opacity-40"
                          aria-label={`Remove ${zone.name} pass`}
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="w-6 text-center font-mono text-sm font-bold text-bms-text">
                          {qty}
                        </span>
                        <button
                          type="button"
                          disabled={
                            soldOut ||
                            isReadOnlyRole ||
                            gaTotalHeadcount >= MAX_SEATS_PER_BOOKING ||
                            qty >= (zone.remainingCapacity || 0)
                          }
                          onClick={() => updateZoneQuantity(zone, 1)}
                          className="flex h-8 w-8 items-center justify-center rounded-md border border-bms-green bg-bms-green/10 text-bms-green hover:bg-bms-green hover:text-white disabled:opacity-40"
                          aria-label={`Add ${zone.name} pass`}
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <>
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
          </>
        )}
      </div>

      {/* Sticky Bottom Checkout Bar */}
      {!isReadOnlyRole && (isGaShow ? gaTotalHeadcount > 0 : selectedSeats.length > 0) && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-gray-200 bg-white shadow-[0_-4px_20px_rgba(0,0,0,0.08)]">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3.5">
            <div>
              <p className="text-xs text-bms-muted">
                {isGaShow
                  ? `${gaTotalHeadcount} Standing Pass${gaTotalHeadcount > 1 ? 'es' : ''} Selected`
                  : `${selectedSeats.length} Seat${selectedSeats.length > 1 ? 's' : ''} Selected`}
              </p>
              <p className="text-sm font-bold text-bms-text">
                {isGaShow
                  ? gaSelectionsList.map((g) => `${g.name} × ${g.quantity}`).join(', ')
                  : selectedSeats.map((s) => s.seatId).join(', ')}
              </p>
            </div>

            <button
              type="button"
              onClick={handleProceed}
              disabled={lockAndCheckoutMutation.isPending}
              className="rounded-lg bg-bms-crimson px-8 py-3 text-sm font-bold text-white shadow transition hover:bg-bms-crimson-hover disabled:opacity-60"
            >
              {lockAndCheckoutMutation.isPending
                ? isGaShow
                  ? 'Holding Passes...'
                  : 'Locking Seats...'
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

      <CorporateBulkModal
        isOpen={corporateModalOpen}
        onClose={() => setCorporateModalOpen(false)}
        show={show}
        userEmail={user?.email || ''}
      />
    </div>
  );
}
