import { apiClient } from '../../../app/apiClient.js';

export const authApi = {
  async register(payload) {
    const { data } = await apiClient.post('/auth/register', payload);
    return data.user;
  },

  async login(payload) {
    const { data } = await apiClient.post('/auth/login', payload);
    return data.user;
  },

  async logout() {
    await apiClient.post('/auth/logout');
  },

  async getMe() {
    try {
      const { data } = await apiClient.get('/auth/me');
      return data.user;
    } catch (err) {
      if (err.status === 401) {
        return null;
      }
      throw err;
    }
  },

  async updateCity(city) {
    const { data } = await apiClient.patch('/auth/city', { city });
    return data.user;
  },

  async forgotPassword(email) {
    const { data } = await apiClient.post('/auth/forgot-password', { email });
    return data;
  },

  async resetPassword({ email, otp, newPassword }) {
    const { data } = await apiClient.post('/auth/reset-password', {
      email,
      otp,
      newPassword,
    });
    return data;
  },
};
