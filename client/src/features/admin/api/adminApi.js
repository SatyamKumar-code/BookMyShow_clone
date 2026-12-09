import { apiClient } from '../../../app/apiClient.js';

export const adminApi = {
  async getEvents() {
    const { data } = await apiClient.get('/admin/events');
    return data.events;
  },

  async createEvent(payload) {
    const { data } = await apiClient.post('/admin/events', payload);
    return data.event;
  },

  async updateEvent(eventId, payload) {
    const { data } = await apiClient.put(`/admin/events/${eventId}`, payload);
    return data.event;
  },

  async deleteEvent(eventId) {
    const { data } = await apiClient.delete(`/admin/events/${eventId}`);
    return data.event;
  },

  async getVenues() {
    const { data } = await apiClient.get('/admin/venues');
    return data.venues;
  },

  async createVenue(payload) {
    const { data } = await apiClient.post('/admin/venues', payload);
    return data.venue;
  },

  async getShows() {
    const { data } = await apiClient.get('/admin/shows');
    return data.shows;
  },

  async getShowSeatInspector(showId) {
    const { data } = await apiClient.get(`/admin/shows/${showId}/seats`);
    return {
      show: data.show,
      bookedSeatDetails: data.bookedSeatDetails || {},
      bookedCustomers: data.bookedCustomers || [],
    };
  },

  async scheduleShow(payload) {
    const { data } = await apiClient.post('/admin/shows', payload);
    return data.show;
  },

  async getBookingsAnalytics(month) {
    const { data } = await apiClient.get('/admin/bookings', {
      params: month ? { month } : {},
    });
    return { month: data.month, stats: data.stats, bookings: data.bookings };
  },

  async purgeCache() {
    const { data } = await apiClient.post('/admin/cache/purge');
    return data;
  },
};
