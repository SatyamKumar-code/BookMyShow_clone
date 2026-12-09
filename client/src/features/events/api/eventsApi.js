import { apiClient } from '../../../app/apiClient.js';

export const eventsApi = {
  async getEvents(filters = {}) {
    const params = {};
    if (filters.city && filters.city !== 'All') params.city = filters.city;
    if (filters.category && filters.category !== 'All') params.category = filters.category;
    if (filters.genre && filters.genre !== 'All') params.genre = filters.genre;
    if (filters.language && filters.language !== 'All') params.language = filters.language;
    if (filters.search) params.search = filters.search;

    const { data } = await apiClient.get('/events', { params });
    return { events: data.events || [], cacheHit: Boolean(data.cacheHit) };
  },

  async getEventById(eventId) {
    const { data } = await apiClient.get(`/events/${eventId}`);
    return data.event;
  },

  async getEventShows(eventId, params = {}) {
    const { data } = await apiClient.get(`/events/${eventId}/shows`, { params });
    return data;
  },

  async getShowSeats(showId) {
    const { data } = await apiClient.get(`/events/shows/${showId}/seats`);
    return data.show;
  },
};
