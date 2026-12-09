import { apiClient } from '../../../app/apiClient.js';

export const staffApi = {
  async scanTicket(qrPayload, options = {}) {
    const { data } = await apiClient.post('/staff/scan', {
      qrPayload,
      seatsToCheckIn: options.seatsToCheckIn,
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
};
