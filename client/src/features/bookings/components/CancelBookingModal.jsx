import { useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { formatCurrency, formatShortDate, formatShowTime } from '../../../shared/utils/formatters.js';

export function CancelBookingModal({ booking, onClose, onConfirm, isSubmitting }) {
  const [reason, setReason] = useState('');

  if (!booking) return null;

  const preview = booking.refundPreview || {
    totalPaid: booking.totalAmount,
    cancellationFee: Math.round((booking.subtotal || 0) * 0.2),
    nonRefundableFee: booking.convenienceFee || 0,
    refundAmount: Math.max(0, (booking.subtotal || 0) - Math.round((booking.subtotal || 0) * 0.2)),
  };

  function handleSubmit(e) {
    e.preventDefault();
    onConfirm({ bookingCode: booking.bookingCode, reason });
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

        <div className="mt-4 space-y-2 border-y border-gray-200 py-3 text-sm">
          <div className="flex justify-between text-xs text-bms-muted">
            <span>Total Paid</span>
            <span>{formatCurrency(preview.totalPaid)}</span>
          </div>
          <div className="flex justify-between text-xs text-bms-crimson">
            <span>Cancellation Charge (20% of ticket value)</span>
            <span>- {formatCurrency(preview.cancellationFee)}</span>
          </div>
          <div className="flex justify-between text-xs text-bms-muted">
            <span>Convenience Fee (Non-refundable)</span>
            <span>- {formatCurrency(preview.nonRefundableFee)}</span>
          </div>
          <div className="flex justify-between border-t border-dashed border-gray-200 pt-2 text-sm font-bold text-bms-green">
            <span>Net Refundable Amount</span>
            <span>{formatCurrency(preview.refundAmount)}</span>
          </div>
        </div>

        <p className="mt-3 text-xs text-bms-muted">
          Refund will be credited automatically to your original payment method:{' '}
          <strong className="text-bms-text">
            {booking.paymentMethodLabel || 'Original Payment Method'}
          </strong>
          .
        </p>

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
              {isSubmitting ? 'Processing Refund...' : `Cancel & Refund ${formatCurrency(preview.refundAmount)}`}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
