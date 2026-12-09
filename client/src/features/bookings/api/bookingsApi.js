import { apiClient } from '../../../app/apiClient.js';

export const bookingsApi = {
  async lockSeats({ showId, seatIds }) {
    const { data } = await apiClient.post('/bookings/lock', { showId, seatIds });
    return data;
  },

  async unlockSeats({ showId, seatIds = [] }) {
    const { data } = await apiClient.post('/bookings/unlock', { showId, seatIds });
    return data;
  },

  async getSnacks() {
    const { data } = await apiClient.get('/bookings/snacks');
    return data.snacks || [];
  },

  async validatePromo({ code, subtotal }) {
    const { data } = await apiClient.post('/bookings/validate-promo', { code, subtotal });
    return data;
  },

  async getWallet() {
    const { data } = await apiClient.get('/bookings/wallet');
    return {
      walletBalance: Number(data.walletBalance) || 0,
      loyaltyPoints: Number(data.loyaltyPoints) || 0,
      loyaltyTier: data.loyaltyTier || 'Silver',
      referralCode: data.referralCode || '',
      referralCount: Number(data.referralCount) || 0,
      transactions: data.transactions || [],
    };
  },

  async topUpWallet({ amount, paymentMethodLabel = 'UPI / Instant Top-Up' }) {
    const { data } = await apiClient.post('/bookings/wallet/topup', {
      amount: Number(amount),
      paymentMethodLabel,
    });
    return data;
  },

  async createOrder({ showId, seatIds, promoCode = '', snacks = [], useWallet = false }) {
    const { data } = await apiClient.post('/bookings/create-order', {
      showId,
      seatIds,
      promoCode,
      snacks,
      useWallet,
    });
    return data.booking;
  },

  async verifyPayment(payload) {
    const { data } = await apiClient.post('/bookings/verify-payment', payload);
    return data.booking;
  },

  async getMyBookings() {
    const { data } = await apiClient.get('/bookings/my');
    return data.bookings || [];
  },

  async getBookingByCode(bookingCode) {
    const { data } = await apiClient.get(`/bookings/${bookingCode}`);
    return data.booking;
  },

  async cancelBooking({ bookingCode, reason, refundDestination = 'original' }) {
    const { data } = await apiClient.post(`/bookings/${bookingCode}/cancel`, {
      reason,
      refundDestination,
    });
    return data;
  },
};
