import { apiClient } from '../../../app/apiClient.js';

export const eventsApi = {
  async getEvents(filters = {}) {
    const params = {};
    if (filters.city && filters.city !== 'All') params.city = filters.city;
    if (filters.category && filters.category !== 'All') params.category = filters.category;
    if (filters.genre && filters.genre !== 'All') params.genre = filters.genre;
    if (filters.language && filters.language !== 'All') params.language = filters.language;
    if (filters.format && filters.format !== 'All') params.format = filters.format;
    if (filters.releaseStatus && filters.releaseStatus !== 'All') {
      params.releaseStatus = filters.releaseStatus;
    }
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

  async getEventReviews(eventId) {
    const { data } = await apiClient.get(`/events/${eventId}/reviews`);
    return data;
  },

  async submitEventReview({ eventId, rating, comment }) {
    const { data } = await apiClient.post(`/events/${eventId}/reviews`, {
      rating,
      comment,
    });
    return data.review;
  },

  async joinWaitlist({ showId, seatsWanted = 2 }) {
    const { data } = await apiClient.post(`/events/shows/${showId}/waitlist`, {
      seatsWanted,
    });
    return data;
  },

  async getInterestedStatus(eventId) {
    const { data } = await apiClient.get(`/events/${eventId}/interested`);
    return {
      interested: Boolean(data.interested),
      interestedCount: Number(data.interestedCount) || 0,
    };
  },

  async toggleInterested(eventId) {
    const { data } = await apiClient.post(`/events/${eventId}/interested`);
    return {
      interested: Boolean(data.interested),
      interestedCount: Number(data.interestedCount) || 0,
    };
  },

  async getReleaseNotifyStatus(eventId) {
    const { data } = await apiClient.get(`/events/${eventId}/notify-release`);
    return {
      subscribed: Boolean(data.subscribed),
      releaseStatus: data.releaseStatus || 'now_showing',
      subscribersCount: Number(data.subscribersCount) || 0,
    };
  },

  async toggleReleaseNotify(eventId) {
    const { data } = await apiClient.post(`/events/${eventId}/notify-release`);
    return {
      subscribed: Boolean(data.subscribed),
      subscribersCount: Number(data.subscribersCount) || 0,
    };
  },

  async toggleFollowVenue(venueId) {
    const { data } = await apiClient.post(`/events/venues/${venueId}/follow`);
    return data;
  },

  async getRecommendedEvents(city) {
    const { data } = await apiClient.get('/events/recommended', {
      params: city && city !== 'All' ? { city } : {},
    });
    return data;
  },
};
