import { useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Eye, Radio, X } from 'lucide-react';
import { getSocket } from '../../../app/socketClient.js';
import { useToast } from '../../../shared/components/Toast.jsx';
import { formatCurrency, formatShortDate, formatShowTime } from '../../../shared/utils/formatters.js';
import { TheaterScreen } from '../../bookings/components/TheaterScreen.jsx';
import { adminApi } from '../api/adminApi.js';

export function ShowSeatInspectorModal({ showId, onClose }) {
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const inspectorQuery = useQuery({
    queryKey: ['admin', 'show-inspector', showId],
    queryFn: () => adminApi.getShowSeatInspector(showId),
    enabled: Boolean(showId),
  });

  const blockMutation = useMutation({
    mutationFn: ({ seatId, block }) =>
      adminApi.toggleSeatBlock(showId, { seatIds: [seatId], block }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'show-inspector', showId] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'shows'] });
      showToast(
        res.status === 'blocked'
          ? `Blocked ${res.seatIds.join(', ')} (VIP / Maintenance Hold)`
          : `Released ${res.seatIds.join(', ')} back to Available`,
        'success'
      );
    },
    onError: (err) => showToast(err.message, 'error'),
  });

  useEffect(() => {
    if (!showId) return undefined;
    const socket = getSocket();
    if (!socket.connected) {
      socket.connect();
    }

    const joinRoom = () => socket.emit('show:join', { showId });
    const refresh = (payload) => {
      if (payload?.showId === showId) {
        queryClient.invalidateQueries({ queryKey: ['admin', 'show-inspector', showId] });
      }
    };

    if (socket.connected) joinRoom();
    socket.on('connect', joinRoom);
    socket.on('seat:locked', refresh);
    socket.on('seat:unlocked', refresh);
    socket.on('seat:booked', refresh);
    socket.on('seat:blocked', refresh);

    return () => {
      socket.emit('show:leave', { showId });
      socket.off('connect', joinRoom);
      socket.off('seat:locked', refresh);
      socket.off('seat:unlocked', refresh);
      socket.off('seat:booked', refresh);
      socket.off('seat:blocked', refresh);
    };
  }, [showId, queryClient]);

  const show = inspectorQuery.data?.show;
  const bookedSeatDetails = inspectorQuery.data?.bookedSeatDetails || {};
  const bookedCustomers = inspectorQuery.data?.bookedCustomers || [];

  const { summary, tierGroups, bookedSeatList } = useMemo(() => {
    const seats = show?.seats || [];
    const now = Date.now();
    let booked = 0;
    let locked = 0;
    let blocked = 0;
    let available = 0;
    const bookedIds = [];

    const groups = [];
    const tierMap = new Map();

    for (const seat of seats) {
      const isLockedActive =
        seat.status === 'locked' &&
        seat.lockExpiresAt &&
        new Date(seat.lockExpiresAt).getTime() > now;

      if (seat.status === 'booked') {
        booked += 1;
        bookedIds.push(seat.seatId);
      } else if (seat.status === 'blocked') {
        blocked += 1;
      } else if (isLockedActive) {
        locked += 1;
      } else {
        available += 1;
      }

      const key = `${seat.tier}::${seat.price}`;
      if (!tierMap.has(key)) {
        const g = { tier: seat.tier, price: seat.price, rowsMap: new Map() };
        tierMap.set(key, g);
        groups.push(g);
      }
      const g = tierMap.get(key);
      if (!g.rowsMap.has(seat.row)) g.rowsMap.set(seat.row, []);
      g.rowsMap.get(seat.row).push({ ...seat, isLockedActive });
    }

    const total = seats.length;
    const occupancy = total > 0 ? ((booked / total) * 100).toFixed(1) : '0.0';

    return {
      summary: { total, booked, locked, blocked, available, occupancy },
      tierGroups: groups.map((g) => ({
        tier: g.tier,
        price: g.price,
        rows: Array.from(g.rowsMap.entries()).map(([rowLabel, rowSeats]) => ({
          rowLabel,
          seats: rowSeats.sort((a, b) => a.number - b.number),
        })),
      })),
      bookedSeatList: bookedIds,
    };
  }, [show]);

  if (!showId) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
      onClick={onClose}
    >
      <div
        className="max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between border-b border-gray-100 pb-3">
          <div>
            <div className="flex items-center gap-2">
              <Eye className="h-5 w-5 text-bms-crimson" />
              <h2 className="text-lg font-bold text-bms-text">
                Live Show Seat Inspector
              </h2>
              <span className="inline-flex items-center gap-1 rounded-full bg-bms-green/10 px-2 py-0.5 text-[10px] font-bold text-bms-green">
                <Radio className="h-3 w-3 animate-pulse" /> Live
              </span>
            </div>
            {show && (
              <p className="mt-1 text-xs text-bms-muted">
                <strong>{show.event?.title}</strong> · {show.venue?.name} ({show.venue?.screenName}) ·{' '}
                {formatShortDate(show.startTime)} {formatShowTime(show.startTime)}
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1 text-bms-muted hover:bg-gray-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {inspectorQuery.isLoading && (
          <p className="py-12 text-center text-sm text-bms-muted">Loading seat map...</p>
        )}

        {inspectorQuery.isError && (
          <p className="py-8 text-center text-sm text-bms-crimson">
            {inspectorQuery.error.message}
          </p>
        )}

        {show && (
          <div className="mt-5 space-y-6">
            {show.isCancelled && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700">
                This showtime was cancelled by management ({show.cancelReason || 'No reason provided'}). All bookings received a 100% refund.
              </div>
            )}

            {/* Summary Strip */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-6">
              <div className="rounded-lg border border-gray-200 bg-gray-50 p-3 text-center">
                <p className="text-[11px] uppercase text-bms-muted">Total</p>
                <p className="text-lg font-bold text-bms-text">{summary.total}</p>
              </div>
              <div className="rounded-lg border border-bms-slate/20 bg-bms-slate/5 p-3 text-center">
                <p className="text-[11px] uppercase text-bms-muted">Booked</p>
                <p className="text-lg font-bold text-bms-slate">{summary.booked}</p>
              </div>
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-center">
                <p className="text-[11px] uppercase text-amber-700">Locked</p>
                <p className="text-lg font-bold text-amber-700">{summary.locked}</p>
              </div>
              <div className="rounded-lg border border-slate-300 bg-slate-100 p-3 text-center">
                <p className="text-[11px] uppercase text-slate-600">Blocked</p>
                <p className="text-lg font-bold text-slate-700">{summary.blocked}</p>
              </div>
              <div className="rounded-lg border border-bms-green/30 bg-bms-green/5 p-3 text-center">
                <p className="text-[11px] uppercase text-bms-green">Available</p>
                <p className="text-lg font-bold text-bms-green">{summary.available}</p>
              </div>
              <div className="rounded-lg border border-bms-crimson/20 bg-bms-crimson/5 p-3 text-center">
                <p className="text-[11px] uppercase text-bms-crimson">Occupancy</p>
                <p className="text-lg font-bold text-bms-crimson">{summary.occupancy}%</p>
              </div>
            </div>

            {/* Seat Map Grid */}
            <div className="rounded-xl border border-gray-200 bg-bms-canvas/40 p-5">
              {!show.isCancelled && (
                <p className="mb-3 text-center text-[11px] text-bms-muted">
                  Click any <strong>Available</strong> seat to place a VIP/Maintenance Hold, or click a <strong>Blocked</strong> seat to release it live.
                </p>
              )}
              <TheaterScreen />

              <div className="overflow-x-auto pb-2">
                <div className="mx-auto flex w-fit flex-col gap-5">
                  {tierGroups.map((group) => (
                    <div key={`${group.tier}-${group.price}`} className="space-y-1.5">
                      <div className="border-b border-gray-200 pb-1 text-xs font-semibold text-bms-muted">
                        {group.tier} — {formatCurrency(group.price)}
                      </div>
                      {group.rows.map((row) => (
                        <div key={row.rowLabel} className="flex items-center gap-2.5">
                          <span className="w-5 text-right text-xs font-bold text-bms-muted">
                            {row.rowLabel}
                          </span>
                          <div className="flex items-center gap-1.5">
                            {row.seats.map((seat) => {
                              const owner = bookedSeatDetails[seat.seatId];
                              const isBlocked = seat.status === 'blocked';
                              const isToggleable =
                                !show.isCancelled &&
                                seat.status !== 'booked' &&
                                !seat.isLockedActive;

                              const boxClass =
                                seat.status === 'booked'
                                  ? 'border-bms-slate bg-bms-slate text-white'
                                  : isBlocked
                                    ? 'border-slate-400 bg-slate-200 text-slate-600 line-through hover:border-bms-green cursor-pointer'
                                    : seat.isLockedActive
                                      ? 'border-amber-500 bg-amber-100 text-amber-800 animate-pulse'
                                      : 'border-bms-green bg-white text-bms-green hover:bg-slate-100 cursor-pointer';

                              const tooltip = owner
                                ? `${seat.seatId} · Booked by ${owner.customerName} (${owner.bookingCode})`
                                : isBlocked
                                  ? `${seat.seatId} · Blocked (VIP / Maintenance) — click to release`
                                  : seat.isLockedActive
                                    ? `${seat.seatId} · Locked in checkout`
                                    : `${seat.seatId} · Available — click to block`;

                              return (
                                <div key={seat.seatId} className="flex items-center">
                                  {isToggleable ? (
                                    <button
                                      type="button"
                                      disabled={blockMutation.isPending}
                                      onClick={() =>
                                        blockMutation.mutate({
                                          seatId: seat.seatId,
                                          block: !isBlocked,
                                        })
                                      }
                                      title={tooltip}
                                      className={`flex h-7 w-7 items-center justify-center rounded border text-[10px] font-bold transition ${boxClass}`}
                                    >
                                      {seat.number}
                                    </button>
                                  ) : (
                                    <span
                                      title={tooltip}
                                      className={`flex h-7 w-7 items-center justify-center rounded border text-[10px] font-bold ${boxClass}`}
                                    >
                                      {seat.number}
                                    </span>
                                  )}
                                  {seat.isAisleAfter && <div className="w-5" />}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              </div>

              {/* Legend */}
              <div className="mt-5 flex flex-wrap justify-center gap-4 text-xs text-bms-muted">
                <span className="flex items-center gap-1.5">
                  <span className="h-3.5 w-3.5 rounded border border-bms-slate bg-bms-slate" />
                  Booked
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-3.5 w-3.5 rounded border border-amber-500 bg-amber-100" />
                  Locked (Checkout)
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-3.5 w-3.5 rounded border border-slate-400 bg-slate-200" />
                  Blocked / Hold
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-3.5 w-3.5 rounded border border-bms-green bg-white" />
                  Available
                </span>
              </div>
            </div>

            {/* Booked Seats & Holders Table (Grouped by User) */}
            <div>
              <h3 className="text-sm font-bold text-bms-text">
                Booked Seats ({bookedSeatList.length})
              </h3>
              {bookedSeatList.length === 0 ? (
                <p className="mt-1 text-xs text-bms-muted">No seats booked for this show yet.</p>
              ) : (
                <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {bookedCustomers.map((customer) => (
                    <div
                      key={customer.customerId}
                      className="rounded-lg border border-gray-200 bg-gray-50 p-3 text-xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-bold text-bms-text">{customer.customerName}</p>
                          {customer.customerEmail && (
                            <p className="text-[11px] text-bms-muted">{customer.customerEmail}</p>
                          )}
                        </div>
                        <span className="font-semibold text-bms-green">
                          {formatCurrency(customer.totalAmount)}
                        </span>
                      </div>

                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] font-medium text-bms-muted">Seats:</span>
                        <span className="rounded bg-bms-slate px-2 py-0.5 font-bold text-white">
                          {customer.seatIds.join(', ')}
                        </span>
                      </div>

                      <div className="mt-2 flex flex-wrap gap-2">
                        {customer.bookings.map((b) => (
                          <Link
                            key={b.bookingCode}
                            to={`/tickets/${b.bookingCode}`}
                            className="font-mono text-[11px] font-semibold text-bms-crimson hover:underline"
                          >
                            {b.bookingCode}
                          </Link>
                        ))}
                      </div>
                    </div>
                  ))}

                  {/* Fallback for any booked seat without a linked Booking doc */}
                  {bookedSeatList
                    .filter((seatId) => !bookedSeatDetails[seatId])
                    .map((seatId) => (
                      <div
                        key={seatId}
                        className="flex items-center gap-2 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-xs"
                      >
                        <span className="rounded bg-bms-slate px-1.5 py-0.5 font-bold text-white">
                          {seatId}
                        </span>
                        <span className="text-bms-muted">Booked</span>
                      </div>
                    ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
