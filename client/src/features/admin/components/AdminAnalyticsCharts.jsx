import { BarChart3, Coffee, Film, Tag, TrendingUp } from 'lucide-react';
import { formatCurrency } from '../../../shared/utils/formatters.js';

export function AdminAnalyticsCharts({ charts, selectedMonth }) {
  if (!charts) return null;

  const dailySeries = charts.dailyRevenueSeries || [];
  const topEvents = charts.topEvents || [];
  const fb = charts.fbAttachStats || {
    paidBookingsCount: 0,
    bookingsWithSnacksCount: 0,
    attachRatePercent: 0,
    snacksRevenue: 0,
  };
  const promo = charts.promoRedemptionStats || {
    promoUsedCount: 0,
    totalDiscountGiven: 0,
    topPromos: [],
  };

  const maxDailyRevenue = Math.max(
    1,
    ...dailySeries.map((d) => Number(d.revenue) || 0)
  );
  const maxEventRevenue = Math.max(
    1,
    ...topEvents.map((e) => Number(e.revenue) || 0)
  );

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Daily Revenue Bar Chart */}
        <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm lg:col-span-7">
          <div className="flex items-center justify-between border-b border-gray-100 pb-3">
            <div className="flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-bms-crimson" />
              <h3 className="text-sm font-bold text-bms-text">
                Daily Revenue Trend ({selectedMonth})
              </h3>
            </div>
            <span className="text-[11px] text-bms-muted">
              {dailySeries.length} active booking day(s)
            </span>
          </div>

          {dailySeries.length === 0 ? (
            <p className="py-12 text-center text-xs text-bms-muted">
              No revenue data recorded for {selectedMonth}.
            </p>
          ) : (
            <div className="mt-4 flex h-44 items-end gap-2 overflow-x-auto pb-2 pt-4">
              {dailySeries.map((pt) => {
                const heightPct = Math.max(8, Math.round((pt.revenue / maxDailyRevenue) * 100));
                return (
                  <div
                    key={pt.day}
                    className="group relative flex min-w-[28px] flex-1 flex-col items-center justify-end gap-1.5"
                    title={`Day ${pt.day}: ${formatCurrency(pt.revenue)} · ${pt.tickets} ticket(s)`}
                  >
                    <span className="text-[10px] font-bold text-bms-text opacity-0 transition group-hover:opacity-100">
                      ₹{pt.revenue}
                    </span>
                    <div
                      style={{ height: `${heightPct}%` }}
                      className="w-full max-w-[32px] rounded-t-md bg-gradient-to-t from-bms-crimson to-rose-400 transition-all group-hover:opacity-85"
                    />
                    <span className="text-[10px] font-semibold text-bms-muted">{pt.day}</span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Top Grossing Events Leaderboard */}
        <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm lg:col-span-5">
          <div className="flex items-center gap-2 border-b border-gray-100 pb-3">
            <TrendingUp className="h-4 w-4 text-bms-green" />
            <h3 className="text-sm font-bold text-bms-text">Top Box Office Performers</h3>
          </div>

          {topEvents.length === 0 ? (
            <p className="py-12 text-center text-xs text-bms-muted">
              No paid ticket sales recorded for {selectedMonth}.
            </p>
          ) : (
            <div className="mt-3 space-y-3">
              {topEvents.map((ev, idx) => {
                const widthPct = Math.max(8, Math.round((ev.revenue / maxEventRevenue) * 100));
                return (
                  <div key={ev.eventId || ev.title} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="flex items-center gap-1.5 font-semibold text-bms-text">
                        <Film className="h-3.5 w-3.5 text-bms-crimson" />
                        <span>
                          {idx + 1}. {ev.title}
                        </span>
                      </span>
                      <span className="font-bold text-bms-text">
                        {formatCurrency(ev.revenue)}{' '}
                        <span className="font-normal text-bms-muted">({ev.tickets} tix)</span>
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-gray-100">
                      <div
                        style={{ width: `${widthPct}%` }}
                        className="h-full rounded-full bg-bms-slate"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* F&B Attach Rate & Promo ROI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="flex items-center justify-between rounded-xl border border-amber-200 bg-white p-4 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-amber-100 text-amber-700">
              <Coffee className="h-5 w-5" />
            </div>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wide text-bms-muted">
                F&amp;B Attach Rate
              </p>
              <p className="text-xl font-bold text-bms-text">{fb.attachRatePercent}%</p>
              <p className="text-xs text-bms-muted">
                {fb.bookingsWithSnacksCount} of {fb.paidBookingsCount} paid orders added snacks
              </p>
            </div>
          </div>
          <div className="text-right">
            <p className="text-[11px] text-bms-muted">Snacks Revenue</p>
            <p className="text-base font-bold text-amber-700">
              {formatCurrency(fb.snacksRevenue)}
            </p>
          </div>
        </div>

        <div className="flex items-center justify-between rounded-xl border border-bms-green/30 bg-white p-4 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-bms-green/10 text-bms-green">
              <Tag className="h-5 w-5" />
            </div>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wide text-bms-muted">
                Promo Redemptions ({selectedMonth})
              </p>
              <p className="text-xl font-bold text-bms-text">{promo.promoUsedCount} orders</p>
              <p className="text-xs text-bms-muted">
                {promo.topPromos?.length
                  ? `Top: ${promo.topPromos.map((p) => `${p.code} (${p.count})`).join(', ')}`
                  : 'No promo codes redeemed this month'}
              </p>
            </div>
          </div>
          <div className="text-right">
            <p className="text-[11px] text-bms-muted">Total Discount</p>
            <p className="text-base font-bold text-bms-crimson">
              - {formatCurrency(promo.totalDiscountGiven)}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
