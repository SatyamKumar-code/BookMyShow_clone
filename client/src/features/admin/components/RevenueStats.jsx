import { Ban, CalendarClock, Clock, LockKeyhole } from 'lucide-react';
import { formatCurrency } from '../../../shared/utils/formatters.js';

export function RevenueStats({ stats, selectedMonth }) {
  const monthly = stats?.monthly || {
    realized: { revenue: 0, tickets: 0, bookings: 0 },
    cancellable: { revenue: 0, tickets: 0, bookings: 0 },
    cancelled: {
      tickets: 0,
      bookings: 0,
      refundedAmount: 0,
      retainedCharges: 0,
      cancellationFeesOnly: 0,
    },
    lockedInRevenue: 0,
    projectedMonthlyRevenue: 0,
  };

  const cards = [
    {
      label: `Realized Revenue (${selectedMonth || 'Month'})`,
      value: formatCurrency(monthly.lockedInRevenue),
      sub: `${monthly.realized.tickets} non-cancellable ticket(s) (show passed) · +${formatCurrency(
        monthly.cancelled.retainedCharges
      )} cancel fees`,
      icon: LockKeyhole,
      accent: 'bg-bms-green/10 text-bms-green',
    },
    {
      label: 'Active Cancellable Bookings',
      value: formatCurrency(monthly.cancellable.revenue),
      sub: `${monthly.cancellable.tickets} ticket(s) across ${monthly.cancellable.bookings} upcoming show order(s) (user can cancel)`,
      icon: Clock,
      accent: 'bg-amber-500/10 text-amber-600',
    },
    {
      label: 'Cancelled & Refunded',
      value: `${monthly.cancelled.tickets} Ticket(s)`,
      sub: `Refunded: ${formatCurrency(monthly.cancelled.refundedAmount)} · Retained Fee: ${formatCurrency(
        monthly.cancelled.retainedCharges
      )}`,
      icon: Ban,
      accent: 'bg-bms-crimson/10 text-bms-crimson',
    },
    {
      label: 'Shows & Seat Occupancy',
      value: `${stats?.occupancyRate || 0}%`,
      sub: `${stats?.activeShows || 0} scheduled shows · All-time paid: ${formatCurrency(
        stats?.totalRevenue || 0
      )}`,
      icon: CalendarClock,
      accent: 'bg-bms-slate/10 text-bms-slate',
    },
  ];

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <div
            key={card.label}
            className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-bms-muted">
                  {card.label}
                </p>
                <p className="mt-2 text-2xl font-bold text-bms-text">{card.value}</p>
                <p className="mt-1.5 text-[11px] leading-relaxed text-bms-muted">{card.sub}</p>
              </div>
              <div className={`shrink-0 rounded-lg p-2.5 ${card.accent}`}>
                <Icon className="h-5 w-5" />
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
