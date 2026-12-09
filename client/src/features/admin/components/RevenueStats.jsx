import { IndianRupee, Ticket, CalendarClock, TrendingUp } from 'lucide-react';
import { formatCurrency } from '../../../shared/utils/formatters.js';

export function RevenueStats({ stats }) {
  const cards = [
    {
      label: 'Total Revenue',
      value: formatCurrency(stats?.totalRevenue || 0),
      sub: `${stats?.paidBookings || 0} confirmed order(s)`,
      icon: IndianRupee,
      accent: 'bg-bms-crimson/10 text-bms-crimson',
    },
    {
      label: 'Tickets Sold',
      value: String(stats?.ticketsSold || 0),
      sub: 'Across all paid bookings',
      icon: Ticket,
      accent: 'bg-bms-green/10 text-bms-green',
    },
    {
      label: 'Active Shows',
      value: String(stats?.activeShows || 0),
      sub: 'Scheduled auditorium slots',
      icon: CalendarClock,
      accent: 'bg-bms-slate/10 text-bms-slate',
    },
    {
      label: 'Seat Occupancy',
      value: `${stats?.occupancyRate || 0}%`,
      sub: 'Live auditorium fill rate',
      icon: TrendingUp,
      accent: 'bg-amber-500/10 text-amber-600',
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
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-bms-muted">
                  {card.label}
                </p>
                <p className="mt-2 text-2xl font-bold text-bms-text">{card.value}</p>
                <p className="mt-1 text-xs text-bms-muted">{card.sub}</p>
              </div>
              <div className={`rounded-lg p-2.5 ${card.accent}`}>
                <Icon className="h-5 w-5" />
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
