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

  async bulkScheduleShows(payload) {
    const { data } = await apiClient.post('/admin/shows/bulk', payload);
    return data;
  },

  async cancelShow(showId, reason) {
    const { data } = await apiClient.post(`/admin/shows/${showId}/cancel`, { reason });
    return data;
  },

  async toggleSeatBlock(showId, { seatIds, block }) {
    const { data } = await apiClient.patch(`/admin/shows/${showId}/seats/block`, {
      seatIds,
      block,
    });
    return data;
  },

  async getBookingsAnalytics(month) {
    const { data } = await apiClient.get('/admin/bookings', {
      params: month ? { month } : {},
    });
    return {
      month: data.month,
      stats: data.stats,
      charts: data.charts || null,
      bookings: data.bookings,
    };
  },

  async getAuditLogs({ action = 'all', limit = 60 } = {}) {
    const { data } = await apiClient.get('/admin/audit-logs', {
      params: { action, limit },
    });
    return data.logs || [];
  },

  async getSystemHealth() {
    const { data } = await apiClient.get('/admin/system-health');
    return data.health;
  },

  async exportBookingsCsv(month) {
    const response = await apiClient.get('/admin/bookings/export', {
      params: month ? { month } : {},
      responseType: 'blob',
    });
    const disposition = response.headers?.['content-disposition'] || '';
    const match = /filename="?([^";]+)"?/i.exec(disposition);
    const filename = match?.[1] || `bookmyshow-revenue-${month || 'monthly'}.csv`;

    const blob = new Blob([response.data], { type: 'text/csv;charset=utf-8;' });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
    return { filename };
  },

  async purgeCache() {
    const { data } = await apiClient.post('/admin/cache/purge');
    return data;
  },

  async getStaffList(venueId) {
    const { data } = await apiClient.get('/admin/staff', {
      params: venueId && venueId !== 'all' ? { venueId } : {},
    });
    return data.staff || [];
  },

  async createStaff(payload) {
    const { data } = await apiClient.post('/admin/staff', payload);
    return data.staff;
  },

  async updateStaff(staffId, payload) {
    const { data } = await apiClient.patch(`/admin/staff/${staffId}`, payload);
    return data.staff;
  },

  async resetStaffPassword(staffId, password) {
    const { data } = await apiClient.patch(`/admin/staff/${staffId}/password`, { password });
    return data;
  },

  async updateStaffStatus(staffId, isActive) {
    const { data } = await apiClient.patch(`/admin/staff/${staffId}/status`, { isActive });
    return data.staff;
  },

  async getStaffDailyScanReport(date, venueId) {
    const params = {};
    if (date) params.date = date;
    if (venueId && venueId !== 'all') params.venueId = venueId;
    const { data } = await apiClient.get('/admin/staff-scans', { params });
    return data;
  },

  async getPromos() {
    const { data } = await apiClient.get('/admin/promos');
    return data.promos || [];
  },

  async createPromo(payload) {
    const { data } = await apiClient.post('/admin/promos', payload);
    return data.promo;
  },

  async updatePromo(id, payload) {
    const { data } = await apiClient.patch(`/admin/promos/${id}`, payload);
    return data.promo;
  },

  async getSnacks() {
    const { data } = await apiClient.get('/admin/snacks');
    return data.snacks || [];
  },

  async createSnack(payload) {
    const { data } = await apiClient.post('/admin/snacks', payload);
    return data.snack;
  },

  async updateSnack(id, payload) {
    const { data } = await apiClient.patch(`/admin/snacks/${id}`, payload);
    return data.snack;
  },

  async getSupportTickets(status = 'all') {
    const { data } = await apiClient.get('/admin/support', { params: { status } });
    return data.tickets || [];
  },

  async resolveSupportTicket(ticketId, payload) {
    const { data } = await apiClient.patch(`/admin/support/${ticketId}/resolve`, payload);
    return data;
  },

  async getCorporateRequests(status = 'all') {
    const { data } = await apiClient.get('/admin/corporate-requests', { params: { status } });
    return data.requests || [];
  },

  async reviewCorporateRequest(requestId, payload) {
    const { data } = await apiClient.patch(`/admin/corporate-requests/${requestId}`, payload);
    return data.corporateRequest;
  },
};
