import { apiClient } from '../../../app/apiClient.js';

export const staffApi = {
  async scanTicket(qrPayload, options = {}) {
    const { data } = await apiClient.post('/staff/scan', {
      qrPayload,
      seatsToCheckIn: options.seatsToCheckIn,
      checkInCount: options.checkInCount,
      previewOnly: Boolean(options.previewOnly),
    });
    return data;
  },

  async getMyScans(date) {
    const { data } = await apiClient.get('/staff/my-scans', {
      params: date ? { date } : {},
    });
    return data;
  },

  async getUpcomingSevenDays() {
    const { data } = await apiClient.get('/staff/upcoming-7days');
    return data;
  },

  async getShowManifest(showId) {
    const { data } = await apiClient.get(`/staff/manifest/${showId}`);
    return data.manifest;
  },

  async syncOfflineScans(scans) {
    const { data } = await apiClient.post('/staff/sync-offline', { scans });
    return data;
  },

  async getStaffConcessions(status = 'all') {
    const { data } = await apiClient.get('/staff/concessions', {
      params: status && status !== 'all' ? { status } : {},
    });
    return data.orders || [];
  },

  async updateConcessionStatus({ orderId, status }) {
    const { data } = await apiClient.patch(`/staff/concessions/${orderId}/status`, {
      status,
    });
    return data.order;
  },
};
