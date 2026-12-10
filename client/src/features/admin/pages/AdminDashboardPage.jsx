import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Ban, CalendarPlus, Download, Edit3, Eye, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { queryKeys } from '../../../app/queryKeys.js';
import { useToast } from '../../../shared/components/Toast.jsx';
import { FORMATS, LANGUAGES } from '../../../shared/utils/constants.js';
import { formatCurrency, formatShortDate, formatShowTime } from '../../../shared/utils/formatters.js';
import { adminApi } from '../api/adminApi.js';
import { AdminAnalyticsCharts } from '../components/AdminAnalyticsCharts.jsx';
import { AuditLogPanel } from '../components/AuditLogPanel.jsx';
import { BookingsTable } from '../components/BookingsTable.jsx';
import { CorporateRequestsPanel } from '../components/CorporateRequestsPanel.jsx';
import { EventFormModal } from '../components/EventFormModal.jsx';
import { RevenueStats } from '../components/RevenueStats.jsx';
import { SeatLayoutBuilder } from '../components/SeatLayoutBuilder.jsx';
import { ShowSeatInspectorModal } from '../components/ShowSeatInspectorModal.jsx';
import { StaffManagementPanel } from '../components/StaffManagementPanel.jsx';
import { SupportDeskPanel } from '../components/SupportDeskPanel.jsx';
import { SystemHealthPanel } from '../components/SystemHealthPanel.jsx';
import { PromosAndSnacksPanel } from '../components/PromosAndSnacksPanel.jsx';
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
  const [scheduleMode, setScheduleMode] = useState('single'); // 'single' | 'bulk'
  const [showEventId, setShowEventId] = useState('');
  const [showVenueId, setShowVenueId] = useState('');
  const [showDateTime, setShowDateTime] = useState(() => {
    const d = new Date(Date.now() + 24 * 60 * 60 * 1000);
    d.setMinutes(0, 0, 0);
    return d.toISOString().slice(0, 16);
  });
  const [bulkStartDate, setBulkStartDate] = useState(() =>
    new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
  );
  const [bulkEndDate, setBulkEndDate] = useState(() =>
    new Date(Date.now() + 4 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
  );
  const [bulkTimeSlots, setBulkTimeSlots] = useState(['10:30', '14:00', '18:00', '21:15']);
  const [customSlotInput, setCustomSlotInput] = useState('');
  const [bulkResult, setBulkResult] = useState(null);
  const [showFormat, setShowFormat] = useState('2D');
  const [showLanguage, setShowLanguage] = useState('English');
  const [dynamicPricingEnabled, setDynamicPricingEnabled] = useState(false);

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

  const bulkScheduleMutation = useMutation({
    mutationFn: adminApi.bulkScheduleShows,
    onSuccess: (res) => {
      setBulkResult(res);
      queryClient.invalidateQueries({ queryKey: ['admin', 'shows'] });
      queryClient.invalidateQueries({ queryKey: ['events'] });
      showToast(
        `Bulk scheduled ${res.createdCount} showtime(s)${
          res.skippedCount > 0 ? ` (${res.skippedCount} conflict(s) skipped)` : '!'
        }`,
        res.createdCount > 0 ? 'success' : 'error'
      );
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

  const cancelShowMutation = useMutation({
    mutationFn: ({ showId, reason }) => adminApi.cancelShow(showId, reason),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'shows'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'bookings'] });
      showToast(
        `Show cancelled. ${res.refundedBookingsCount} booking(s) refunded (₹${res.totalRefundedAmount}).`,
        'success'
      );
    },
    onError: (err) => showToast(err.message, 'error'),
  });

  const exportCsvMutation = useMutation({
    mutationFn: () => adminApi.exportBookingsCsv(selectedMonth),
    onSuccess: (res) => {
      showToast(`Exported ${res.filename}`, 'success');
    },
    onError: (err) => showToast(err.message, 'error'),
  });

  function handleScheduleSubmit(e) {
    e.preventDefault();
    if (!showEventId || !showVenueId) {
      showToast('Please select an event and venue', 'error');
      return;
    }

    if (scheduleMode === 'bulk') {
      if (!bulkStartDate || !bulkEndDate || bulkTimeSlots.length === 0) {
        showToast('Please select a date range and at least one time slot', 'error');
        return;
      }
      setBulkResult(null);
      bulkScheduleMutation.mutate({
        eventId: showEventId,
        venueId: showVenueId,
        startDate: bulkStartDate,
        endDate: bulkEndDate,
        timeSlots: bulkTimeSlots,
        format: showFormat,
        language: showLanguage,
        dynamicPricingEnabled,
      });
      return;
    }

    if (!showDateTime) {
      showToast('Please select a showtime date and time', 'error');
      return;
    }
    scheduleShowMutation.mutate({
      eventId: showEventId,
      venueId: showVenueId,
      startTime: new Date(showDateTime).toISOString(),
      format: showFormat,
      language: showLanguage,
      dynamicPricingEnabled,
    });
  }

  function toggleBulkSlot(slot) {
    setBulkTimeSlots((prev) =>
      prev.includes(slot) ? prev.filter((s) => s !== slot) : [...prev, slot].sort()
    );
  }

  function handleAddCustomSlot() {
    const clean = customSlotInput.trim();
    if (!/^\d{2}:\d{2}$/.test(clean)) {
      showToast('Enter time slot in HH:MM (24-hr) format, e.g. 16:30', 'error');
      return;
    }
    if (!bulkTimeSlots.includes(clean)) {
      setBulkTimeSlots((prev) => [...prev, clean].sort());
    }
    setCustomSlotInput('');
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
            onClick={() => exportCsvMutation.mutate()}
            disabled={exportCsvMutation.isPending}
            className="inline-flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-3.5 py-2 text-xs font-semibold text-bms-text shadow-sm hover:bg-gray-50 disabled:opacity-60"
          >
            <Download className="h-3.5 w-3.5 text-bms-crimson" />
            {exportCsvMutation.isPending ? 'Exporting CSV...' : 'Export Monthly CSV'}
          </button>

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
            { id: 'promos', label: 'Promos & F&B' },
            { id: 'staff', label: 'Staff & Daily Scans' },
            { id: 'scanner', label: 'Gate QR Scanner' },
            { id: 'support', label: 'Support Desk' },
            { id: 'audit', label: 'Audit Log' },
            { id: 'system', label: 'System Health' },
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
                        <div className="flex items-center gap-1.5">
                          {ev.releaseStatus === 'coming_soon' && (
                            <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                              Coming Soon
                            </span>
                          )}
                          {!ev.isActive && (
                            <span className="text-[10px] font-bold text-bms-crimson">Archived</span>
                          )}
                        </div>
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
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <CalendarPlus className="h-5 w-5 text-bms-crimson" />
                  <div>
                    <h3 className="text-base font-bold text-bms-text">Schedule Showtimes</h3>
                    <p className="text-[11px] text-bms-muted">
                      Screen Conflict Guard automatically blocks overlapping shows on the same auditorium (+20m buffer).
                    </p>
                  </div>
                </div>

                <div className="inline-flex rounded-lg border border-gray-200 bg-gray-50 p-1 text-xs font-semibold">
                  <button
                    type="button"
                    onClick={() => {
                      setScheduleMode('single');
                      setBulkResult(null);
                    }}
                    className={`rounded-md px-3 py-1 transition ${
                      scheduleMode === 'single'
                        ? 'bg-white text-bms-crimson shadow-sm'
                        : 'text-bms-muted hover:text-bms-text'
                    }`}
                  >
                    Single Showtime
                  </button>
                  <button
                    type="button"
                    onClick={() => setScheduleMode('bulk')}
                    className={`rounded-md px-3 py-1 transition ${
                      scheduleMode === 'bulk'
                        ? 'bg-white text-bms-crimson shadow-sm'
                        : 'text-bms-muted hover:text-bms-text'
                    }`}
                  >
                    Bulk Multi-Day
                  </button>
                </div>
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

                {scheduleMode === 'single' ? (
                  <>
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
                  </>
                ) : (
                  <>
                    <input
                      type="date"
                      value={bulkStartDate}
                      onChange={(e) => setBulkStartDate(e.target.value)}
                      aria-label="Bulk start date"
                      className="rounded-md border border-gray-300 px-3 py-2 text-sm"
                      required
                    />
                    <input
                      type="date"
                      value={bulkEndDate}
                      onChange={(e) => setBulkEndDate(e.target.value)}
                      aria-label="Bulk end date"
                      className="rounded-md border border-gray-300 px-3 py-2 text-sm"
                      required
                    />
                  </>
                )}

                {scheduleMode === 'bulk' && (
                  <div className="space-y-2 rounded-lg border border-gray-200 bg-gray-50 p-3 sm:col-span-2 lg:col-span-6">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-bms-text">
                        Daily Showtime Slots ({bulkTimeSlots.length} selected):
                      </span>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="time"
                          value={customSlotInput}
                          onChange={(e) => setCustomSlotInput(e.target.value)}
                          className="rounded border border-gray-300 bg-white px-2 py-1 text-xs"
                        />
                        <button
                          type="button"
                          onClick={handleAddCustomSlot}
                          className="rounded border border-bms-slate/40 bg-white px-2.5 py-1 text-xs font-semibold text-bms-slate hover:bg-bms-slate hover:text-white"
                        >
                          + Add Slot
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {[...new Set(['10:30', '14:00', '18:00', '21:15', ...bulkTimeSlots])]
                        .sort()
                        .map((slot) => {
                          const active = bulkTimeSlots.includes(slot);
                          return (
                            <button
                              key={slot}
                              type="button"
                              onClick={() => toggleBulkSlot(slot)}
                              className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${
                                active
                                  ? 'border-bms-crimson bg-bms-crimson text-white'
                                  : 'border-gray-300 bg-white text-bms-muted hover:text-bms-text'
                              }`}
                            >
                              {slot}
                            </button>
                          );
                        })}
                    </div>

                    <div className="flex justify-end pt-1">
                      <button
                        type="submit"
                        disabled={bulkScheduleMutation.isPending}
                        className="rounded-md bg-bms-crimson px-5 py-2 text-xs font-bold text-white shadow-sm hover:bg-bms-crimson-hover disabled:opacity-60"
                      >
                        {bulkScheduleMutation.isPending
                          ? 'Scheduling Shows...'
                          : 'Bulk Schedule Showtimes'}
                      </button>
                    </div>
                  </div>
                )}

                {bulkResult && (
                  <div className="rounded-lg border border-bms-slate/20 bg-bms-canvas/60 px-4 py-3 text-xs sm:col-span-2 lg:col-span-6">
                    <p className="font-bold text-bms-text">
                      Created <span className="text-bms-green">{bulkResult.createdCount}</span> showtime(s) · Skipped{' '}
                      <span className="text-bms-crimson">{bulkResult.skippedCount}</span> screen conflict(s)
                    </p>
                    {bulkResult.skippedConflicts?.length > 0 && (
                      <ul className="mt-1.5 list-disc space-y-0.5 pl-4 text-[11px] text-bms-muted">
                        {bulkResult.skippedConflicts.slice(0, 5).map((c, idx) => (
                          <li key={idx}>
                            {formatShortDate(c.startTime)} {formatShowTime(c.startTime)} conflicted with{' '}
                            <strong>{c.conflictWith}</strong>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}

                <div className="flex gap-2 sm:col-span-2 lg:col-span-3">
                  <select
                    value={showFormat}
                    onChange={(e) => setShowFormat(e.target.value)}
                    aria-label="Showtime Format"
                    className="w-1/2 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs"
                  >
                    {FORMATS.map((fmt) => (
                      <option key={fmt} value={fmt}>
                        {fmt}
                      </option>
                    ))}
                  </select>
                  <select
                    value={showLanguage}
                    onChange={(e) => setShowLanguage(e.target.value)}
                    aria-label="Showtime Language"
                    className="w-1/2 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs"
                  >
                    {LANGUAGES.map((lang) => (
                      <option key={lang} value={lang}>
                        {lang}
                      </option>
                    ))}
                  </select>
                </div>

                <label className="flex cursor-pointer items-center gap-2 rounded-md border border-gray-200 bg-gray-50 px-3 py-1.5 text-xs font-medium text-bms-text sm:col-span-2 lg:col-span-3">
                  <input
                    type="checkbox"
                    checked={dynamicPricingEnabled}
                    onChange={(e) => setDynamicPricingEnabled(e.target.checked)}
                    className="rounded text-bms-crimson focus:ring-bms-crimson"
                  />
                  <span>
                    Enable Smart Dynamic Pricing{' '}
                    <span className="text-[11px] text-bms-muted">
                      (Early-Bird -15% &gt;48h · Filling Fast +15% ≥70% · Weekend +10%)
                    </span>
                  </span>
                </label>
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
                        <th className="px-3 py-2.5">Live Seat Map &amp; Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {shows.slice(0, 12).map((s) => (
                        <tr key={s._id} className={s.isCancelled ? 'bg-red-50/40' : ''}>
                          <td className="px-3 py-2.5 font-semibold text-bms-text">
                            <div className="flex items-center gap-2">
                              <span>{s.event?.title || 'Event'}</span>
                              {s.isCancelled && (
                                <span className="rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-bold text-red-700">
                                  Cancelled
                                </span>
                              )}
                            </div>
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
                              {s.blockedSeats > 0 && (
                                <span className="ml-1.5 text-[10px] text-slate-600">
                                  ({s.blockedSeats} blocked)
                                </span>
                              )}
                            </div>
                            {s.bookedSeatIds?.length > 0 && (
                              <div className="mt-0.5 max-w-[180px] truncate text-[10px] text-bms-muted">
                                Booked: {s.bookedSeatIds.join(', ')}
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-2.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setInspectingShowId(s._id)}
                                className="inline-flex items-center gap-1 rounded border border-bms-slate/30 px-2.5 py-1 text-[11px] font-semibold text-bms-slate hover:bg-bms-slate hover:text-white"
                              >
                                <Eye className="h-3 w-3" /> Inspect Seats
                              </button>
                              {!s.isCancelled && (
                                <button
                                  type="button"
                                  disabled={cancelShowMutation.isPending}
                                  onClick={() => {
                                    const reason = window.prompt(
                                      `Cancel "${s.event?.title || 'Show'}" and issue 100% refund to all booked customers? Enter cancellation reason:`,
                                      'Technical maintenance / unavoidable circumstances'
                                    );
                                    if (reason !== null) {
                                      cancelShowMutation.mutate({ showId: s._id, reason });
                                    }
                                  }}
                                  className="inline-flex items-center gap-1 rounded border border-red-200 px-2.5 py-1 text-[11px] font-semibold text-red-700 hover:bg-red-600 hover:text-white disabled:opacity-50"
                                >
                                  <Ban className="h-3 w-3" /> Cancel Show
                                </button>
                              )}
                            </div>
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
          <div className="space-y-6">
            <AdminAnalyticsCharts
              charts={analyticsQuery.data?.charts}
              selectedMonth={selectedMonth}
            />
            <BookingsTable
              bookings={analyticsQuery.data?.bookings || []}
              selectedMonth={selectedMonth}
              onExportCsv={() => exportCsvMutation.mutate()}
              isExportingCsv={exportCsvMutation.isPending}
            />
            <CorporateRequestsPanel />
          </div>
        )}

        {activeTab === 'promos' && <PromosAndSnacksPanel />}

        {activeTab === 'staff' && <StaffManagementPanel />}

        {activeTab === 'scanner' && (
          <QrTicketScanner
            onScanComplete={() => {
              queryClient.invalidateQueries({ queryKey: ['admin', 'staff-scans'] });
              queryClient.invalidateQueries({ queryKey: queryKeys.adminBookings });
            }}
          />
        )}

        {activeTab === 'support' && <SupportDeskPanel />}
        {activeTab === 'audit' && <AuditLogPanel />}
        {activeTab === 'system' && <SystemHealthPanel />}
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
