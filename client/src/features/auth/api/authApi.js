import { apiClient } from '../../../app/apiClient.js';

export const authApi = {
  async register(payload) {
    const { data } = await apiClient.post('/auth/register', payload);
    return data.user;
  },

  async login(payload) {
    const { data } = await apiClient.post('/auth/login', payload);
    return data;
  },

  async verifyLogin2fa({ email, otp }) {
    const { data } = await apiClient.post('/auth/login/verify-2fa', { email, otp });
    return data.user;
  },

  async toggleTwoFactor({ enabled }) {
    const { data } = await apiClient.post('/auth/2fa/toggle', { enabled });
    return data;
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

  async changePassword({ currentPassword, newPassword }) {
    const { data } = await apiClient.post('/auth/change-password', {
      currentPassword,
      newPassword,
    });
    return data;
  },

  async logoutAllDevices() {
    const { data } = await apiClient.post('/auth/logout-all');
    return data;
  },
};
