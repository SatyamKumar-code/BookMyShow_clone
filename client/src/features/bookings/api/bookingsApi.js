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

  async createOrder({ showId, seatIds }) {
    const { data } = await apiClient.post('/bookings/create-order', { showId, seatIds });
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

  async cancelBooking({ bookingCode, reason }) {
    const { data } = await apiClient.post(`/bookings/${bookingCode}/cancel`, { reason });
    return data;
  },
};
