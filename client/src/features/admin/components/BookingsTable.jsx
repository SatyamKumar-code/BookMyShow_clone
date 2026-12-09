import { useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import { formatCurrency, formatShortDate, formatShowTime } from '../../../shared/utils/formatters.js';

const FILTER_OPTIONS = [
  { id: 'all', label: 'All Bookings' },
  { id: 'realized', label: 'Realized (Non-Cancellable)' },
  { id: 'cancellable', label: 'Active (Cancellable)' },
  { id: 'cancelled', label: 'Cancelled & Refunded' },
];

export function BookingsTable({ bookings, selectedMonth, onExportCsv, isExportingCsv = false }) {
  const [filter, setFilter] = useState('all');

  const filteredBookings = useMemo(() => {
    const list = bookings || [];
    if (filter === 'all') return list;
    return list.filter((b) => b.adminLifecycleStatus === filter);
  }, [bookings, filter]);

  if (!bookings?.length) {
    return (
      <div className="rounded-xl border border-gray-200 bg-white p-10 text-center text-sm text-bms-muted shadow-sm">
        No ticket bookings recorded for <strong>{selectedMonth}</strong>.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Lifecycle Filter Pills */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {FILTER_OPTIONS.map((opt) => {
            const active = filter === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setFilter(opt.id)}
                className={`rounded-full px-3.5 py-1 text-xs font-semibold transition ${
                  active
                    ? 'bg-bms-crimson text-white shadow-sm'
                    : 'border border-gray-200 bg-white text-bms-muted hover:text-bms-text'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
        <div className="flex items-center gap-3">
          <span className="text-xs text-bms-muted">
            Showing {filteredBookings.length} of {bookings.length} record(s)
          </span>
          {onExportCsv && (
            <button
              type="button"
              onClick={onExportCsv}
              disabled={isExportingCsv}
              className="inline-flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs font-semibold text-bms-text shadow-sm hover:bg-gray-50 disabled:opacity-60"
            >
              <Download className="h-3.5 w-3.5 text-bms-crimson" />
              {isExportingCsv ? 'Exporting...' : `Export CSV (${selectedMonth})`}
            </button>
          )}
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200 text-left text-sm">
            <thead className="bg-gray-50 text-xs font-semibold uppercase text-bms-muted">
              <tr>
                <th className="px-4 py-3">Booking Code</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Event &amp; Venue</th>
                <th className="px-4 py-3">Seats</th>
                <th className="px-4 py-3">Amount &amp; Payment</th>
                <th className="px-4 py-3">Lifecycle Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filteredBookings.map((booking) => {
                const seatList = booking.seats?.map((s) => s.seatId).join(', ') || '-';
                const lifecycle = booking.adminLifecycleStatus || booking.paymentStatus;

                let badgeClass = 'bg-gray-100 text-bms-muted';
                let badgeLabel = lifecycle;

                if (lifecycle === 'realized') {
                  badgeClass = 'bg-bms-green/10 text-bms-green';
                  badgeLabel = 'Realized · Show Passed';
                } else if (lifecycle === 'cancellable') {
                  badgeClass = 'bg-amber-100 text-amber-800';
                  badgeLabel = 'Active · Cancellable';
                } else if (lifecycle === 'cancelled') {
                  badgeClass = 'bg-red-100 text-bms-crimson';
                  badgeLabel = 'Cancelled · Refunded';
                } else if (lifecycle === 'pending') {
                  badgeClass = 'bg-gray-100 text-gray-600';
                  badgeLabel = 'Pending Payment';
                }

                return (
                  <tr key={booking._id} className="hover:bg-gray-50/60">
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-xs font-semibold text-bms-text">
                      {booking.bookingCode}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-bms-text">{booking.userId?.name || 'Guest'}</p>
                      <p className="text-xs text-bms-muted">{booking.userId?.email}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-bms-text">
                        {booking.eventId?.title || 'Event'}
                      </p>
                      <p className="text-xs text-bms-muted">
                        {booking.venueId?.name} ·{' '}
                        {booking.showId?.startTime
                          ? `${formatShortDate(booking.showId.startTime)}, ${formatShowTime(
                              booking.showId.startTime
                            )}`
                          : ''}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-xs font-medium text-bms-text">{seatList}</td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <p className="font-semibold text-bms-text">
                        {formatCurrency(booking.totalAmount)}
                      </p>
                      <p className="text-[11px] text-bms-muted">
                        {booking.paymentMethodLabel || 'UPI'}
                      </p>
                      {lifecycle === 'cancelled' && (
                        <p className="text-[11px] text-bms-crimson">
                          Refunded {formatCurrency(booking.refundAmount)} (Fee:{' '}
                          {formatCurrency(booking.cancellationFee)})
                        </p>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <span
                        className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${badgeClass}`}
                      >
                        {badgeLabel}
                      </span>
                      {booking.paymentStatus === 'paid' && (
                        <div className="mt-1">
                          {booking.entryStatus === 'checked_in' ? (
                            <span className="inline-block rounded bg-emerald-100 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-800">
                              Checked In
                            </span>
                          ) : booking.entryStatus === 'partially_checked_in' ? (
                            <span className="inline-block rounded bg-amber-100 px-2 py-0.5 text-[10px] font-bold uppercase text-amber-800">
                              Partial ({booking.checkedInSeats?.length || 0}/{booking.seats?.length || 0})
                            </span>
                          ) : booking.entryStatus === 'missed' ? (
                            <span className="inline-block rounded bg-orange-100 px-2 py-0.5 text-[10px] font-bold uppercase text-orange-800">
                              Missed Show
                            </span>
                          ) : (
                            <span className="inline-block rounded bg-gray-100 px-2 py-0.5 text-[10px] font-medium text-bms-muted">
                              Awaiting Entry
                            </span>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
