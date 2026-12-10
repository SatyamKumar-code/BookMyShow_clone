import { useCallback, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Clock,
  Coffee,
  CreditCard,
  Gift,
  Minus,
  Plus,
  ShieldCheck,
  Tag,
  Unlock,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { queryKeys } from '../../../app/queryKeys.js';
import { useToast } from '../../../shared/components/Toast.jsx';
import { formatCurrency, formatShortDate, formatShowTime } from '../../../shared/utils/formatters.js';
import { bookingsApi } from '../api/bookingsApi.js';
import { useLockTimer } from '../hooks/useLockTimer.js';

function loadRazorpaySdk() {
  return new Promise((resolve) => {
    if (window.Razorpay) {
      resolve(true);
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

const PAYMENT_OPTIONS = [
  { id: 'upi', label: 'UPI (Google Pay / PhonePe)' },
  { id: 'card', label: 'Credit / Debit Card (Test)' },
  { id: 'netbanking', label: 'NetBanking / Wallet' },
];

export function CheckoutPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const lockData = location.state?.lockData;
  const legacyOrder = location.state?.order;
  const activeSession = lockData || legacyOrder;

  const [selectedPayment, setSelectedPayment] = useState(PAYMENT_OPTIONS[0]);
  const [useWallet, setUseWallet] = useState(false);
  const [snackQuantities, setSnackQuantities] = useState({});
  const [promoInput, setPromoInput] = useState('');
  const [appliedPromo, setAppliedPromo] = useState(null);
  const [giftCardCodeInput, setGiftCardCodeInput] = useState('');
  const [giftCardPinInput, setGiftCardPinInput] = useState('');
  const [appliedGiftCard, setAppliedGiftCard] = useState(null);
  const [useB2bGstin, setUseB2bGstin] = useState(false);
  const [companyName, setCompanyName] = useState('');
  const [customerGstin, setCustomerGstin] = useState('');
  const [isProcessingOrder, setIsProcessingOrder] = useState(false);

  const checkoutSeedRef = useRef(
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 12)
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`
  );

  const snacksQuery = useQuery({
    queryKey: ['bookings', 'snacks'],
    queryFn: bookingsApi.getSnacks,
    enabled: Boolean(lockData),
  });

  const walletQuery = useQuery({
    queryKey: ['bookings', 'wallet'],
    queryFn: bookingsApi.getWallet,
    enabled: Boolean(lockData),
  });

  const passQuery = useQuery({
    queryKey: ['bookings', 'pass'],
    queryFn: bookingsApi.getBmsPass,
    enabled: Boolean(lockData),
  });

  const walletBalance = walletQuery.data?.walletBalance || 0;
  const passStatus = passQuery.data?.bmsPass;
  const passFeeWaived = Boolean(passStatus?.canWaiveConvenienceFee);
  const availableSnacks = snacksQuery.data || [];

  const handleTimerExpire = useCallback(() => {
    if (!activeSession) return;
    showToast('Your 5-minute seat hold expired. Please select seats again.', 'error');
    navigate(`/shows/${activeSession.show._id}/seats`, { replace: true });
  }, [activeSession, navigate, showToast]);

  const { formattedTime } = useLockTimer(activeSession?.lockExpiresAt, handleTimerExpire);

  const releaseMutation = useMutation({
    mutationFn: () =>
      bookingsApi.unlockSeats({
        showId: activeSession.show._id,
        seatIds: activeSession.seats.map((s) => s.seatId),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.showSeats(activeSession.show._id) });
      showToast('Seats released back to available pool', 'info');
      navigate(`/shows/${activeSession.show._id}/seats`, { replace: true });
    },
    onError: (err) => showToast(err.message, 'error'),
  });

  const initiateSplitMutation = useMutation({
    mutationFn: () =>
      bookingsApi.initiateSplit({
        showId: lockData.showId,
        seatIds: lockData.seats.map((s) => s.seatId),
      }),
    onSuccess: (splitSession) => {
      showToast('15-min Group Split-Pay link created! Share with friends.', 'success');
      navigate(`/split/${splitSession.splitCode}`, { replace: true });
    },
    onError: (err) => showToast(err.message, 'error'),
  });

  const validatePromoMutation = useMutation({
    mutationFn: bookingsApi.validatePromo,
    onSuccess: (res) => {
      setAppliedPromo({
        code: res.promo.code,
        description: res.promo.description,
        discountAmount: res.discountAmount,
      });
      showToast(`Promo "${res.promo.code}" applied! Saved ${formatCurrency(res.discountAmount)}`, 'success');
    },
    onError: (err) => showToast(err.message, 'error'),
  });

  const validateGiftCardMutation = useMutation({
    mutationFn: bookingsApi.validateGiftCard,
    onSuccess: (res) => {
      setAppliedGiftCard({
        code: res.giftCard.code,
        pin: giftCardPinInput.trim(),
        balanceRemaining: Number(res.giftCard.balanceRemaining) || 0,
        initialAmount: Number(res.giftCard.initialAmount) || 0,
      });
      showToast(
        `Gift Card "${res.giftCard.code}" applied! Balance: ${formatCurrency(res.giftCard.balanceRemaining)}`,
        'success'
      );
    },
    onError: (err) => showToast(err.message, 'error'),
  });

  const verifyMutation = useMutation({
    mutationFn: bookingsApi.verifyPayment,
    onSuccess: (confirmedBooking) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.myBookings });
      queryClient.invalidateQueries({ queryKey: ['bookings', 'wallet'] });
      queryClient.invalidateQueries({ queryKey: ['bookings', 'pass'] });
      queryClient.invalidateQueries({ queryKey: queryKeys.showSeats(activeSession.show._id) });
      showToast('Booking confirmed! QR ticket generated.', 'success');
      navigate(`/tickets/${confirmedBooking.bookingCode}`, { replace: true });
    },
    onError: (err) => {
      setIsProcessingOrder(false);
      showToast(err.message, 'error');
    },
  });

  const selectedSnacksList = useMemo(() => {
    return availableSnacks
      .map((s) => ({
        snackId: s._id,
        name: s.name,
        price: s.price,
        quantity: snackQuantities[s._id] || 0,
      }))
      .filter((item) => item.quantity > 0);
  }, [availableSnacks, snackQuantities]);

  const orderIdempotencyKey = useMemo(() => {
    if (!lockData?.showId) return '';
    const snacksSig = selectedSnacksList.map((s) => `${s.snackId}x${s.quantity}`).join('.');
    const rawFingerprint = [
      lockData.showId,
      lockData.seats.map((s) => s.seatId).join('.'),
      appliedPromo?.code || '',
      snacksSig,
      useWallet ? 'W1' : 'W0',
      appliedGiftCard?.code || '',
      useB2bGstin ? customerGstin.trim() : '',
    ].join(':');
    let hash = 0;
    for (let i = 0; i < rawFingerprint.length; i += 1) {
      hash = (hash * 31 + rawFingerprint.charCodeAt(i)) >>> 0;
    }
    return `ord_${checkoutSeedRef.current}_${hash.toString(36)}`;
  }, [lockData, selectedSnacksList, appliedPromo, useWallet, appliedGiftCard, useB2bGstin, customerGstin]);

  const pricing = useMemo(() => {
    if (!activeSession) {
      return { subtotal: 0, snacksTotal: 0, convenienceFee: 0, discountAmount: 0, totalAmount: 0 };
    }
    if (!lockData && legacyOrder) {
      return {
        subtotal: legacyOrder.subtotal,
        snacksTotal: legacyOrder.snacksTotal || 0,
        convenienceFee: legacyOrder.convenienceFee,
        discountAmount: legacyOrder.discountAmount || 0,
        totalAmount: legacyOrder.totalAmount,
      };
    }

    const subtotal = Number(lockData.subtotal) || 0;
    const baseConvenienceFee = Number(lockData.convenienceFee) || 0;
    const convenienceFee = passFeeWaived ? 0 : baseConvenienceFee;
    const convenienceFeeSaved = passFeeWaived ? baseConvenienceFee : 0;
    const snacksTotal = selectedSnacksList.reduce(
      (sum, item) => sum + item.price * item.quantity,
      0
    );
    const discountAmount = appliedPromo ? appliedPromo.discountAmount : 0;
    const totalAmount = Math.max(0, subtotal - discountAmount + snacksTotal + convenienceFee);
    const giftCardApplied = appliedGiftCard
      ? Math.min(appliedGiftCard.balanceRemaining, totalAmount)
      : 0;
    const remainingAfterGiftCard = Math.max(0, totalAmount - giftCardApplied);
    const walletApplied = useWallet ? Math.min(walletBalance, remainingAfterGiftCard) : 0;
    const onlinePayable = Math.max(0, remainingAfterGiftCard - walletApplied);

    return {
      subtotal,
      snacksTotal,
      convenienceFee,
      convenienceFeeSaved,
      discountAmount,
      totalAmount,
      giftCardApplied,
      walletApplied,
      onlinePayable,
    };
  }, [
    activeSession,
    lockData,
    legacyOrder,
    selectedSnacksList,
    appliedPromo,
    appliedGiftCard,
    useWallet,
    walletBalance,
    passFeeWaived,
  ]);

  if (!activeSession) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center">
        <div className="rounded-xl border border-gray-200 bg-white p-8 shadow-sm">
          <h2 className="text-lg font-bold text-bms-text">No active checkout session</h2>
          <p className="mt-1 text-xs text-bms-muted">
            Select seats from a showtime to start your booking.
          </p>
          <Link
            to="/"
            className="mt-4 inline-block rounded-md bg-bms-crimson px-5 py-2 text-xs font-semibold text-white"
          >
            Browse Events
          </Link>
        </div>
      </div>
    );
  }

  function updateSnackQty(snackId, delta) {
    setSnackQuantities((prev) => {
      const current = prev[snackId] || 0;
      const next = Math.min(10, Math.max(0, current + delta));
      return { ...prev, [snackId]: next };
    });
  }

  function handleApplyPromo(e) {
    e.preventDefault();
    if (!promoInput.trim()) return;
    validatePromoMutation.mutate({
      code: promoInput.trim(),
      subtotal: pricing.subtotal,
    });
  }

  function handleApplyGiftCard(e) {
    e.preventDefault();
    if (!giftCardCodeInput.trim() || giftCardPinInput.trim().length !== 4) return;
    validateGiftCardMutation.mutate({
      code: giftCardCodeInput.trim(),
      pin: giftCardPinInput.trim(),
      payableAmount: pricing.totalAmount,
    });
  }

  async function handlePayment() {
    setIsProcessingOrder(true);
    try {
      const order = lockData
        ? await bookingsApi.createOrder({
            showId: lockData.showId,
            seatIds: lockData.seats.map((s) => s.seatId),
            promoCode: appliedPromo?.code || '',
            snacks: selectedSnacksList.map(({ snackId, quantity }) => ({ snackId, quantity })),
            useWallet: Boolean(useWallet && walletBalance > 0),
            giftCardCode: appliedGiftCard?.code || '',
            giftCardPin: appliedGiftCard?.pin || '',
            customerGstin: useB2bGstin ? customerGstin.trim() : '',
            companyName: useB2bGstin ? companyName.trim() : '',
            idempotencyKey: orderIdempotencyKey,
          })
        : legacyOrder;

      if (order.isSimulated || !order.razorpayKeyId || order.onlinePayableAmount === 0) {
        const isOnlyGiftCard =
          order.onlinePayableAmount === 0 &&
          (order.giftCardAmountUsed || 0) > 0 &&
          !(order.walletAmountUsed > 0);
        verifyMutation.mutate({
          bookingId: order._id,
          idempotencyKey: `verify_${order._id}`,
          paymentMethod:
            order.onlinePayableAmount === 0
              ? isOnlyGiftCard
                ? 'gift_card'
                : 'wallet'
              : selectedPayment.id,
          paymentMethodLabel:
            order.onlinePayableAmount === 0
              ? isOnlyGiftCard
                ? 'BMS Gift Card (Instant)'
                : 'BMS Wallet / Gift Card (Instant)'
              : selectedPayment.label,
        });
        return;
      }

      const sdkReady = await loadRazorpaySdk();
      if (!sdkReady) {
        setIsProcessingOrder(false);
        showToast('Could not load Razorpay Checkout SDK', 'error');
        return;
      }

      const options = {
        key: order.razorpayKeyId,
        amount: (order.onlinePayableAmount ?? order.totalAmount) * 100,
        currency: 'INR',
        name: 'BookMyShow Clone',
        description: `${order.show.event.title} (${order.seats.map((s) => s.seatId).join(', ')})`,
        order_id: order.razorpayOrderId,
        handler(response) {
          verifyMutation.mutate({
            bookingId: order._id,
            idempotencyKey: `verify_${order._id}`,
            razorpayOrderId: response.razorpay_order_id,
            razorpayPaymentId: response.razorpay_payment_id,
            razorpaySignature: response.razorpay_signature,
            paymentMethod: 'razorpay',
            paymentMethodLabel: 'Razorpay Original Payment Source',
          });
        },
        modal: {
          ondismiss() {
            setIsProcessingOrder(false);
          },
        },
        theme: { color: '#F84464' },
      };

      const rzp = new window.Razorpay(options);
      rzp.open();
    } catch (err) {
      setIsProcessingOrder(false);
      showToast(err.message, 'error');
    }
  }

  const isSubmitting = isProcessingOrder || verifyMutation.isPending;

  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      {/* 5-Minute Seat Hold Timer Banner */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-5 py-3.5 text-sm">
        <div className="flex items-center gap-2.5 text-amber-900">
          <Clock className="h-5 w-5 text-amber-600" />
          <span>
            Seats held exclusively for you. Complete payment within{' '}
            <strong className="font-mono text-base">{formattedTime}</strong>
          </span>
        </div>

        <button
          type="button"
          onClick={() => releaseMutation.mutate()}
          disabled={releaseMutation.isPending}
          className="inline-flex items-center gap-1.5 rounded-md border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100"
        >
          <Unlock className="h-3.5 w-3.5" />
          Release Seats
        </button>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Column: Snacks + Promo + Payment */}
        <div className="space-y-6 lg:col-span-7">
          {/* F&B Snacks Add-Ons */}
          {lockData && availableSnacks.length > 0 && (
            <div className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
              <div className="flex items-center justify-between border-b border-gray-100 pb-3">
                <div className="flex items-center gap-2">
                  <Coffee className="h-5 w-5 text-bms-crimson" />
                  <div>
                    <h2 className="text-base font-bold text-bms-text">Grab a Bite! (Optional)</h2>
                    <p className="text-xs text-bms-muted">
                      Pre-order snacks &amp; beverages bundled onto your QR pass
                    </p>
                  </div>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                {availableSnacks.map((snack) => {
                  const qty = snackQuantities[snack._id] || 0;
                  return (
                    <div
                      key={snack._id}
                      className={`flex flex-col justify-between rounded-lg border p-3.5 text-xs transition ${
                        qty > 0 ? 'border-bms-crimson bg-bms-crimson/5' : 'border-gray-200'
                      }`}
                    >
                      <div>
                        <span className="rounded bg-gray-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-bms-muted">
                          {snack.category}
                        </span>
                        <p className="mt-1 font-bold text-bms-text">{snack.name}</p>
                        {snack.description && (
                          <p className="mt-0.5 line-clamp-2 text-[11px] text-bms-muted">
                            {snack.description}
                          </p>
                        )}
                      </div>

                      <div className="mt-3 flex items-center justify-between">
                        <span className="text-sm font-bold text-bms-text">
                          {formatCurrency(snack.price)}
                        </span>

                        {qty === 0 ? (
                          <button
                            type="button"
                            onClick={() => updateSnackQty(snack._id, 1)}
                            className="rounded border border-bms-crimson px-3 py-1 font-semibold text-bms-crimson hover:bg-bms-crimson hover:text-white"
                          >
                            + Add
                          </button>
                        ) : (
                          <div className="flex items-center gap-2 rounded border border-bms-crimson bg-white px-2 py-0.5">
                            <button
                              type="button"
                              onClick={() => updateSnackQty(snack._id, -1)}
                              className="text-bms-crimson"
                              aria-label="Decrease quantity"
                            >
                              <Minus className="h-3.5 w-3.5" />
                            </button>
                            <span className="font-bold text-bms-text">{qty}</span>
                            <button
                              type="button"
                              onClick={() => updateSnackQty(snack._id, 1)}
                              className="text-bms-crimson"
                              aria-label="Increase quantity"
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Promo Code Panel */}
          {lockData && (
            <div className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
              <div className="flex items-center gap-2">
                <Tag className="h-4 w-4 text-bms-crimson" />
                <h2 className="text-sm font-bold text-bms-text">Apply Promo / Offer Code</h2>
              </div>

              {appliedPromo ? (
                <div className="mt-3 flex items-center justify-between rounded-lg border border-bms-green/30 bg-bms-green/5 px-3.5 py-2.5 text-xs">
                  <div>
                    <p className="font-bold text-bms-green">
                      {appliedPromo.code} Applied (-{formatCurrency(appliedPromo.discountAmount)})
                    </p>
                    {appliedPromo.description && (
                      <p className="text-[11px] text-bms-muted">{appliedPromo.description}</p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setAppliedPromo(null);
                      setPromoInput('');
                    }}
                    className="rounded-full p-1 text-bms-muted hover:bg-white hover:text-bms-crimson"
                    aria-label="Remove promo code"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              ) : (
                <form onSubmit={handleApplyPromo} className="mt-3 flex gap-2">
                  <input
                    type="text"
                    value={promoInput}
                    onChange={(e) => setPromoInput(e.target.value.toUpperCase())}
                    placeholder="Try BMS100, WEEKEND20, or FIRST50"
                    className="flex-1 rounded-md border border-gray-300 px-3 py-2 text-xs font-semibold uppercase focus:border-bms-crimson focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={validatePromoMutation.isPending || !promoInput.trim()}
                    className="rounded-md bg-bms-slate px-4 py-2 text-xs font-semibold text-white hover:bg-bms-slate-dark disabled:opacity-50"
                  >
                    {validatePromoMutation.isPending ? 'Checking...' : 'Apply'}
                  </button>
                </form>
              )}
            </div>
          )}

          {/* Gift Card Redemption Panel */}
          {lockData && (
            <div className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
              <div className="flex items-center gap-2">
                <Gift className="h-4 w-4 text-bms-crimson" />
                <h2 className="text-sm font-bold text-bms-text">Redeem BMS Gift Card / E-Voucher</h2>
              </div>

              {appliedGiftCard ? (
                <div className="mt-3 flex items-center justify-between rounded-lg border border-bms-green/30 bg-bms-green/5 px-3.5 py-2.5 text-xs">
                  <div>
                    <p className="font-bold text-bms-green">
                      {appliedGiftCard.code} Applied (-{formatCurrency(pricing.giftCardApplied)})
                    </p>
                    <p className="text-[11px] text-bms-muted">
                      Card Balance: {formatCurrency(appliedGiftCard.balanceRemaining)} · Unused
                      balance stays saved
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setAppliedGiftCard(null);
                      setGiftCardCodeInput('');
                      setGiftCardPinInput('');
                    }}
                    className="rounded-full p-1 text-bms-muted hover:bg-white hover:text-bms-crimson"
                    aria-label="Remove gift card"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              ) : (
                <form onSubmit={handleApplyGiftCard} className="mt-3 flex flex-wrap gap-2">
                  <input
                    type="text"
                    value={giftCardCodeInput}
                    onChange={(e) => setGiftCardCodeInput(e.target.value.toUpperCase())}
                    placeholder="BMSGIFT-XXXX-XXXX"
                    className="min-w-[170px] flex-1 rounded-md border border-gray-300 px-3 py-2 font-mono text-xs font-semibold uppercase focus:border-bms-crimson focus:outline-none"
                  />
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={4}
                    value={giftCardPinInput}
                    onChange={(e) =>
                      setGiftCardPinInput(e.target.value.replace(/\D/g, '').slice(0, 4))
                    }
                    placeholder="4-digit PIN"
                    className="w-28 rounded-md border border-gray-300 px-3 py-2 font-mono text-xs focus:border-bms-crimson focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={
                      validateGiftCardMutation.isPending ||
                      !giftCardCodeInput.trim() ||
                      giftCardPinInput.trim().length !== 4
                    }
                    className="rounded-md bg-bms-slate px-4 py-2 text-xs font-semibold text-white hover:bg-bms-slate-dark disabled:opacity-50"
                  >
                    {validateGiftCardMutation.isPending ? 'Checking...' : 'Apply'}
                  </button>
                </form>
              )}
            </div>
          )}

          {/* Optional B2B Company GSTIN Panel */}
          {lockData && (
            <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
              <label className="flex cursor-pointer items-center justify-between gap-2 text-xs font-bold text-bms-text">
                <span>Need a B2B GST Tax Invoice? (Optional)</span>
                <input
                  type="checkbox"
                  checked={useB2bGstin}
                  onChange={(e) => setUseB2bGstin(e.target.checked)}
                  className="rounded text-bms-crimson focus:ring-bms-crimson"
                />
              </label>

              {useB2bGstin && (
                <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <input
                    type="text"
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    placeholder="Company Name (e.g. Acme Tech)"
                    className="rounded-md border border-gray-300 px-3 py-2 text-xs focus:border-bms-crimson focus:outline-none"
                  />
                  <input
                    type="text"
                    maxLength={15}
                    value={customerGstin}
                    onChange={(e) => setCustomerGstin(e.target.value.toUpperCase())}
                    placeholder="15-Char GSTIN (e.g. 27AABCU9603R1ZM)"
                    className="rounded-md border border-gray-300 px-3 py-2 font-mono text-xs uppercase focus:border-bms-crimson focus:outline-none"
                  />
                </div>
              )}
            </div>
          )}

          {/* Payment Method Panel */}
          <div className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <h1 className="text-lg font-bold text-bms-text">Payment Options</h1>
              <span className="inline-flex items-center gap-1 text-xs font-medium text-bms-green">
                <ShieldCheck className="h-4 w-4" />
                {legacyOrder?.isSimulated === false ? 'Razorpay Secured' : 'Test Sandbox Mode'}
              </span>
            </div>

            {lockData && (
              <div className="mt-4 rounded-lg border border-bms-green/30 bg-bms-green/5 p-3.5">
                <label className="flex cursor-pointer items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <input
                      type="checkbox"
                      checked={useWallet}
                      disabled={walletBalance <= 0}
                      onChange={(e) => setUseWallet(e.target.checked)}
                      className="rounded text-bms-green focus:ring-bms-green"
                    />
                    <div>
                      <p className="flex items-center gap-1.5 text-xs font-bold text-bms-text">
                        <Wallet className="h-4 w-4 text-bms-green" />
                        Use BMS Wallet Balance
                      </p>
                      <p className="text-[11px] text-bms-muted">
                        Available: <strong className="text-bms-green">{formatCurrency(walletBalance)}</strong>
                        {walletBalance <= 0 ? ' (Cancel a ticket to BMS Wallet for 0% fee credits)' : ''}
                      </p>
                    </div>
                  </div>
                  {useWallet && pricing.walletApplied > 0 && (
                    <span className="rounded bg-bms-green px-2 py-0.5 text-xs font-bold text-white">
                      - {formatCurrency(pricing.walletApplied)}
                    </span>
                  )}
                </label>
              </div>
            )}

            <div className="mt-4 space-y-3">
              {PAYMENT_OPTIONS.map((method) => (
                <label
                  key={method.id}
                  className={`flex cursor-pointer items-center justify-between rounded-lg border p-3.5 text-sm transition ${
                    selectedPayment.id === method.id
                      ? 'border-bms-crimson bg-bms-crimson/5 font-semibold text-bms-text'
                      : 'border-gray-200 text-bms-muted hover:bg-gray-50'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <CreditCard className="h-4 w-4 text-bms-crimson" />
                    {method.label}
                  </span>
                  <input
                    type="radio"
                    name="paymentMethod"
                    checked={selectedPayment.id === method.id}
                    onChange={() => setSelectedPayment(method)}
                    className="text-bms-crimson focus:ring-bms-crimson"
                  />
                </label>
              ))}
            </div>

            <p className="mt-4 rounded-md bg-gray-50 px-3 py-2 text-[11px] text-bms-muted">
              Cancellation Policy: Choose <strong>0% Fee Instant BMS Wallet Refund</strong> or
              standard Original Method refund (20% ticket fee) before show start.
            </p>

            <button
              type="button"
              onClick={handlePayment}
              disabled={isSubmitting}
              className="mt-6 w-full rounded-lg bg-bms-crimson py-3 text-sm font-bold text-white shadow transition hover:bg-bms-crimson-hover disabled:opacity-60"
            >
              {isSubmitting
                ? 'Confirming Booking & Generating QR...'
                : pricing.onlinePayable === 0
                  ? `Confirm Instant Booking (${formatCurrency(pricing.totalAmount)})`
                  : `Pay ${formatCurrency(pricing.onlinePayable)}`}
            </button>

            {lockData && lockData.seats.length >= 2 && (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-bms-slate/20 bg-gray-50 px-4 py-3 text-xs">
                <span className="flex items-center gap-1.5 font-semibold text-bms-text">
                  <Users className="h-4 w-4 text-bms-crimson" />
                  Booking with friends? Let each person pay their seat share.
                </span>
                <button
                  type="button"
                  disabled={initiateSplitMutation.isPending}
                  onClick={() => initiateSplitMutation.mutate()}
                  className="rounded-md border border-bms-slate bg-white px-3 py-1.5 font-bold text-bms-slate hover:bg-bms-slate hover:text-white disabled:opacity-60"
                >
                  {initiateSplitMutation.isPending ? 'Creating Link...' : 'Split Bill with Friends'}
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Sticky Order Summary */}
        <div className="h-fit rounded-xl border border-gray-200 bg-white p-6 shadow-sm lg:sticky lg:top-24 lg:col-span-5">
          <h2 className="text-xs font-bold uppercase tracking-wider text-bms-crimson">
            Booking Summary
          </h2>

          <div className="mt-3 border-b border-dashed border-gray-200 pb-4">
            <h3 className="text-base font-bold text-bms-text">{activeSession.show.event.title}</h3>
            <p className="mt-1 text-xs text-bms-muted">
              {activeSession.show.venue.name} ({activeSession.show.venue.screenName})
            </p>
            <p className="mt-0.5 text-xs text-bms-muted">
              {formatShortDate(activeSession.show.startTime)} ·{' '}
              {formatShowTime(activeSession.show.startTime)} · {activeSession.show.format}
            </p>
          </div>

          <div className="mt-4 space-y-2.5 border-b border-gray-200 pb-4 text-sm">
            <div className="flex justify-between">
              <span className="text-bms-muted">
                Seats ({activeSession.seats.map((s) => s.seatId).join(', ')})
              </span>
              <span className="font-semibold text-bms-text">
                {formatCurrency(pricing.subtotal)}
              </span>
            </div>

            {selectedSnacksList.length > 0 && (
              <div className="space-y-1 border-t border-dashed border-gray-100 pt-2">
                <div className="flex justify-between text-xs font-semibold text-bms-text">
                  <span>Food &amp; Beverages</span>
                  <span>{formatCurrency(pricing.snacksTotal)}</span>
                </div>
                {selectedSnacksList.map((item) => (
                  <div key={item.snackId} className="flex justify-between text-xs text-bms-muted">
                    <span>
                      {item.name} × {item.quantity}
                    </span>
                    <span>{formatCurrency(item.price * item.quantity)}</span>
                  </div>
                ))}
              </div>
            )}

            <div className="flex justify-between">
              <span className="text-bms-muted">Convenience Fee (8%)</span>
              {pricing.convenienceFeeSaved > 0 ? (
                <span className="font-semibold text-bms-green">
                  <span className="mr-1.5 text-xs text-gray-400 line-through">
                    {formatCurrency(pricing.convenienceFeeSaved)}
                  </span>
                  ₹0 (Superstar Pass)
                </span>
              ) : (
                <span className="font-semibold text-bms-text">
                  {formatCurrency(pricing.convenienceFee)}
                </span>
              )}
            </div>

            {pricing.discountAmount > 0 && (
              <div className="flex justify-between text-bms-green">
                <span>Promo ({appliedPromo?.code})</span>
                <span className="font-semibold">- {formatCurrency(pricing.discountAmount)}</span>
              </div>
            )}

            {pricing.giftCardApplied > 0 && (
              <div className="flex justify-between text-bms-green">
                <span>Gift Card ({appliedGiftCard?.code})</span>
                <span className="font-semibold">- {formatCurrency(pricing.giftCardApplied)}</span>
              </div>
            )}

            {pricing.walletApplied > 0 && (
              <div className="flex justify-between text-bms-green">
                <span>BMS Wallet Applied</span>
                <span className="font-semibold">- {formatCurrency(pricing.walletApplied)}</span>
              </div>
            )}
          </div>

          <div className="mt-4 flex items-center justify-between text-base font-bold text-bms-text">
            <span>
              {pricing.walletApplied > 0 || pricing.giftCardApplied > 0
                ? 'Balance to Pay'
                : 'Amount Payable'}
            </span>
            <span className="text-bms-crimson">
              {formatCurrency(pricing.onlinePayable ?? pricing.totalAmount)}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
