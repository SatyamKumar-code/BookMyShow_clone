import { formatCurrency } from '../../../shared/utils/formatters.js';

export function SeatItem({ seat, isSelected, currentUserId, viewQuality = '', onToggle }) {
  const now = Date.now();
  const isBooked = seat.status === 'booked';
  const isBlocked = seat.status === 'blocked';
  const isLockedActive =
    seat.status === 'locked' &&
    seat.lockExpiresAt &&
    new Date(seat.lockExpiresAt).getTime() > now;

  const isLockedBySelf =
    isLockedActive && currentUserId && seat.lockedBy?.toString() === currentUserId;
  const isLockedByOthers = isLockedActive && !isLockedBySelf;

  const isDisabled = isBooked || isBlocked || isLockedByOthers;

  let stateClasses =
    'border-bms-green bg-white text-bms-green hover:bg-bms-green/10 cursor-pointer';

  if (isSelected) {
    stateClasses = 'border-bms-green bg-bms-green text-white shadow-sm cursor-pointer';
  } else if (isLockedByOthers) {
    stateClasses =
      'border-amber-500 bg-amber-100 text-amber-800 animate-pulse cursor-not-allowed';
  } else if (isBlocked) {
    stateClasses =
      'border-slate-400 bg-slate-200 text-slate-500 line-through cursor-not-allowed';
  } else if (isBooked) {
    stateClasses =
      'border-gray-300 bg-bms-booked text-gray-400 cursor-not-allowed';
  }

  return (
    <div className="group/seat relative flex items-center">
      <button
        type="button"
        disabled={isDisabled}
        onClick={() => onToggle(seat)}
        aria-label={`Seat ${seat.seatId} ${seat.tier} ${formatCurrency(seat.price)}`}
        className={`flex h-7 w-7 items-center justify-center rounded border text-[11px] font-semibold transition sm:h-8 sm:w-8 ${stateClasses}`}
      >
        {seat.number}
      </button>

      {/* Crisp Hover Tooltip */}
      <div className="pointer-events-none absolute -top-9 left-1/2 z-20 hidden -translate-x-1/2 whitespace-nowrap rounded bg-bms-slate px-2 py-1 text-[10px] font-medium text-white shadow-md group-hover/seat:block">
        {isBlocked
          ? `${seat.seatId} · VIP / Maintenance Hold`
          : `${seat.seatId} · ${formatCurrency(seat.price)}${
              seat.basePrice && seat.basePrice !== seat.price
                ? ` (Base ${formatCurrency(seat.basePrice)})`
                : ''
            } · ${seat.tier}${viewQuality ? ` · ${viewQuality}` : ''}`}
      </div>

      {seat.isAisleAfter && <div className="w-5 sm:w-7" aria-hidden="true" />}
    </div>
  );
}
