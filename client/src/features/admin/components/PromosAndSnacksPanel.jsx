import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Coffee, Plus, Tag } from 'lucide-react';
import { useToast } from '../../../shared/components/Toast.jsx';
import { formatCurrency } from '../../../shared/utils/formatters.js';
import { adminApi } from '../api/adminApi.js';

export function PromosAndSnacksPanel() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  // Promo form
  const [code, setCode] = useState('');
  const [discountType, setDiscountType] = useState('percent');
  const [discountValue, setDiscountValue] = useState(20);
  const [maxDiscount, setMaxDiscount] = useState(150);
  const [minOrderAmount, setMinOrderAmount] = useState(300);
  const [promoDesc, setPromoDesc] = useState('');

  // Snack form
  const [snackName, setSnackName] = useState('');
  const [snackCategory, setSnackCategory] = useState('Combo');
  const [snackPrice, setSnackPrice] = useState(250);
  const [snackDesc, setSnackDesc] = useState('');

  const promosQuery = useQuery({
    queryKey: ['admin', 'promos'],
    queryFn: adminApi.getPromos,
  });

  const snacksQuery = useQuery({
    queryKey: ['admin', 'snacks'],
    queryFn: adminApi.getSnacks,
  });

  const createPromoMutation = useMutation({
    mutationFn: adminApi.createPromo,
    onSuccess: (p) => {
      setCode('');
      setPromoDesc('');
      queryClient.invalidateQueries({ queryKey: ['admin', 'promos'] });
      showToast(`Promo "${p.code}" created`, 'success');
    },
    onError: (err) => showToast(err.message, 'error'),
  });

  const togglePromoMutation = useMutation({
    mutationFn: ({ id, isActive }) => adminApi.updatePromo(id, { isActive }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['admin', 'promos'] }),
  });

  const createSnackMutation = useMutation({
    mutationFn: adminApi.createSnack,
    onSuccess: (s) => {
      setSnackName('');
      setSnackDesc('');
      queryClient.invalidateQueries({ queryKey: ['admin', 'snacks'] });
      showToast(`Snack "${s.name}" added`, 'success');
    },
    onError: (err) => showToast(err.message, 'error'),
  });

  const toggleSnackMutation = useMutation({
    mutationFn: ({ id, isAvailable }) => adminApi.updateSnack(id, { isAvailable }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['admin', 'snacks'] }),
  });

  return (
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
      {/* Promo Codes Section */}
      <div className="space-y-4 rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
        <div className="flex items-center gap-2">
          <Tag className="h-5 w-5 text-bms-crimson" />
          <h3 className="text-base font-bold text-bms-text">Promo &amp; Discount Codes</h3>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            createPromoMutation.mutate({
              code,
              discountType,
              discountValue: Number(discountValue),
              maxDiscount: Number(maxDiscount),
              minOrderAmount: Number(minOrderAmount),
              description: promoDesc,
            });
          }}
          className="grid grid-cols-2 gap-2.5 rounded-lg bg-gray-50 p-3.5 text-xs"
        >
          <input
            type="text"
            required
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            placeholder="Code (e.g. MOVIE25)"
            className="rounded border border-gray-300 bg-white px-2.5 py-1.5 uppercase"
          />
          <select
            value={discountType}
            onChange={(e) => setDiscountType(e.target.value)}
            className="rounded border border-gray-300 bg-white px-2.5 py-1.5"
          >
            <option value="percent">Percentage (%)</option>
            <option value="flat">Flat INR (₹)</option>
          </select>
          <input
            type="number"
            min={1}
            required
            value={discountValue}
            onChange={(e) => setDiscountValue(e.target.value)}
            placeholder="Discount Value"
            className="rounded border border-gray-300 bg-white px-2.5 py-1.5"
          />
          <input
            type="number"
            min={0}
            value={minOrderAmount}
            onChange={(e) => setMinOrderAmount(e.target.value)}
            placeholder="Min Subtotal ₹"
            className="rounded border border-gray-300 bg-white px-2.5 py-1.5"
          />
          <input
            type="number"
            min={0}
            value={maxDiscount}
            onChange={(e) => setMaxDiscount(e.target.value)}
            placeholder="Max Cap ₹"
            className="rounded border border-gray-300 bg-white px-2.5 py-1.5"
          />
          <input
            type="text"
            value={promoDesc}
            onChange={(e) => setPromoDesc(e.target.value)}
            placeholder="Short description"
            className="rounded border border-gray-300 bg-white px-2.5 py-1.5"
          />
          <button
            type="submit"
            disabled={createPromoMutation.isPending}
            className="col-span-2 inline-flex items-center justify-center gap-1 rounded bg-bms-crimson py-2 font-semibold text-white hover:bg-bms-crimson-hover"
          >
            <Plus className="h-3.5 w-3.5" /> Add Promo Code
          </button>
        </form>

        <div className="divide-y divide-gray-100 text-xs">
          {(promosQuery.data || []).map((p) => (
            <div key={p._id} className="flex items-center justify-between py-2.5">
              <div>
                <p className="font-mono font-bold text-bms-text">
                  {p.code}{' '}
                  <span className="font-sans font-normal text-bms-muted">
                    ({p.discountType === 'flat' ? `₹${p.discountValue} off` : `${p.discountValue}% off`})
                  </span>
                </p>
                <p className="text-[11px] text-bms-muted">
                  Min ₹{p.minOrderAmount} · Used {p.usedCount} time(s)
                </p>
              </div>
              <button
                type="button"
                onClick={() => togglePromoMutation.mutate({ id: p._id, isActive: !p.isActive })}
                className={`rounded px-2.5 py-1 text-[11px] font-semibold ${
                  p.isActive
                    ? 'bg-bms-green/10 text-bms-green'
                    : 'bg-gray-100 text-bms-muted'
                }`}
              >
                {p.isActive ? 'Active' : 'Paused'}
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* F&B Snacks Section */}
      <div className="space-y-4 rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
        <div className="flex items-center gap-2">
          <Coffee className="h-5 w-5 text-bms-crimson" />
          <h3 className="text-base font-bold text-bms-text">Food &amp; Beverages Menu</h3>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            createSnackMutation.mutate({
              name: snackName,
              category: snackCategory,
              price: Number(snackPrice),
              description: snackDesc,
            });
          }}
          className="grid grid-cols-2 gap-2.5 rounded-lg bg-gray-50 p-3.5 text-xs"
        >
          <input
            type="text"
            required
            value={snackName}
            onChange={(e) => setSnackName(e.target.value)}
            placeholder="Item Name (e.g. Cheese Popcorn)"
            className="col-span-2 rounded border border-gray-300 bg-white px-2.5 py-1.5"
          />
          <select
            value={snackCategory}
            onChange={(e) => setSnackCategory(e.target.value)}
            className="rounded border border-gray-300 bg-white px-2.5 py-1.5"
          >
            {['Combo', 'Popcorn', 'Beverage', 'Snacks'].map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <input
            type="number"
            min={10}
            required
            value={snackPrice}
            onChange={(e) => setSnackPrice(e.target.value)}
            placeholder="Price ₹"
            className="rounded border border-gray-300 bg-white px-2.5 py-1.5"
          />
          <input
            type="text"
            value={snackDesc}
            onChange={(e) => setSnackDesc(e.target.value)}
            placeholder="Description"
            className="col-span-2 rounded border border-gray-300 bg-white px-2.5 py-1.5"
          />
          <button
            type="submit"
            disabled={createSnackMutation.isPending}
            className="col-span-2 inline-flex items-center justify-center gap-1 rounded bg-bms-slate py-2 font-semibold text-white hover:bg-bms-slate-dark"
          >
            <Plus className="h-3.5 w-3.5" /> Add F&amp;B Item
          </button>
        </form>

        <div className="divide-y divide-gray-100 text-xs">
          {(snacksQuery.data || []).map((s) => (
            <div key={s._id} className="flex items-center justify-between py-2.5">
              <div>
                <p className="font-bold text-bms-text">
                  {s.name} · <span className="text-bms-crimson">{formatCurrency(s.price)}</span>
                </p>
                <p className="text-[11px] text-bms-muted">
                  {s.category} {s.description ? `· ${s.description}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  toggleSnackMutation.mutate({ id: s._id, isAvailable: !s.isAvailable })
                }
                className={`rounded px-2.5 py-1 text-[11px] font-semibold ${
                  s.isAvailable
                    ? 'bg-bms-green/10 text-bms-green'
                    : 'bg-gray-100 text-bms-muted'
                }`}
              >
                {s.isAvailable ? 'Available' : 'Hidden'}
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
