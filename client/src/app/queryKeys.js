export const queryKeys = {
  health: ['health'],
  me: ['auth', 'me'],
  events: (filters = {}) => ['events', filters],
  eventDetail: (eventId) => ['events', 'detail', eventId],
  eventShows: (eventId, params = {}) => ['events', 'shows', eventId, params],
  showSeats: (showId) => ['shows', 'seats', showId],
  myBookings: ['bookings', 'my'],
  bookingDetail: (bookingCode) => ['bookings', 'detail', bookingCode],
  adminVenues: ['admin', 'venues'],
  adminBookings: ['admin', 'bookings'],
};
