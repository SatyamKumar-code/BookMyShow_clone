import { useCallback, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Clock, CreditCard, ShieldCheck, Unlock } from 'lucide-react';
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

export function CheckoutPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const order = location.state?.order;
  const PAYMENT_OPTIONS = [
    { id: 'upi', label: 'UPI (Google Pay / PhonePe)' },
    { id: 'card', label: 'Credit / Debit Card (Test)' },
    { id: 'netbanking', label: 'NetBanking / Wallet' },
  ];
  const [selectedPayment, setSelectedPayment] = useState(PAYMENT_OPTIONS[0]);

  const handleTimerExpire = useCallback(() => {
    if (!order) return;
    showToast('Your 5-minute seat hold expired. Please select seats again.', 'error');
    navigate(`/shows/${order.show._id}/seats`, { replace: true });
  }, [order, navigate, showToast]);

  const { formattedTime } = useLockTimer(order?.lockExpiresAt, handleTimerExpire);

  const releaseMutation = useMutation({
    mutationFn: () =>
      bookingsApi.unlockSeats({
        showId: order.show._id,
        seatIds: order.seats.map((s) => s.seatId),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.showSeats(order.show._id) });
      showToast('Seats released back to available pool', 'info');
      navigate(`/shows/${order.show._id}/seats`, { replace: true });
    },
    onError: (err) => showToast(err.message, 'error'),
  });

  const verifyMutation = useMutation({
    mutationFn: bookingsApi.verifyPayment,
    onSuccess: (confirmedBooking) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.myBookings });
      queryClient.invalidateQueries({ queryKey: queryKeys.showSeats(order.show._id) });
      showToast('Booking confirmed! QR ticket generated.', 'success');
      navigate(`/tickets/${confirmedBooking.bookingCode}`, { replace: true });
    },
    onError: (err) => showToast(err.message, 'error'),
  });

  if (!order) {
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

  async function handlePayment() {
    if (order.isSimulated || !order.razorpayKeyId) {
      verifyMutation.mutate({
        bookingId: order._id,
        paymentMethod: selectedPayment.id,
        paymentMethodLabel: selectedPayment.label,
      });
      return;
    }

    const sdkReady = await loadRazorpaySdk();
    if (!sdkReady) {
      showToast('Could not load Razorpay Checkout SDK', 'error');
      return;
    }

    const options = {
      key: order.razorpayKeyId,
      amount: order.totalAmount * 100,
      currency: 'INR',
      name: 'BookMyShow Clone',
      description: `${order.show.event.title} (${order.seats.map((s) => s.seatId).join(', ')})`,
      order_id: order.razorpayOrderId,
      handler(response) {
        verifyMutation.mutate({
          bookingId: order._id,
          razorpayOrderId: response.razorpay_order_id,
          razorpayPaymentId: response.razorpay_payment_id,
          razorpaySignature: response.razorpay_signature,
          paymentMethod: 'razorpay',
          paymentMethodLabel: 'Razorpay Original Payment Source',
        });
      },
      theme: { color: '#F84464' },
    };

    const rzp = new window.Razorpay(options);
    rzp.open();
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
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

      <div className="grid grid-cols-1 gap-6 md:grid-cols-12">
        {/* Payment Method Panel */}
        <div className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm md:col-span-7">
          <div className="flex items-center justify-between border-b border-gray-100 pb-3">
            <h1 className="text-lg font-bold text-bms-text">Payment Options</h1>
            <span className="inline-flex items-center gap-1 text-xs font-medium text-bms-green">
              <ShieldCheck className="h-4 w-4" />
              {order.isSimulated ? 'Test Sandbox Mode' : 'Razorpay Secured'}
            </span>
          </div>

          <div className="mt-5 space-y-3">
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
            Cancellation Policy: Cancellable anytime before show start (20% cancellation fee + convenience fee retained). Refunds return to your original payment method.
          </p>

          <button
            type="button"
            onClick={handlePayment}
            disabled={verifyMutation.isPending}
            className="mt-6 w-full rounded-lg bg-bms-crimson py-3 text-sm font-bold text-white shadow transition hover:bg-bms-crimson-hover disabled:opacity-60"
          >
            {verifyMutation.isPending
              ? 'Confirming Booking & Generating QR...'
              : `Pay ${formatCurrency(order.totalAmount)}`}
          </button>
        </div>

        {/* Order Summary Panel */}
        <div className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm md:col-span-5">
          <h2 className="text-xs font-bold uppercase tracking-wider text-bms-crimson">
            Booking Summary
          </h2>

          <div className="mt-3 border-b border-dashed border-gray-200 pb-4">
            <h3 className="text-base font-bold text-bms-text">{order.show.event.title}</h3>
            <p className="mt-1 text-xs text-bms-muted">
              {order.show.venue.name} ({order.show.venue.screenName})
            </p>
            <p className="mt-0.5 text-xs text-bms-muted">
              {formatShortDate(order.show.startTime)} · {formatShowTime(order.show.startTime)} ·{' '}
              {order.show.format}
            </p>
          </div>

          <div className="mt-4 space-y-2.5 border-b border-gray-200 pb-4 text-sm">
            <div className="flex justify-between">
              <span className="text-bms-muted">
                Seats ({order.seats.map((s) => s.seatId).join(', ')})
              </span>
              <span className="font-semibold text-bms-text">{formatCurrency(order.subtotal)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-bms-muted">Convenience Fee (8%)</span>
              <span className="font-semibold text-bms-text">
                {formatCurrency(order.convenienceFee)}
              </span>
            </div>
          </div>

          <div className="mt-4 flex items-center justify-between text-base font-bold text-bms-text">
            <span>Amount Payable</span>
            <span className="text-bms-crimson">{formatCurrency(order.totalAmount)}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
