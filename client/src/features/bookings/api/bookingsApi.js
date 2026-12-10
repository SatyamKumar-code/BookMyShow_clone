import { apiClient } from '../../../app/apiClient.js';

function withIdempotencyHeader(idempotencyKey) {
  const cleanKey = String(idempotencyKey || '').trim();
  return cleanKey ? { headers: { 'X-Idempotency-Key': cleanKey } } : undefined;
}

export const bookingsApi = {
  async lockSeats({ showId, seatIds }) {
    const { data } = await apiClient.post('/bookings/lock', { showId, seatIds });
    return data;
  },

  async lockZones({ showId, selections }) {
    const { data } = await apiClient.post('/bookings/lock-zones', { showId, selections });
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

  async topUpWallet({ amount, paymentMethodLabel = 'UPI / Instant Top-Up', idempotencyKey = '' }) {
    const { data } = await apiClient.post(
      '/bookings/wallet/topup',
      {
        amount: Number(amount),
        paymentMethodLabel,
      },
      withIdempotencyHeader(idempotencyKey)
    );
    return data;
  },

  async createOrder({
    showId,
    seatIds,
    promoCode = '',
    snacks = [],
    useWallet = false,
    giftCardCode = '',
    giftCardPin = '',
    customerGstin = '',
    companyName = '',
    idempotencyKey = '',
  }) {
    const { data } = await apiClient.post(
      '/bookings/create-order',
      {
        showId,
        seatIds,
        promoCode,
        snacks,
        useWallet,
        giftCardCode,
        giftCardPin,
        customerGstin,
        companyName,
      },
      withIdempotencyHeader(idempotencyKey)
    );
    return data.booking;
  },

  async getMyGiftCards() {
    const { data } = await apiClient.get('/bookings/gift-cards/my');
    return data.giftCards || [];
  },

  async purchaseGiftCard({ idempotencyKey = '', ...payload }) {
    const { data } = await apiClient.post(
      '/bookings/gift-cards/purchase',
      payload,
      withIdempotencyHeader(idempotencyKey)
    );
    return data;
  },

  async validateGiftCard({ code, pin, payableAmount }) {
    const { data } = await apiClient.post('/bookings/gift-cards/validate', {
      code,
      pin,
      payableAmount,
    });
    return data;
  },

  async verifyPayment({ idempotencyKey = '', ...payload }) {
    const { data } = await apiClient.post(
      '/bookings/verify-payment',
      payload,
      withIdempotencyHeader(idempotencyKey)
    );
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

  async rescheduleBooking({ bookingCode, targetShowId, seatIds, useWallet = true }) {
    const { data } = await apiClient.post(`/bookings/${bookingCode}/reschedule`, {
      targetShowId,
      seatIds,
      useWallet,
    });
    return data;
  },

  async getBmsPass() {
    const { data } = await apiClient.get('/bookings/pass');
    return data;
  },

  async purchaseBmsPass({ planCode, payWithWallet = false }) {
    const { data } = await apiClient.post('/bookings/pass/purchase', {
      planCode,
      payWithWallet,
    });
    return data;
  },

  async initiateSplit({ showId, seatIds, labels = [] }) {
    const { data } = await apiClient.post('/bookings/split/initiate', {
      showId,
      seatIds,
      labels,
    });
    return data.splitSession;
  },

  async getSplitSession(splitCode) {
    const { data } = await apiClient.get(`/bookings/split/${splitCode}`);
    return data.splitSession;
  },

  async paySplitShare({ splitCode, seatId, payerName = '', useWallet = false }) {
    const { data } = await apiClient.post(`/bookings/split/${splitCode}/pay`, {
      seatId,
      payerName,
      useWallet,
    });
    return data;
  },

  async getFriendPass({ bookingCode, seatId, token }) {
    const { data } = await apiClient.get(`/bookings/${bookingCode}/friend-pass/${seatId}`, {
      params: { token },
    });
    return data.friendPass;
  },

  async getMySupportTickets() {
    const { data } = await apiClient.get('/support/my');
    return data.tickets || [];
  },

  async createSupportTicket(payload) {
    const { data } = await apiClient.post('/support', payload);
    return data.ticket;
  },

  async createCorporateRequest(payload) {
    const { data } = await apiClient.post('/bookings/corporate-request', payload);
    return data.corporateRequest;
  },

  async getMyCorporateRequests() {
    const { data } = await apiClient.get('/bookings/corporate-request/my');
    return data.requests || [];
  },

  async transferBooking({ bookingCode, recipientEmail }) {
    const { data } = await apiClient.post(`/bookings/${bookingCode}/transfer`, {
      recipientEmail,
    });
    return data.transfer;
  },

  async listForResale(bookingCode) {
    const { data } = await apiClient.post(`/bookings/${bookingCode}/resale/list`);
    return data.listing;
  },

  async cancelResaleListing(bookingCode) {
    const { data } = await apiClient.post(`/bookings/${bookingCode}/resale/cancel`);
    return data.listing;
  },

  async getShowResaleListings(showId) {
    const { data } = await apiClient.get(`/bookings/shows/${showId}/resale`);
    return data.listings || [];
  },

  async claimResaleListing({ showId, bookingCode, useWallet = false }) {
    const { data } = await apiClient.post(`/bookings/shows/${showId}/resale/claim`, {
      bookingCode,
      useWallet,
    });
    return data.claim;
  },

  async getBookingConcessions(bookingCode) {
    const { data } = await apiClient.get(`/bookings/${bookingCode}/concessions`);
    return data.orders || [];
  },

  async createConcessionOrder({ bookingCode, items, deliveryMode, seatLabel = '', useWallet = false }) {
    const { data } = await apiClient.post(`/bookings/${bookingCode}/concessions`, {
      items,
      deliveryMode,
      seatLabel,
      useWallet,
    });
    return data;
  },
};
