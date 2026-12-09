import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Calendar, Clock, MapPin, Star } from 'lucide-react';
import { useAuth } from '../../auth/context/AuthContext.jsx';
import {
  formatDuration,
  formatShortDate,
  formatShowTime,
  formatVotes,
} from '../../../shared/utils/formatters.js';
import { useEventDetailQuery, useEventShowsQuery } from '../hooks/useEvents.js';

export function EventDetailsPage() {
  const { id } = useParams();
  const { selectedCity } = useAuth();

  const [selectedDate, setSelectedDate] = useState('');
  const [selectedLanguage, setSelectedLanguage] = useState('All');
  const [selectedFormat, setSelectedFormat] = useState('All');
  const [showAllCities, setShowAllCities] = useState(false);

  const eventQuery = useEventDetailQuery(id);
  const showsQuery = useEventShowsQuery(id, {
    city: showAllCities ? 'All' : selectedCity,
    ...(selectedDate ? { date: selectedDate } : {}),
    ...(selectedLanguage !== 'All' ? { language: selectedLanguage } : {}),
    ...(selectedFormat !== 'All' ? { format: selectedFormat } : {}),
  });

  const event = eventQuery.data;
  const showsData = showsQuery.data;
  const venues = showsData?.venues || [];
  const availableDates = showsData?.availableDates || [];
  const activeDate = selectedDate || showsData?.selectedDate || '';

  const dateCards = useMemo(
    () =>
      availableDates.map((isoDate) => {
        const d = new Date(`${isoDate}T00:00:00`);
        return {
          isoDate,
          day: d.toLocaleDateString('en-IN', { weekday: 'short' }),
          dateNum: d.getDate(),
          month: d.toLocaleDateString('en-IN', { month: 'short' }),
        };
      }),
    [availableDates]
  );

  if (eventQuery.isLoading) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-16 text-center text-sm text-bms-muted">
        Loading event details...
      </div>
    );
  }

  if (eventQuery.isError || !event) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <p className="text-base font-semibold text-bms-crimson">
          {eventQuery.error?.message || 'Event not found'}
        </p>
        <Link to="/" className="mt-4 inline-block text-sm font-semibold text-bms-slate underline">
          Back to Home
        </Link>
      </div>
    );
  }

  return (
    <div className="pb-16">
      {/* Dark Slate Hero Banner */}
      <section className="relative overflow-hidden bg-bms-slate text-white">
        {event.bannerUrl && (
          <img
            src={event.bannerUrl}
            alt={event.title}
            className="absolute inset-0 h-full w-full object-cover opacity-25 blur-[2px]"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-r from-bms-slate-dark via-bms-slate/90 to-bms-slate/75" />

        <div className="relative mx-auto max-w-7xl px-4 py-8">
          <Link
            to="/"
            className="mb-5 inline-flex items-center gap-1.5 text-xs font-medium text-gray-300 hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" /> Back to Events
          </Link>

          <div className="flex flex-col gap-6 sm:flex-row sm:items-center">
            {/* 2:3 Poster Inset */}
            <div className="w-44 shrink-0 overflow-hidden rounded-lg bg-black/30 shadow-2xl ring-1 ring-white/15 sm:w-56">
              <div className="aspect-[2/3]">
                <img
                  src={event.posterUrl}
                  alt={event.title}
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="bg-black/90 py-1.5 text-center text-xs text-gray-200">
                In cinemas &amp; venues
              </div>
            </div>

            {/* Event Metadata */}
            <div className="flex-1">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="rounded bg-bms-crimson px-2 py-0.5 font-bold uppercase">
                  {event.category}
                </span>
                <span className="text-gray-300">
                  {event.cities?.join(' · ') || selectedCity}
                </span>
              </div>

              <h1 className="mt-2 text-2xl font-bold tracking-tight sm:text-4xl">
                {event.title}
              </h1>

              {/* Signature Rating Box */}
              <div className="mt-4 inline-flex items-center gap-4 rounded-lg bg-[#2B3148] px-4 py-2.5 ring-1 ring-white/10">
                <div className="flex items-center gap-1.5 text-base font-bold">
                  <Star className="h-5 w-5 fill-bms-crimson text-bms-crimson" />
                  <span>{Number(event.rating || 8.5).toFixed(1)}/10</span>
                </div>
                <span className="text-xs text-gray-300">
                  {formatVotes(event.votesCount)} Votes
                </span>
              </div>

              <div className="mt-4 flex flex-wrap gap-2 text-xs">
                {event.formats?.map((fmt) => (
                  <span key={fmt} className="rounded bg-white/95 px-2.5 py-1 font-semibold text-bms-slate">
                    {fmt}
                  </span>
                ))}
                {event.languages?.map((lang) => (
                  <span key={lang} className="rounded bg-white/15 px-2.5 py-1 font-medium text-white">
                    {lang}
                  </span>
                ))}
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-4 text-xs text-gray-300">
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5" />
                  {formatDuration(event.durationMinutes)}
                </span>
                <span>•</span>
                <span>{event.genres?.join(', ')}</span>
                <span>•</span>
                <span className="inline-flex items-center gap-1">
                  <Calendar className="h-3.5 w-3.5" />
                  {formatShortDate(event.releaseDate)}
                </span>
              </div>

              <div className="mt-5 max-w-2xl">
                <h2 className="text-sm font-bold uppercase tracking-wide text-gray-200">
                  About the {event.category}
                </h2>
                <p className="mt-1 text-sm leading-relaxed text-gray-300">
                  {event.description}
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Showtimes & Venue Selection */}
      <section className="mx-auto mt-8 max-w-7xl px-4">
        <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-gray-100 pb-4">
            {/* Date Picker Strip */}
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
              {dateCards.length > 0 ? (
                dateCards.map((item) => {
                  const active = item.isoDate === activeDate;
                  return (
                    <button
                      key={item.isoDate}
                      type="button"
                      onClick={() => setSelectedDate(item.isoDate)}
                      className={`flex w-14 shrink-0 flex-col items-center rounded-lg py-1.5 text-center transition ${
                        active
                          ? 'bg-bms-crimson text-white shadow-sm'
                          : 'bg-gray-50 text-bms-text hover:bg-gray-100'
                      }`}
                    >
                      <span className="text-[10px] uppercase">{item.day}</span>
                      <span className="text-base font-bold leading-tight">{item.dateNum}</span>
                      <span className="text-[10px] uppercase">{item.month}</span>
                    </button>
                  );
                })
              ) : (
                <span className="text-xs text-bms-muted">No upcoming dates scheduled</span>
              )}
            </div>

            {/* Language / Format / City Scope Filters */}
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={selectedLanguage}
                onChange={(e) => setSelectedLanguage(e.target.value)}
                className="rounded-md border border-gray-300 px-2.5 py-1.5 text-xs font-medium"
              >
                <option value="All">All Languages</option>
                {event.languages?.map((lang) => (
                  <option key={lang} value={lang}>
                    {lang}
                  </option>
                ))}
              </select>

              <select
                value={selectedFormat}
                onChange={(e) => setSelectedFormat(e.target.value)}
                className="rounded-md border border-gray-300 px-2.5 py-1.5 text-xs font-medium"
              >
                <option value="All">All Formats</option>
                {event.formats?.map((fmt) => (
                  <option key={fmt} value={fmt}>
                    {fmt}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => setShowAllCities((prev) => !prev)}
                className="rounded-md border border-gray-300 px-2.5 py-1.5 text-xs font-semibold text-bms-crimson hover:bg-gray-50"
              >
                {showAllCities ? `Only ${selectedCity}` : 'Show All Cities'}
              </button>
            </div>
          </div>

          {/* Venue List */}
          <div className="mt-4 divide-y divide-gray-100">
            {showsQuery.isLoading && (
              <p className="py-8 text-center text-sm text-bms-muted">Loading showtimes...</p>
            )}

            {!showsQuery.isLoading && venues.length === 0 && (
              <div className="py-10 text-center">
                <p className="text-sm font-semibold text-bms-text">
                  No shows available in {showAllCities ? 'any city' : selectedCity} for this selection.
                </p>
                {!showAllCities && (
                  <button
                    type="button"
                    onClick={() => setShowAllCities(true)}
                    className="mt-3 rounded-md bg-bms-crimson px-4 py-2 text-xs font-semibold text-white hover:bg-bms-crimson-hover"
                  >
                    View Shows Across All Cities
                  </button>
                )}
              </div>
            )}

            {venues.map(({ venue, showtimes }) => (
              <div
                key={venue._id}
                className="flex flex-col justify-between gap-4 py-5 md:flex-row md:items-center"
              >
                <div className="md:w-1/3">
                  <h3 className="text-sm font-bold text-bms-text">{venue.name}</h3>
                  <p className="mt-0.5 flex items-center gap-1 text-xs text-bms-muted">
                    <MapPin className="h-3.5 w-3.5 text-bms-crimson" />
                    {venue.address || venue.city} · {venue.screenName}
                  </p>
                </div>

                <div className="flex flex-1 flex-wrap gap-3">
                  {showtimes.map((show) => (
                    <Link
                      key={show._id}
                      to={`/shows/${show._id}/seats`}
                      className="group flex min-w-[116px] flex-col items-center rounded-md border border-bms-green px-3.5 py-2 text-center transition hover:bg-bms-green hover:text-white"
                    >
                      <span className="text-xs font-bold text-bms-green group-hover:text-white">
                        {formatShowTime(show.startTime)}
                      </span>
                      <span className="mt-0.5 text-[10px] text-bms-muted group-hover:text-white/90">
                        {show.format} · {show.availableCount} left
                      </span>
                    </Link>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
