import { useState } from 'react';
import { Armchair, X } from 'lucide-react';
import { MAX_SEATS_PER_BOOKING } from '../../../shared/utils/constants.js';

export function SeatCountModal({ isOpen, initialCount = 2, onClose, onConfirm }) {
  const [count, setCount] = useState(initialCount);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm rounded-2xl bg-white p-6 text-center shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1 text-bms-muted hover:bg-gray-100"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-bms-crimson/10 text-bms-crimson">
          <Armchair className="h-6 w-6" />
        </div>
        <h2 className="mt-3 text-lg font-bold text-bms-text">How many seats?</h2>
        <p className="mt-1 text-xs text-bms-muted">
          We&apos;ll automatically pick the best contiguous seats together for you.
        </p>

        <div className="mt-5 flex justify-center gap-2">
          {Array.from({ length: MAX_SEATS_PER_BOOKING }, (_, i) => i + 1).map((num) => {
            const active = count === num;
            return (
              <button
                key={num}
                type="button"
                onClick={() => setCount(num)}
                className={`flex h-10 w-10 items-center justify-center rounded-full text-sm font-bold transition ${
                  active
                    ? 'bg-bms-crimson text-white shadow-md scale-105'
                    : 'bg-gray-100 text-bms-text hover:bg-gray-200'
                }`}
              >
                {num}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => onConfirm(count)}
          className="mt-6 w-full rounded-lg bg-bms-crimson py-2.5 text-sm font-semibold text-white transition hover:bg-bms-crimson-hover"
        >
          Auto-Pick {count} Seat{count > 1 ? 's' : ''}
        </button>

        <button
          type="button"
          onClick={onClose}
          className="mt-2 w-full py-1.5 text-xs font-medium text-bms-muted hover:text-bms-text"
        >
          Pick manually on map
        </button>
      </div>
    </div>
  );
}
