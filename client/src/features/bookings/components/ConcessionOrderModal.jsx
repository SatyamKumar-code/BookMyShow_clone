import { useMemo, useState } from 'react';
import { Coffee, Minus, Plus, Wallet, X } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { formatCurrency } from '../../../shared/utils/formatters.js';
import { bookingsApi } from '../api/bookingsApi.js';

export function ConcessionOrderModal({ booking, onClose, onConfirm, isSubmitting }) {
  const [quantities, setQuantities] = useState({});
  const [deliveryMode, setDeliveryMode] = useState('counter_pickup');
  const [seatLabel, setSeatLabel] = useState(
    () => (booking?.seats || []).map((s) => s.seatId).join(', ')
  );
  const [useWallet, setUseWallet] = useState(true);

  const snacksQuery = useQuery({
    queryKey: ['bookings', 'snacks'],
    queryFn: bookingsApi.getSnacks,
    enabled: Boolean(booking),
  });

  const walletQuery = useQuery({
    queryKey: ['bookings', 'wallet'],
    queryFn: bookingsApi.getWallet,
    enabled: Boolean(booking),
  });

  const snacks = snacksQuery.data || [];
  const walletBalance = Number(walletQuery.data?.walletBalance) || 0;

  const selectedItems = useMemo(
    () =>
      snacks
        .map((s) => ({
          snackId: s._id,
          name: s.name,
          price: Number(s.price) || 0,
          quantity: Number(quantities[s._id]) || 0,
        }))
        .filter((item) => item.quantity > 0),
    [snacks, quantities]
  );

  const totalAmount = useMemo(
    () => selectedItems.reduce((sum, item) => sum + item.price * item.quantity, 0),
    [selectedItems]
  );

  if (!booking) return null;

  function updateQty(snackId, delta) {
    setQuantities((prev) => {
      const current = prev[snackId] || 0;
      const next = Math.min(10, Math.max(0, current + delta));
      return { ...prev, [snackId]: next };
    });
  }

  function handleSubmit(e) {
    e.preventDefault();
    if (selectedItems.length === 0) return;
    onConfirm({
      bookingCode: booking.bookingCode,
      items: selectedItems.map(({ snackId, quantity }) => ({ snackId, quantity })),
      deliveryMode,
      seatLabel: deliveryMode === 'in_seat' ? seatLabel.trim() : '',
      useWallet: Boolean(useWallet && walletBalance > 0),
    });
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl bg-white shadow-2xl">
        <div className="flex items-center justify-between bg-bms-slate px-5 py-4 text-white">
          <div className="flex items-center gap-2">
            <Coffee className="h-4 w-4 text-amber-400" />
            <h3 className="text-base font-bold">Order Snacks &amp; Beverages</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-gray-300 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          <div className="rounded-lg border border-gray-200 bg-gray-50 px-3.5 py-2.5 text-xs">
            <p className="font-bold text-bms-text">{booking.eventId?.title}</p>
            <p className="mt-0.5 text-bms-muted">
              {booking.venueId?.name} · Ref {booking.bookingCode}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs">
            <button
              type="button"
              onClick={() => setDeliveryMode('counter_pickup')}
              className={`rounded-lg border px-3 py-2 text-left font-semibold transition ${
                deliveryMode === 'counter_pickup'
                  ? 'border-bms-crimson bg-bms-crimson/10 text-bms-crimson'
                  : 'border-gray-200 text-bms-text hover:bg-gray-50'
              }`}
            >
              Counter Pickup (PIN)
              <span className="mt-0.5 block text-[10px] font-normal opacity-80">
                Express pickup lane
              </span>
            </button>
            <button
              type="button"
              onClick={() => setDeliveryMode('in_seat')}
              className={`rounded-lg border px-3 py-2 text-left font-semibold transition ${
                deliveryMode === 'in_seat'
                  ? 'border-bms-crimson bg-bms-crimson/10 text-bms-crimson'
                  : 'border-gray-200 text-bms-text hover:bg-gray-50'
              }`}
            >
              Deliver to Seat
              <span className="mt-0.5 block text-[10px] font-normal opacity-80">
                Brought to {seatLabel || 'your seat'}
              </span>
            </button>
          </div>

          {deliveryMode === 'in_seat' && (
            <div>
              <label className="block text-xs font-semibold text-bms-text">
                Seat / Zone Location
              </label>
              <input
                type="text"
                value={seatLabel}
                onChange={(e) => setSeatLabel(e.target.value)}
                placeholder="e.g. A1, A2"
                className="mt-1 w-full rounded-md border border-gray-300 px-3 py-1.5 text-xs focus:border-bms-crimson focus:outline-none"
              />
            </div>
          )}

          <div className="space-y-2">
            <p className="text-xs font-bold text-bms-text">Select Venue Combos</p>
            {snacksQuery.isLoading ? (
              <p className="text-xs text-bms-muted">Loading concession menu...</p>
            ) : snacks.length === 0 ? (
              <p className="text-xs text-bms-muted">No concession items available right now.</p>
            ) : (
              snacks.map((snack) => {
                const qty = quantities[snack._id] || 0;
                return (
                  <div
                    key={snack._id}
                    className="flex items-center justify-between rounded-lg border border-gray-200 px-3 py-2 text-xs"
                  >
                    <div>
                      <p className="font-bold text-bms-text">{snack.name}</p>
                      <p className="text-[11px] text-bms-muted">
                        {snack.category || 'Combo'} · <strong>{formatCurrency(snack.price)}</strong>
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={qty === 0}
                        onClick={() => updateQty(snack._id, -1)}
                        className="flex h-7 w-7 items-center justify-center rounded border border-gray-300 text-bms-text hover:bg-gray-100 disabled:opacity-40"
                      >
                        <Minus className="h-3 w-3" />
                      </button>
                      <span className="w-5 text-center font-mono font-bold">{qty}</span>
                      <button
                        type="button"
                        onClick={() => updateQty(snack._id, 1)}
                        className="flex h-7 w-7 items-center justify-center rounded border border-bms-green bg-bms-green/10 text-bms-green hover:bg-bms-green hover:text-white"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {walletBalance > 0 && (
            <label className="flex cursor-pointer items-center justify-between rounded-lg border border-gray-200 bg-gray-50 px-3.5 py-2.5 text-xs">
              <span className="inline-flex items-center gap-2 font-semibold text-bms-text">
                <Wallet className="h-4 w-4 text-bms-crimson" />
                Use BMS Wallet ({formatCurrency(walletBalance)} available)
              </span>
              <input
                type="checkbox"
                checked={useWallet}
                onChange={(e) => setUseWallet(e.target.checked)}
                className="rounded text-bms-crimson focus:ring-bms-crimson"
              />
            </label>
          )}

          <div className="flex items-center justify-between border-t border-gray-100 pt-3">
            <div>
              <p className="text-[11px] text-bms-muted">Concession Total</p>
              <p className="text-base font-extrabold text-bms-text">
                {formatCurrency(totalAmount)}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-md border border-gray-300 px-3.5 py-2 text-xs font-semibold text-bms-text hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting || selectedItems.length === 0}
                className="rounded-md bg-bms-crimson px-5 py-2 text-xs font-bold text-white hover:bg-bms-crimson-hover disabled:opacity-50"
              >
                {isSubmitting ? 'Placing Order...' : `Order Snacks (${formatCurrency(totalAmount)})`}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
