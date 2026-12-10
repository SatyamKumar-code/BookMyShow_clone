import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowRightLeft, Calendar, MapPin, X } from 'lucide-react';
import { formatCurrency, formatShortDate, formatShowTime } from '../../../shared/utils/formatters.js';
import { eventsApi } from '../../events/api/eventsApi.js';
import { findBestContiguousSeats } from '../utils/seatPicker.js';

export function RescheduleModal({ booking, onClose, onConfirm, isSubmitting }) {
  const requiredSeats = booking?.seats?.length || 1;
  const eventId = booking?.eventId?._id || booking?.eventId;
  const currentShowId = booking?.showId?._id || booking?.showId;

  const [selectedDate, setSelectedDate] = useState('');
  const [targetShowId, setTargetShowId] = useState('');
  const [selectedSeatIds, setSelectedSeatIds] = useState([]);

  const showsQuery = useQuery({
    queryKey: ['reschedule-shows', eventId, selectedDate],
    queryFn: () =>
      eventsApi.getEventShows(eventId, {
        city: 'All',
        ...(selectedDate ? { date: selectedDate } : {}),
      }),
    enabled: Boolean(eventId),
  });

  const targetSeatsQuery = useQuery({
    queryKey: ['reschedule-seats', targetShowId],
    queryFn: () => eventsApi.getShowSeats(targetShowId),
    enabled: Boolean(targetShowId),
  });

  const targetShowData = targetSeatsQuery.data;

  useEffect(() => {
    if (!targetShowData?.seats?.length) {
      setSelectedSeatIds([]);
      return;
    }
    const autoPicked = findBestContiguousSeats(targetShowData.seats, requiredSeats);
    setSelectedSeatIds(autoPicked);
  }, [targetShowData, requiredSeats]);

  const farePreview = useMemo(() => {
    if (!targetShowData || selectedSeatIds.length !== requiredSeats) return null;
    const seatObjects = targetShowData.seats.filter((s) => selectedSeatIds.includes(s.seatId));
    const newSubtotal = seatObjects.reduce(
      (sum, s) => sum + Number(s.effectivePrice ?? s.price ?? 0),
      0
    );
    const newConvenienceFee = Math.round(newSubtotal * 0.08);
    const preservedDiscount = Math.min(Number(booking.discountAmount) || 0, newSubtotal);
    const snacksTotal = Number(booking.snacksTotal) || 0;
    const newTotal = Math.max(0, newSubtotal - preservedDiscount + snacksTotal + newConvenienceFee);
    const previousTotal = Number(booking.totalAmount) || 0;
    const diff = newTotal - previousTotal;

    return {
      newTotal,
      previousTotal,
      diff,
    };
  }, [targetShowData, selectedSeatIds, requiredSeats, booking]);

  if (!booking) return null;

  const availableDates = showsQuery.data?.availableDates || [];
  const activeDate = selectedDate || showsQuery.data?.selectedDate || '';
  const venues = showsQuery.data?.venues || [];

  function toggleSeat(seatId) {
    setSelectedSeatIds((prev) => {
      if (prev.includes(seatId)) {
        return prev.filter((id) => id !== seatId);
      }
      if (prev.length >= requiredSeats) {
        return [...prev.slice(1), seatId];
      }
      return [...prev, seatId];
    });
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      onClick={onClose}
    >
      <div
        className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl bg-white p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between border-b border-gray-100 pb-3">
          <div>
            <span className="inline-flex items-center gap-1 rounded bg-bms-slate/10 px-2 py-0.5 text-[10px] font-bold uppercase text-bms-slate">
              <ArrowRightLeft className="h-3 w-3 text-bms-crimson" /> Swap Showtime &amp; Seats
            </span>
            <h2 className="mt-1 text-lg font-bold text-bms-text">{booking.eventId?.title}</h2>
            <p className="text-xs text-bms-muted">
              Current: {booking.venueId?.name} · {formatShortDate(booking.showId?.startTime)} ·{' '}
              {formatShowTime(booking.showId?.startTime)} ({requiredSeats} seat
              {requiredSeats > 1 ? 's' : ''})
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1 text-bms-muted hover:bg-gray-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Date Filter */}
        <div className="mt-4">
          <p className="mb-2 flex items-center gap-1.5 text-xs font-bold text-bms-text">
            <Calendar className="h-3.5 w-3.5 text-bms-crimson" /> 1. Choose Target Date &amp; Showtime
          </p>
          {availableDates.length > 0 && (
            <div className="mb-3 flex flex-wrap gap-1.5">
              {availableDates.map((iso) => (
                <button
                  key={iso}
                  type="button"
                  onClick={() => {
                    setSelectedDate(iso);
                    setTargetShowId('');
                  }}
                  className={`rounded-full border px-3 py-1 text-xs font-semibold ${
                    iso === activeDate
                      ? 'border-bms-crimson bg-bms-crimson text-white'
                      : 'border-gray-300 text-bms-text hover:bg-gray-50'
                  }`}
                >
                  {iso}
                </button>
              ))}
            </div>
          )}

          {showsQuery.isLoading ? (
            <p className="py-4 text-xs text-bms-muted">Loading available showtimes...</p>
          ) : venues.length === 0 ? (
            <p className="py-4 text-xs text-bms-muted">No upcoming showtimes found for this date.</p>
          ) : (
            <div className="space-y-3 rounded-lg border border-gray-200 bg-gray-50/70 p-3">
              {venues.map(({ venue, showtimes }) => (
                <div key={venue._id}>
                  <p className="flex items-center gap-1 text-xs font-bold text-bms-text">
                    <MapPin className="h-3 w-3 text-bms-crimson" />
                    {venue.name} ({venue.screenName}) · {venue.city}
                  </p>
                  <div className="mt-1.5 flex flex-wrap gap-2">
                    {showtimes.map((s) => {
                      const isCurrent = s._id === currentShowId;
                      const isSelected = s._id === targetShowId;
                      const notEnoughSeats = s.availableCount < requiredSeats;

                      return (
                        <button
                          key={s._id}
                          type="button"
                          disabled={notEnoughSeats}
                          onClick={() => setTargetShowId(s._id)}
                          className={`rounded border px-3 py-1.5 text-xs font-semibold transition ${
                            isSelected
                              ? 'border-bms-crimson bg-bms-crimson text-white'
                              : notEnoughSeats
                                ? 'cursor-not-allowed border-gray-200 bg-gray-100 text-gray-400'
                                : 'border-bms-green bg-white text-bms-green hover:bg-bms-green/10'
                          }`}
                        >
                          {formatShowTime(s.startTime)} · {s.format}
                          {isCurrent ? ' (Current)' : ` (${s.availableCount} left)`}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Seat Selector */}
        {targetShowId && (
          <div className="mt-5">
            <div className="mb-2 flex items-center justify-between">
              <p className="text-xs font-bold text-bms-text">
                2. Confirm {requiredSeats} Seat{requiredSeats > 1 ? 's' : ''} (Best seats auto-picked)
              </p>
              <span className="text-xs font-semibold text-bms-crimson">
                Selected: {selectedSeatIds.join(', ') || 'None'}
              </span>
            </div>

            {targetSeatsQuery.isLoading ? (
              <p className="py-4 text-xs text-bms-muted">Loading live seat map...</p>
            ) : (
              <div className="max-h-48 overflow-y-auto rounded-lg border border-gray-200 p-3">
                <div className="flex flex-wrap gap-1.5">
                  {(targetShowData?.seats || []).map((seat) => {
                    const isPicked = selectedSeatIds.includes(seat.seatId);
                    const isOpen = seat.status === 'available';

                    return (
                      <button
                        key={seat.seatId}
                        type="button"
                        disabled={!isOpen && !isPicked}
                        onClick={() => toggleSeat(seat.seatId)}
                        title={`${seat.seatId} · ${seat.tier} · ${formatCurrency(
                          seat.effectivePrice ?? seat.price
                        )}`}
                        className={`h-7 min-w-[34px] rounded border px-1.5 text-[11px] font-bold transition ${
                          isPicked
                            ? 'border-bms-green bg-bms-green text-white'
                            : isOpen
                              ? 'border-bms-green/60 bg-white text-bms-green hover:bg-bms-green/10'
                              : 'cursor-not-allowed border-gray-200 bg-gray-100 text-gray-400'
                        }`}
                      >
                        {seat.seatId}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Fare Difference Summary */}
        {farePreview && (
          <div className="mt-4 rounded-lg border border-gray-200 bg-gray-50 p-3.5 text-xs">
            <div className="flex justify-between text-bms-muted">
              <span>Previous Paid Total</span>
              <span>{formatCurrency(farePreview.previousTotal)}</span>
            </div>
            <div className="mt-1 flex justify-between text-bms-muted">
              <span>New Showtime Total (incl. fee)</span>
              <span>{formatCurrency(farePreview.newTotal)}</span>
            </div>
            <div className="mt-2 flex justify-between border-t border-dashed border-gray-300 pt-2 font-bold">
              <span>
                {farePreview.diff < 0
                  ? 'Instant BMS Wallet Credit'
                  : farePreview.diff > 0
                    ? 'Fare Difference to Settle'
                    : 'Even Exchange'}
              </span>
              <span className={farePreview.diff <= 0 ? 'text-bms-green' : 'text-bms-crimson'}>
                {farePreview.diff < 0
                  ? `+${formatCurrency(Math.abs(farePreview.diff))}`
                  : formatCurrency(farePreview.diff)}
              </span>
            </div>
          </div>
        )}

        <div className="mt-5 flex justify-end gap-2 border-t border-gray-100 pt-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-gray-300 px-4 py-2 text-xs font-semibold text-bms-text hover:bg-gray-50"
          >
            Close
          </button>
          <button
            type="button"
            disabled={isSubmitting || !targetShowId || selectedSeatIds.length !== requiredSeats}
            onClick={() =>
              onConfirm({
                bookingCode: booking.bookingCode,
                targetShowId,
                seatIds: selectedSeatIds,
                useWallet: true,
              })
            }
            className="rounded-md bg-bms-crimson px-5 py-2 text-xs font-bold text-white hover:bg-bms-crimson-hover disabled:opacity-50"
          >
            {isSubmitting ? 'Swapping Tickets...' : 'Confirm Reschedule'}
          </button>
        </div>
      </div>
    </div>
  );
}
