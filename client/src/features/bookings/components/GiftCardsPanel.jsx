import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Copy, Gift, KeyRound, Plus, Sparkles } from 'lucide-react';
import { useToast } from '../../../shared/components/Toast.jsx';
import { formatCurrency, formatShortDate } from '../../../shared/utils/formatters.js';
import { bookingsApi } from '../api/bookingsApi.js';

export function GiftCardsPanel() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const [amount, setAmount] = useState('500');
  const [recipientName, setRecipientName] = useState('');
  const [recipientEmail, setRecipientEmail] = useState('');
  const [message, setMessage] = useState('');
  const [customPin, setCustomPin] = useState('');
  const [newlyIssuedCard, setNewlyIssuedCard] = useState(null);

  const giftCardsQuery = useQuery({
    queryKey: ['bookings', 'gift-cards'],
    queryFn: bookingsApi.getMyGiftCards,
  });

  const purchaseMutation = useMutation({
    mutationFn: bookingsApi.purchaseGiftCard,
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['bookings', 'gift-cards'] });
      setNewlyIssuedCard({
        code: res.giftCard.code,
        pin: res.plainPin,
        amount: res.giftCard.initialAmount,
        expiresAt: res.giftCard.expiresAt,
      });
      setRecipientName('');
      setRecipientEmail('');
      setMessage('');
      setCustomPin('');
      showToast(
        `Gift Card ${res.giftCard.code} created for ${formatCurrency(res.giftCard.initialAmount)}!`,
        'success'
      );
    },
    onError: (err) => showToast(err.message, 'error'),
  });

  function handlePurchase(e) {
    e.preventDefault();
    purchaseMutation.mutate({
      amount: Number(amount),
      recipientName,
      recipientEmail,
      message,
      pin: customPin.trim() || undefined,
    });
  }

  async function copyText(value, label) {
    try {
      await navigator.clipboard.writeText(value);
      showToast(`${label} copied!`, 'success');
    } catch {
      showToast(`Copy failed — copy ${label} manually`, 'info');
    }
  }

  const cards = giftCardsQuery.data || [];

  return (
    <div className="space-y-6">
      {/* Purchase E-Gift Card */}
      <form
        onSubmit={handlePurchase}
        className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 pb-3">
          <div className="flex items-center gap-2">
            <Gift className="h-5 w-5 text-bms-crimson" />
            <div>
              <h2 className="text-base font-bold text-bms-text">Buy a BMS E-Gift Card</h2>
              <p className="text-xs text-bms-muted">
                Send an instant digital voucher (₹250 – ₹10,000) redeemable partially or fully at checkout.
              </p>
            </div>
          </div>
          <span className="rounded-full bg-bms-crimson/10 px-2.5 py-0.5 text-[11px] font-bold text-bms-crimson">
            1-Year Validity
          </span>
        </div>

        <div className="mt-4 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-bms-text">Select Amount</label>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              {[250, 500, 1000, 2000, 5000].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setAmount(String(preset))}
                  className={`rounded-full border px-3.5 py-1.5 text-xs font-bold transition ${
                    Number(amount) === preset
                      ? 'border-bms-crimson bg-bms-crimson text-white'
                      : 'border-gray-300 bg-white text-bms-text hover:bg-gray-50'
                  }`}
                >
                  {formatCurrency(preset)}
                </button>
              ))}
              <input
                type="number"
                min={250}
                max={10000}
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                aria-label="Custom Gift Card amount"
                className="w-28 rounded-md border border-gray-300 px-3 py-1.5 text-xs font-bold focus:border-bms-crimson focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-bms-text">
                Recipient Name (Optional)
              </label>
              <input
                type="text"
                value={recipientName}
                onChange={(e) => setRecipientName(e.target.value)}
                placeholder="e.g. Aarav"
                maxLength={80}
                className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-xs focus:border-bms-crimson focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-bms-text">
                Recipient Email (Optional)
              </label>
              <input
                type="email"
                value={recipientEmail}
                onChange={(e) => setRecipientEmail(e.target.value)}
                placeholder="friend@example.com"
                className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-xs focus:border-bms-crimson focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-bms-text">
                4-Digit PIN (Optional)
              </label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={4}
                value={customPin}
                onChange={(e) => setCustomPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder="Auto-generated if blank"
                className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 font-mono text-xs focus:border-bms-crimson focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-bms-text">
              Gift Message (Optional)
            </label>
            <input
              type="text"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              maxLength={200}
              placeholder="Enjoy movie night on me!"
              className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-xs focus:border-bms-crimson focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={purchaseMutation.isPending}
            className="inline-flex items-center gap-1.5 rounded-md bg-bms-crimson px-5 py-2.5 text-xs font-bold text-white hover:bg-bms-crimson-hover disabled:opacity-60"
          >
            <Plus className="h-4 w-4" />
            {purchaseMutation.isPending
              ? 'Issuing E-Gift Card...'
              : `Buy ${formatCurrency(Number(amount) || 0)} E-Gift Card`}
          </button>
        </div>
      </form>

      {/* Newly Purchased Voucher Credentials Box (One-time PIN Display) */}
      {newlyIssuedCard && (
        <div className="rounded-xl border border-bms-green/40 bg-bms-green/5 p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-bms-green">
                <Sparkles className="h-4 w-4" /> Gift Card Issued — Save Your 4-Digit PIN
              </p>
              <p className="mt-1 text-xs text-bms-text">
                Code: <strong className="font-mono text-sm">{newlyIssuedCard.code}</strong> · PIN:{' '}
                <strong className="font-mono text-sm text-bms-crimson">{newlyIssuedCard.pin}</strong>{' '}
                · Balance: <strong>{formatCurrency(newlyIssuedCard.amount)}</strong>
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                copyText(`${newlyIssuedCard.code} (PIN: ${newlyIssuedCard.pin})`, 'Code & PIN')
              }
              className="inline-flex items-center gap-1 rounded-md bg-bms-green px-3 py-1.5 text-xs font-bold text-white hover:opacity-90"
            >
              <Copy className="h-3.5 w-3.5" /> Copy Code &amp; PIN
            </button>
          </div>
        </div>
      )}

      {/* Existing Gift Cards */}
      <div className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
        <div className="flex items-center justify-between border-b border-gray-100 pb-3">
          <h3 className="text-sm font-bold text-bms-text">
            My Gift Cards &amp; Vouchers ({cards.length})
          </h3>
          <span className="flex items-center gap-1 text-[11px] text-bms-muted">
            <KeyRound className="h-3.5 w-3.5" /> Remaining balances carry forward automatically
          </span>
        </div>

        {giftCardsQuery.isLoading ? (
          <p className="py-6 text-xs text-bms-muted">Loading gift cards...</p>
        ) : cards.length === 0 ? (
          <p className="py-6 text-center text-xs text-bms-muted">
            No gift cards purchased or received yet.
          </p>
        ) : (
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            {cards.map((card) => {
              const isDepleted = card.balanceRemaining <= 0;
              const isUnavailable = !card.isActive || card.isExpired || isDepleted;
              const pct =
                card.initialAmount > 0
                  ? Math.round((card.balanceRemaining / card.initialAmount) * 100)
                  : 0;

              return (
                <div
                  key={card._id}
                  className={`rounded-xl border p-4 transition ${
                    isUnavailable ? 'border-gray-200 bg-gray-50 opacity-75' : 'border-bms-slate/20 bg-gradient-to-br from-white to-gray-50'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-mono text-sm font-bold text-bms-text">{card.code}</p>
                      <p className="mt-0.5 text-[11px] text-bms-muted">
                        {card.recipientName
                          ? `For ${card.recipientName}${card.recipientEmail ? ` (${card.recipientEmail})` : ''}`
                          : 'Self / Shareable Voucher'}
                      </p>
                    </div>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                        card.isExpired
                          ? 'bg-gray-200 text-gray-700'
                          : isDepleted
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-bms-green/10 text-bms-green'
                      }`}
                    >
                      {card.isExpired ? 'Expired' : isDepleted ? 'Used' : 'Active'}
                    </span>
                  </div>

                  <div className="mt-3">
                    <div className="flex items-baseline justify-between text-xs">
                      <span className="text-bms-muted">Balance Remaining</span>
                      <span className="font-bold text-bms-crimson">
                        {formatCurrency(card.balanceRemaining)}{' '}
                        <span className="font-normal text-bms-muted">
                          / {formatCurrency(card.initialAmount)}
                        </span>
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-gray-200">
                      <div
                        className="h-full rounded-full bg-bms-green transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>

                  <div className="mt-3 flex items-center justify-between text-[11px] text-bms-muted">
                    <span>Expires {formatShortDate(card.expiresAt)}</span>
                    <button
                      type="button"
                      onClick={() => copyText(card.code, 'Gift Card code')}
                      className="inline-flex items-center gap-1 font-semibold text-bms-crimson hover:underline"
                    >
                      <Copy className="h-3 w-3" /> Copy Code
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
