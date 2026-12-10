import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Crown, Sparkles, Wallet } from 'lucide-react';
import { useToast } from '../../../shared/components/Toast.jsx';
import { formatCurrency, formatShortDate } from '../../../shared/utils/formatters.js';
import { bookingsApi } from '../api/bookingsApi.js';

export function SuperstarPassPanel() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const [payWithWallet, setPayWithWallet] = useState(false);

  const passQuery = useQuery({
    queryKey: ['bookings', 'pass'],
    queryFn: bookingsApi.getBmsPass,
  });

  const purchaseMutation = useMutation({
    mutationFn: bookingsApi.purchaseBmsPass,
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['bookings', 'pass'] });
      queryClient.invalidateQueries({ queryKey: ['bookings', 'wallet'] });
      showToast(
        `${res.bmsPass.planName} activated! ${res.bmsPass.convenienceWaiversRemaining} fee waivers ready.`,
        'success'
      );
    },
    onError: (err) => showToast(err.message, 'error'),
  });

  const bmsPass = passQuery.data?.bmsPass;
  const plans = passQuery.data?.plans || [];
  const walletBalance = passQuery.data?.walletBalance || 0;

  return (
    <div className="space-y-6">
      {/* Active Membership Banner */}
      <div className="rounded-xl border border-amber-300 bg-gradient-to-r from-[#1F2533] to-[#2B3148] p-6 text-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-400/20 text-amber-300">
              <Crown className="h-6 w-6" />
            </div>
            <div>
              <span className="inline-flex items-center gap-1 rounded bg-amber-400 px-2 py-0.5 text-[10px] font-bold uppercase text-amber-950">
                <Sparkles className="h-3 w-3" /> BMS Superstar Pass
              </span>
              <h2 className="mt-1.5 text-lg font-bold">
                {bmsPass?.isActive ? bmsPass.planName : 'Skip 8% Convenience Fees on Every Show'}
              </h2>
              <p className="mt-0.5 text-xs text-gray-300">
                {bmsPass?.isActive
                  ? `Valid until ${formatShortDate(bmsPass.expiresAt)} · ${
                      bmsPass.convenienceWaiversRemaining
                    } fee waiver(s) remaining (${bmsPass.monthlyPerksUsed || 0} used)`
                  : 'Activate a Monthly or Quarterly Superstar Pass to pay ₹0 Convenience Fee automatically at checkout.'}
              </p>
            </div>
          </div>

          {bmsPass?.isActive && (
            <div className="rounded-lg border border-amber-400/30 bg-white/10 px-4 py-2 text-center">
              <p className="text-[10px] uppercase tracking-wide text-amber-200">Waivers Left</p>
              <p className="text-2xl font-extrabold text-amber-300">
                {bmsPass.convenienceWaiversRemaining}
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Wallet Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-gray-200 bg-white px-5 py-3.5 text-xs shadow-sm">
        <label className="flex cursor-pointer items-center gap-2 font-semibold text-bms-text">
          <input
            type="checkbox"
            checked={payWithWallet}
            onChange={(e) => setPayWithWallet(e.target.checked)}
            className="rounded text-bms-green focus:ring-bms-green"
          />
          <Wallet className="h-4 w-4 text-bms-green" />
          Pay from BMS Wallet Balance ({formatCurrency(walletBalance)})
        </label>
        <span className="text-[11px] text-bms-muted">
          Stacking a new plan extends validity &amp; adds waivers onto your current balance.
        </span>
      </div>

      {/* Plan Cards */}
      {passQuery.isLoading ? (
        <p className="py-6 text-center text-xs text-bms-muted">Loading Superstar Pass plans...</p>
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          {plans.map((plan) => {
            const isPopular = plan.planCode === 'SUPERSTAR_QUARTERLY';
            return (
              <div
                key={plan.planCode}
                className={`flex flex-col justify-between rounded-xl border bg-white p-6 shadow-sm ${
                  isPopular ? 'border-bms-crimson ring-1 ring-bms-crimson/20' : 'border-gray-200'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <h3 className="text-base font-bold text-bms-text">{plan.planName}</h3>
                    {isPopular && (
                      <span className="rounded-full bg-bms-crimson/10 px-2.5 py-0.5 text-[10px] font-bold uppercase text-bms-crimson">
                        Best Value
                      </span>
                    )}
                  </div>
                  <p className="mt-2 text-2xl font-extrabold text-bms-text">
                    {formatCurrency(plan.price)}{' '}
                    <span className="text-xs font-normal text-bms-muted">
                      / {plan.durationDays} days
                    </span>
                  </p>
                  <p className="mt-1 text-xs text-bms-muted">{plan.tagline}</p>

                  <ul className="mt-4 space-y-2 text-xs text-bms-text">
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 text-bms-green" />
                      {plan.convenienceWaivers} full 0%-fee checkout waivers
                    </li>
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 text-bms-green" />
                      Valid across Movies, Concerts, Comedy &amp; Sports
                    </li>
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 text-bms-green" />
                      Stacks with Promo Codes &amp; Gift Cards
                    </li>
                  </ul>
                </div>

                <button
                  type="button"
                  disabled={purchaseMutation.isPending}
                  onClick={() =>
                    purchaseMutation.mutate({ planCode: plan.planCode, payWithWallet })
                  }
                  className="mt-6 w-full rounded-lg bg-bms-crimson py-2.5 text-xs font-bold text-white transition hover:bg-bms-crimson-hover disabled:opacity-60"
                >
                  {purchaseMutation.isPending
                    ? 'Activating Pass...'
                    : bmsPass?.isActive
                      ? `Extend Pass (+${plan.convenienceWaivers} Waivers · ${formatCurrency(plan.price)})`
                      : `Activate for ${formatCurrency(plan.price)}`}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
