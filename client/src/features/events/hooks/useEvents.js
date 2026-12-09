import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '../../../app/queryKeys.js';
import { eventsApi } from '../api/eventsApi.js';

export function useEventsQuery(filters) {
  return useQuery({
    queryKey: queryKeys.events(filters),
    queryFn: () => eventsApi.getEvents(filters),
  });
}

export function useEventDetailQuery(eventId) {
  return useQuery({
    queryKey: queryKeys.eventDetail(eventId),
    queryFn: () => eventsApi.getEventById(eventId),
    enabled: Boolean(eventId),
  });
}

export function useEventShowsQuery(eventId, params) {
  return useQuery({
    queryKey: queryKeys.eventShows(eventId, params),
    queryFn: () => eventsApi.getEventShows(eventId, params),
    enabled: Boolean(eventId),
  });
}
