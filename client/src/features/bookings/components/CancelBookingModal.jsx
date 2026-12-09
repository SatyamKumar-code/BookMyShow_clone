import { useState } from 'react';
import { AlertTriangle, Sparkles, Wallet, X } from 'lucide-react';
import { formatCurrency, formatShortDate, formatShowTime } from '../../../shared/utils/formatters.js';

export function CancelBookingModal({ booking, onClose, onConfirm, isSubmitting }) {
  const [reason, setReason] = useState('');
  const [refundDestination, setRefundDestination] = useState('wallet');

  if (!booking) return null;

  const originalPreview = booking.refundPreview || {
    totalPaid: booking.totalAmount,
    cancellationFee: Math.round((booking.subtotal || 0) * 0.2),
    nonRefundableFee: booking.convenienceFee || 0,
    refundAmount: Math.max(0, (booking.subtotal || 0) - Math.round((booking.subtotal || 0) * 0.2)),
  };

  const walletPreview = booking.walletRefundPreview || {
    totalPaid: booking.totalAmount,
    cancellationFee: 0,
    nonRefundableFee: booking.convenienceFee || 0,
    refundAmount: Math.max(
      0,
      (booking.subtotal || 0) - (booking.discountAmount || 0) + (booking.snacksTotal || 0)
    ),
  };

  const activePreview = refundDestination === 'wallet' ? walletPreview : originalPreview;

  function handleSubmit(e) {
    e.preventDefault();
    onConfirm({ bookingCode: booking.bookingCode, reason, refundDestination });
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-xl bg-white p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between border-b border-gray-100 pb-3">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 text-bms-crimson" />
            <h2 className="text-base font-bold text-bms-text">Cancel Ticket &amp; Refund</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1 text-bms-muted hover:bg-gray-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 rounded-lg bg-gray-50 p-3.5 text-xs">
          <p className="font-bold text-bms-text">{booking.eventId?.title}</p>
          <p className="mt-0.5 text-bms-muted">
            {booking.venueId?.name} · {formatShortDate(booking.showId?.startTime)},{' '}
            {formatShowTime(booking.showId?.startTime)}
          </p>
          <p className="mt-1 font-semibold text-bms-text">
            Seats: {booking.seats?.map((s) => s.seatId).join(', ')}
          </p>
        </div>

        {/* Refund Destination Selector */}
        <div className="mt-4 space-y-2">
          <p className="text-xs font-bold uppercase tracking-wide text-bms-muted">
            Choose Refund Destination
          </p>

          <label
            className={`flex cursor-pointer items-start justify-between rounded-lg border p-3 text-xs transition ${
              refundDestination === 'wallet'
                ? 'border-bms-green bg-bms-green/5'
                : 'border-gray-200 hover:bg-gray-50'
            }`}
          >
            <div className="flex items-start gap-2.5">
              <input
                type="radio"
                name="refundDestination"
                checked={refundDestination === 'wallet'}
                onChange={() => setRefundDestination('wallet')}
                className="mt-0.5 text-bms-green focus:ring-bms-green"
              />
              <div>
                <p className="flex items-center gap-1.5 font-bold text-bms-text">
                  <Wallet className="h-3.5 w-3.5 text-bms-green" />
                  Instant BMS Wallet Credit
                  <span className="inline-flex items-center gap-0.5 rounded-full bg-bms-green/15 px-2 py-0.5 text-[10px] font-bold text-bms-green">
                    <Sparkles className="h-2.5 w-2.5" /> 0% Fee
                  </span>
                </p>
                <p className="mt-0.5 text-[11px] text-bms-muted">
                  Zero cancellation fee. Instant reuse on your next booking.
                </p>
              </div>
            </div>
            <span className="font-bold text-bms-green">
              {formatCurrency(walletPreview.refundAmount)}
            </span>
          </label>

          <label
            className={`flex cursor-pointer items-start justify-between rounded-lg border p-3 text-xs transition ${
              refundDestination === 'original'
                ? 'border-bms-crimson bg-bms-crimson/5'
                : 'border-gray-200 hover:bg-gray-50'
            }`}
          >
            <div className="flex items-start gap-2.5">
              <input
                type="radio"
                name="refundDestination"
                checked={refundDestination === 'original'}
                onChange={() => setRefundDestination('original')}
                className="mt-0.5 text-bms-crimson focus:ring-bms-crimson"
              />
              <div>
                <p className="font-bold text-bms-text">Original Payment Method</p>
                <p className="mt-0.5 text-[11px] text-bms-muted">
                  {booking.paymentMethodLabel || 'Original source'} (20% cancellation fee applies)
                </p>
              </div>
            </div>
            <span className="font-bold text-bms-text">
              {formatCurrency(originalPreview.refundAmount)}
            </span>
          </label>
        </div>

        <div className="mt-4 space-y-2 border-y border-gray-200 py-3 text-sm">
          <div className="flex justify-between text-xs text-bms-muted">
            <span>Total Paid</span>
            <span>{formatCurrency(activePreview.totalPaid)}</span>
          </div>
          <div
            className={`flex justify-between text-xs ${
              activePreview.cancellationFee === 0 ? 'text-bms-green font-semibold' : 'text-bms-crimson'
            }`}
          >
            <span>
              {activePreview.cancellationFee === 0
                ? 'Cancellation Charge (Waived for BMS Wallet)'
                : 'Cancellation Charge (20% of ticket value)'}
            </span>
            <span>
              {activePreview.cancellationFee === 0
                ? '₹0'
                : `- ${formatCurrency(activePreview.cancellationFee)}`}
            </span>
          </div>
          <div className="flex justify-between text-xs text-bms-muted">
            <span>Convenience Fee (Non-refundable)</span>
            <span>- {formatCurrency(activePreview.nonRefundableFee)}</span>
          </div>
          <div className="flex justify-between border-t border-dashed border-gray-200 pt-2 text-sm font-bold text-bms-green">
            <span>
              {refundDestination === 'wallet' ? 'Instant Wallet Credit' : 'Net Refundable Amount'}
            </span>
            <span>{formatCurrency(activePreview.refundAmount)}</span>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3">
          <input
            type="text"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Reason for cancellation (optional)"
            maxLength={180}
            className="w-full rounded-md border border-gray-300 px-3 py-2 text-xs focus:border-bms-crimson focus:outline-none"
          />

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-gray-300 px-4 py-2 text-xs font-semibold text-bms-text hover:bg-gray-50"
            >
              Keep Ticket
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="rounded-md bg-bms-crimson px-4 py-2 text-xs font-semibold text-white hover:bg-bms-crimson-hover disabled:opacity-60"
            >
              {isSubmitting
                ? 'Processing Refund...'
                : refundDestination === 'wallet'
                  ? `Cancel & Credit ${formatCurrency(activePreview.refundAmount)}`
                  : `Cancel & Refund ${formatCurrency(activePreview.refundAmount)}`}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
