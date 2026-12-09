import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarPlus, Edit3, Eye, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { queryKeys } from '../../../app/queryKeys.js';
import { useToast } from '../../../shared/components/Toast.jsx';
import { formatCurrency, formatShortDate, formatShowTime } from '../../../shared/utils/formatters.js';
import { adminApi } from '../api/adminApi.js';
import { BookingsTable } from '../components/BookingsTable.jsx';
import { EventFormModal } from '../components/EventFormModal.jsx';
import { RevenueStats } from '../components/RevenueStats.jsx';
import { SeatLayoutBuilder } from '../components/SeatLayoutBuilder.jsx';
import { ShowSeatInspectorModal } from '../components/ShowSeatInspectorModal.jsx';
import { StaffManagementPanel } from '../components/StaffManagementPanel.jsx';
import { QrTicketScanner } from '../../staff/components/QrTicketScanner.jsx';

export function AdminDashboardPage() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const [activeTab, setActiveTab] = useState('events');
  const [eventModalOpen, setEventModalOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState(null);
  const [inspectingShowId, setInspectingShowId] = useState(null);
  const [selectedMonth, setSelectedMonth] = useState(() =>
    new Date().toISOString().slice(0, 7)
  );

  // Schedule Show state
  const [showEventId, setShowEventId] = useState('');
  const [showVenueId, setShowVenueId] = useState('');
  const [showDateTime, setShowDateTime] = useState(() => {
    const d = new Date(Date.now() + 24 * 60 * 60 * 1000);
    d.setMinutes(0, 0, 0);
    return d.toISOString().slice(0, 16);
  });
  const [showFormat, setShowFormat] = useState('2D');
  const [showLanguage, setShowLanguage] = useState('English');

  const eventsQuery = useQuery({
    queryKey: ['admin', 'events'],
    queryFn: adminApi.getEvents,
  });

  const venuesQuery = useQuery({
    queryKey: queryKeys.adminVenues,
    queryFn: adminApi.getVenues,
  });

  const showsQuery = useQuery({
    queryKey: ['admin', 'shows'],
    queryFn: adminApi.getShows,
  });

  const analyticsQuery = useQuery({
    queryKey: [...queryKeys.adminBookings, selectedMonth],
    queryFn: () => adminApi.getBookingsAnalytics(selectedMonth),
  });

  const saveEventMutation = useMutation({
    mutationFn: (payload) =>
      editingEvent
        ? adminApi.updateEvent(editingEvent._id, payload)
        : adminApi.createEvent(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'events'] });
      queryClient.invalidateQueries({ queryKey: ['events'] });
      showToast(
        editingEvent ? 'Event updated & Redis cache invalidated' : 'Event created & cache refreshed',
        'success'
      );
    },
  });

  const deleteEventMutation = useMutation({
    mutationFn: adminApi.deleteEvent,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'events'] });
      queryClient.invalidateQueries({ queryKey: ['events'] });
      showToast('Event archived and cache invalidated', 'info');
    },
  });

  const createVenueMutation = useMutation({
    mutationFn: adminApi.createVenue,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.adminVenues });
      showToast('Venue & seat grid saved!', 'success');
    },
  });

  const scheduleShowMutation = useMutation({
    mutationFn: adminApi.scheduleShow,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'shows'] });
      queryClient.invalidateQueries({ queryKey: ['events'] });
      showToast('Showtime scheduled with generated seat inventory!', 'success');
    },
    onError: (err) => showToast(err.message, 'error'),
  });

  const purgeCacheMutation = useMutation({
    mutationFn: adminApi.purgeCache,
    onSuccess: (res) => {
      showToast(res.message || 'Redis event cache purged', 'success');
    },
    onError: (err) => showToast(err.message, 'error'),
  });

  function handleScheduleSubmit(e) {
    e.preventDefault();
    if (!showEventId || !showVenueId || !showDateTime) {
      showToast('Please select an event, venue, and showtime', 'error');
      return;
    }
    scheduleShowMutation.mutate({
      eventId: showEventId,
      venueId: showVenueId,
      startTime: new Date(showDateTime).toISOString(),
      format: showFormat,
      language: showLanguage,
    });
  }

  const events = eventsQuery.data || [];
  const venues = venuesQuery.data || [];
  const shows = showsQuery.data || [];

  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-bms-text">Admin Studio</h1>
          <p className="text-sm text-bms-muted">
            Manage events, custom auditorium seat grids, showtimes &amp; live revenue.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2 rounded-md border border-gray-300 bg-white px-3 py-1.5 shadow-sm">
            <span className="text-xs font-medium text-bms-muted">Month:</span>
            <input
              type="month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="text-xs font-semibold text-bms-text focus:outline-none"
            />
          </div>

          <button
            type="button"
            onClick={() => purgeCacheMutation.mutate()}
            disabled={purgeCacheMutation.isPending}
            className="inline-flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-3.5 py-2 text-xs font-semibold text-bms-text shadow-sm hover:bg-gray-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${purgeCacheMutation.isPending ? 'animate-spin' : ''}`} />
            Invalidate Redis Cache
          </button>

          <button
            type="button"
            onClick={() => {
              setEditingEvent(null);
              setEventModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-md bg-bms-crimson px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-bms-crimson-hover"
          >
            <Plus className="h-4 w-4" />
            Create Event
          </button>
        </div>
      </div>

      {/* KPI Stats */}
      <div className="mt-6">
        <RevenueStats stats={analyticsQuery.data?.stats} selectedMonth={selectedMonth} />
      </div>

      {/* Navigation Tabs */}
      <div className="mt-8 border-b border-gray-200">
        <div className="flex gap-6 overflow-x-auto text-sm font-semibold">
          {[
            { id: 'events', label: `Events & Shows (${events.length})` },
            { id: 'venues', label: `Venues & Seat Grids (${venues.length})` },
            { id: 'bookings', label: 'Live Bookings & Revenue' },
            { id: 'staff', label: 'Staff & Daily Scans' },
            { id: 'scanner', label: 'Gate QR Scanner' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`whitespace-nowrap border-b-2 pb-3 transition ${
                activeTab === tab.id
                  ? 'border-bms-crimson text-bms-crimson'
                  : 'border-transparent text-bms-muted hover:text-bms-text'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Tab Content */}
      <div className="mt-6">
        {activeTab === 'events' && (
          <div className="space-y-8">
            {/* Events List */}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {events.map((ev) => (
                <div
                  key={ev._id}
                  className={`flex gap-4 rounded-xl border bg-white p-4 shadow-sm ${
                    ev.isActive ? 'border-gray-200' : 'border-red-200 opacity-70'
                  }`}
                >
                  <img
                    src={ev.posterUrl}
                    alt={ev.title}
                    className="h-28 w-20 shrink-0 rounded-md object-cover bg-gray-100"
                  />
                  <div className="flex flex-1 flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="rounded bg-bms-slate/10 px-2 py-0.5 text-[10px] font-bold uppercase text-bms-slate">
                          {ev.category}
                        </span>
                        {!ev.isActive && (
                          <span className="text-[10px] font-bold text-bms-crimson">Archived</span>
                        )}
                      </div>
                      <h3 className="mt-1 line-clamp-1 text-sm font-bold text-bms-text">
                        {ev.title}
                      </h3>
                      <p className="mt-0.5 line-clamp-1 text-xs text-bms-muted">
                        {ev.languages?.join(', ')} · {ev.formats?.join(', ')}
                      </p>
                      <p className="mt-1 text-[11px] text-bms-muted">
                        Cities: {ev.cities?.length ? ev.cities.join(', ') : 'None yet'}
                      </p>
                    </div>

                    <div className="mt-3 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingEvent(ev);
                          setEventModalOpen(true);
                        }}
                        className="inline-flex items-center gap-1 rounded border border-gray-200 px-2.5 py-1 text-xs font-medium text-bms-text hover:bg-gray-50"
                      >
                        <Edit3 className="h-3 w-3" /> Edit
                      </button>
                      {ev.isActive && (
                        <button
                          type="button"
                          onClick={() => deleteEventMutation.mutate(ev._id)}
                          className="inline-flex items-center gap-1 rounded border border-red-200 px-2.5 py-1 text-xs font-medium text-bms-crimson hover:bg-red-50"
                        >
                          <Trash2 className="h-3 w-3" /> Archive
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Schedule Showtime Panel */}
            <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
              <div className="flex items-center gap-2">
                <CalendarPlus className="h-5 w-5 text-bms-crimson" />
                <h3 className="text-base font-bold text-bms-text">Schedule New Showtime</h3>
              </div>

              <form
                onSubmit={handleScheduleSubmit}
                className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6"
              >
                <select
                  value={showEventId}
                  onChange={(e) => setShowEventId(e.target.value)}
                  className="rounded-md border border-gray-300 px-3 py-2 text-sm lg:col-span-2"
                  required
                >
                  <option value="">Select Event...</option>
                  {events
                    .filter((ev) => ev.isActive)
                    .map((ev) => (
                      <option key={ev._id} value={ev._id}>
                        {ev.title}
                      </option>
                    ))}
                </select>

                <select
                  value={showVenueId}
                  onChange={(e) => setShowVenueId(e.target.value)}
                  className="rounded-md border border-gray-300 px-3 py-2 text-sm lg:col-span-2"
                  required
                >
                  <option value="">Select Venue &amp; Screen...</option>
                  {venues.map((v) => (
                    <option key={v._id} value={v._id}>
                      {v.city} — {v.name} ({v.screenName})
                    </option>
                  ))}
                </select>

                <input
                  type="datetime-local"
                  value={showDateTime}
                  onChange={(e) => setShowDateTime(e.target.value)}
                  className="rounded-md border border-gray-300 px-3 py-2 text-sm"
                  required
                />

                <button
                  type="submit"
                  disabled={scheduleShowMutation.isPending}
                  className="rounded-md bg-bms-slate px-4 py-2 text-sm font-semibold text-white hover:bg-bms-slate-dark disabled:opacity-60"
                >
                  {scheduleShowMutation.isPending ? 'Scheduling...' : 'Add Showtime'}
                </button>

                <div className="flex gap-2 sm:col-span-2 lg:col-span-3">
                  <input
                    type="text"
                    value={showFormat}
                    onChange={(e) => setShowFormat(e.target.value)}
                    placeholder="Format (e.g., IMAX 2D)"
                    className="w-1/2 rounded-md border border-gray-300 px-3 py-1.5 text-xs"
                  />
                  <input
                    type="text"
                    value={showLanguage}
                    onChange={(e) => setShowLanguage(e.target.value)}
                    placeholder="Language (e.g., Hindi)"
                    className="w-1/2 rounded-md border border-gray-300 px-3 py-1.5 text-xs"
                  />
                </div>
              </form>

              {/* Upcoming Scheduled Shows */}
              {shows.length > 0 && (
                <div className="mt-6 overflow-x-auto">
                  <table className="min-w-full divide-y divide-gray-200 text-left text-xs">
                    <thead className="bg-gray-50 font-semibold uppercase text-bms-muted">
                      <tr>
                        <th className="px-3 py-2.5">Event</th>
                        <th className="px-3 py-2.5">Venue</th>
                        <th className="px-3 py-2.5">Date &amp; Time</th>
                        <th className="px-3 py-2.5">Format / Lang</th>
                        <th className="px-3 py-2.5">Seats (Booked / Total)</th>
                        <th className="px-3 py-2.5">Live Seat Map</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {shows.slice(0, 12).map((s) => (
                        <tr key={s._id}>
                          <td className="px-3 py-2.5 font-semibold text-bms-text">
                            {s.event?.title || 'Event'}
                          </td>
                          <td className="px-3 py-2.5 text-bms-muted">
                            {s.venue?.name} ({s.city})
                          </td>
                          <td className="px-3 py-2.5 text-bms-text">
                            {formatShortDate(s.startTime)} · {formatShowTime(s.startTime)}
                          </td>
                          <td className="px-3 py-2.5 text-bms-muted">
                            {s.format} · {s.language}
                          </td>
                          <td className="px-3 py-2.5 font-medium text-bms-green">
                            <div>
                              {s.bookedSeats} / {s.totalSeats}
                            </div>
                            {s.bookedSeatIds?.length > 0 && (
                              <div className="mt-0.5 max-w-[180px] truncate text-[10px] text-bms-muted">
                                Booked: {s.bookedSeatIds.join(', ')}
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-2.5">
                            <button
                              type="button"
                              onClick={() => setInspectingShowId(s._id)}
                              className="inline-flex items-center gap-1 rounded border border-bms-slate/30 px-2.5 py-1 text-[11px] font-semibold text-bms-slate hover:bg-bms-slate hover:text-white"
                            >
                              <Eye className="h-3 w-3" /> Inspect Seats
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'venues' && (
          <div className="space-y-6">
            <SeatLayoutBuilder
              onCreateVenue={createVenueMutation.mutateAsync}
              isSubmitting={createVenueMutation.isPending}
            />

            {venues.length > 0 && (
              <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
                <h3 className="text-sm font-bold text-bms-text">Saved Venues</h3>
                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {venues.map((v) => (
                    <div
                      key={v._id}
                      className="rounded-lg border border-gray-200 p-3.5 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-bms-text">{v.name}</span>
                        <span className="rounded bg-bms-crimson/10 px-2 py-0.5 font-semibold text-bms-crimson">
                          {v.city}
                        </span>
                      </div>
                      <p className="mt-0.5 text-bms-muted">
                        {v.screenName} · {v.layoutConfig?.rows}×{v.layoutConfig?.cols} grid
                      </p>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {v.layoutConfig?.tiers?.map((t) => (
                          <span
                            key={t.name}
                            className="rounded bg-gray-100 px-2 py-0.5 text-[11px] text-bms-text"
                          >
                            {t.name}: {formatCurrency(t.price)}
                          </span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab === 'bookings' && (
          <BookingsTable
            bookings={analyticsQuery.data?.bookings || []}
            selectedMonth={selectedMonth}
          />
        )}

        {activeTab === 'staff' && <StaffManagementPanel />}

        {activeTab === 'scanner' && (
          <QrTicketScanner
            onScanComplete={() => {
              queryClient.invalidateQueries({ queryKey: ['admin', 'staff-scans'] });
              queryClient.invalidateQueries({ queryKey: queryKeys.adminBookings });
            }}
          />
        )}
      </div>

      <EventFormModal
        isOpen={eventModalOpen}
        onClose={() => setEventModalOpen(false)}
        onSave={saveEventMutation.mutateAsync}
        initialEvent={editingEvent}
        isSubmitting={saveEventMutation.isPending}
      />

      <ShowSeatInspectorModal
        showId={inspectingShowId}
        onClose={() => setInspectingShowId(null)}
      />
    </div>
  );
}
