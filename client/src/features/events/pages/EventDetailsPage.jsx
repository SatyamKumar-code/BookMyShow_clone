import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, BellRing, Calendar, Clock, Heart, MapPin, Play, Star, ThumbsUp, Users } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '../../../app/queryKeys.js';
import { useAuth } from '../../auth/context/AuthContext.jsx';
import { useToast } from '../../../shared/components/Toast.jsx';
import {
  formatDuration,
  formatShortDate,
  formatShowTime,
  formatVotes,
} from '../../../shared/utils/formatters.js';
import { eventsApi } from '../api/eventsApi.js';
import { EventReviewsSection } from '../components/EventReviewsSection.jsx';
import { extractYouTubeEmbedUrl, TrailerModal } from '../components/TrailerModal.jsx';
import { useEventDetailQuery, useEventShowsQuery } from '../hooks/useEvents.js';

export function EventDetailsPage() {
  const { id } = useParams();
  const queryClient = useQueryClient();
  const { selectedCity, isAuthenticated, user, openAuthModal } = useAuth();
  const { showToast } = useToast();

  const [selectedDate, setSelectedDate] = useState('');
  const [selectedLanguage, setSelectedLanguage] = useState('All');
  const [selectedFormat, setSelectedFormat] = useState('All');
  const [selectedAmenity, setSelectedAmenity] = useState('All');
  const [showAllCities, setShowAllCities] = useState(false);
  const [trailerOpen, setTrailerOpen] = useState(false);

  const eventQuery = useEventDetailQuery(id);

  const interestedQuery = useQuery({
    queryKey: ['events', id, 'interested', user?.id],
    queryFn: () => eventsApi.getInterestedStatus(id),
    enabled: Boolean(id && isAuthenticated && user?.role === 'user'),
  });

  const releaseNotifyQuery = useQuery({
    queryKey: ['events', id, 'notify-release', user?.id],
    queryFn: () => eventsApi.getReleaseNotifyStatus(id),
    enabled: Boolean(id && isAuthenticated && user?.role === 'user'),
  });

  const toggleInterestedMutation = useMutation({
    mutationFn: () => eventsApi.toggleInterested(id),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['events', id, 'interested'] });
      queryClient.invalidateQueries({ queryKey: ['events'] });
      showToast(
        res.interested ? 'Marked as Interested 👍' : 'Removed from Interested list',
        'success'
      );
    },
    onError: (err) => showToast(err.message, 'error'),
  });

  const toggleReleaseNotifyMutation = useMutation({
    mutationFn: () => eventsApi.toggleReleaseNotify(id),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['events', id, 'notify-release'] });
      showToast(
        res.subscribed
          ? "Booking Alert ON! We'll email & notify you when shows open."
          : 'Booking open alert turned off.',
        'success'
      );
    },
    onError: (err) => showToast(err.message, 'error'),
  });

  const waitlistMutation = useMutation({
    mutationFn: (showId) => eventsApi.joinWaitlist({ showId, seatsWanted: 2 }),
    onSuccess: (res) => showToast(res.message || 'Joined waitlist!', 'success'),
    onError: (err) => showToast(err.message, 'error'),
  });

  const followVenueMutation = useMutation({
    mutationFn: (venueId) => eventsApi.toggleFollowVenue(venueId),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.me });
      queryClient.invalidateQueries({ queryKey: ['events', 'recommended'] });
      showToast(
        res.following
          ? `Following ${res.venueName}! You'll get new show alerts.`
          : `Unfollowed ${res.venueName}`,
        'success'
      );
    },
    onError: (err) => showToast(err.message, 'error'),
  });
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

  const allVenueAmenities = useMemo(() => {
    const set = new Set();
    for (const entry of venues) {
      for (const a of entry.venue?.amenities || []) {
        set.add(a);
      }
    }
    return Array.from(set);
  }, [venues]);

  const filteredVenues = useMemo(() => {
    if (selectedAmenity === 'All') return venues;
    return venues.filter((entry) => (entry.venue?.amenities || []).includes(selectedAmenity));
  }, [venues, selectedAmenity]);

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

              {/* Signature Rating Box & Trailer Button */}
              <div className="mt-4 flex flex-wrap items-center gap-3">
                <div className="inline-flex items-center gap-4 rounded-lg bg-[#2B3148] px-4 py-2.5 ring-1 ring-white/10">
                  <div className="flex items-center gap-1.5 text-base font-bold">
                    <Star className="h-5 w-5 fill-bms-crimson text-bms-crimson" />
                    <span>{Number(event.rating || 8.5).toFixed(1)}/10</span>
                  </div>
                  <span className="text-xs text-gray-300">
                    {formatVotes(event.votesCount)} Votes
                  </span>
                </div>

                {extractYouTubeEmbedUrl(event.trailerUrl) && (
                  <button
                    type="button"
                    onClick={() => setTrailerOpen(true)}
                    className="inline-flex items-center gap-2 rounded-lg bg-bms-crimson px-4 py-2.5 text-xs font-bold text-white shadow hover:bg-bms-crimson-hover"
                  >
                    <Play className="h-4 w-4 fill-white" />
                    Watch Trailer
                  </button>
                )}

                <button
                  type="button"
                  disabled={toggleInterestedMutation.isPending}
                  onClick={() => {
                    if (!isAuthenticated) {
                      openAuthModal('login');
                      return;
                    }
                    toggleInterestedMutation.mutate();
                  }}
                  className={`inline-flex items-center gap-2 rounded-lg border px-4 py-2.5 text-xs font-bold transition ${
                    interestedQuery.data?.interested
                      ? 'border-bms-green bg-bms-green text-white'
                      : 'border-white/25 bg-white/10 text-white hover:bg-white/20'
                  }`}
                >
                  <ThumbsUp
                    className={`h-4 w-4 ${interestedQuery.data?.interested ? 'fill-white' : ''}`}
                  />
                  {interestedQuery.data?.interested ? "I'm Interested" : 'Interested'}
                  <span>
                    (
                    {interestedQuery.data?.interestedCount ??
                      Number(event.interestedCount || 0)}
                    )
                  </span>
                </button>

                {event.releaseStatus === 'coming_soon' && (
                  <button
                    type="button"
                    disabled={toggleReleaseNotifyMutation.isPending}
                    onClick={() => {
                      if (!isAuthenticated) {
                        openAuthModal('login');
                        return;
                      }
                      toggleReleaseNotifyMutation.mutate();
                    }}
                    className={`inline-flex items-center gap-2 rounded-lg border px-4 py-2.5 text-xs font-bold transition ${
                      releaseNotifyQuery.data?.subscribed
                        ? 'border-amber-400 bg-amber-500 text-white'
                        : 'border-amber-300/60 bg-amber-500/20 text-amber-200 hover:bg-amber-500/30'
                    }`}
                  >
                    <BellRing className="h-4 w-4" />
                    {releaseNotifyQuery.data?.subscribed
                      ? 'Booking Alert Enabled'
                      : 'Notify When Bookings Open'}
                  </button>
                )}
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
                <span className="rounded border border-white/40 px-1.5 py-0.5 text-[11px] font-bold text-white">
                  {event.censorRating || 'UA'}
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

      {/* Cast & Crew Strip */}
      {event.castCrew?.length > 0 && (
        <section className="mx-auto mt-6 max-w-7xl px-4">
          <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-bms-crimson" />
              <h2 className="text-sm font-bold text-bms-text">Cast &amp; Crew</h2>
            </div>
            <div className="mt-3 flex flex-wrap gap-3">
              {event.castCrew.map((member, idx) => (
                <div
                  key={`${member.name}-${idx}`}
                  className="flex items-center gap-2.5 rounded-lg border border-gray-100 bg-gray-50 px-3 py-2"
                >
                  <div className="flex h-8 w-8 items-center justify-center rounded-full bg-bms-slate text-xs font-bold text-white">
                    {member.name.slice(0, 1).toUpperCase()}
                  </div>
                  <div>
                    <p className="text-xs font-bold text-bms-text">{member.name}</p>
                    <p className="text-[11px] text-bms-muted">{member.role || 'Cast'}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Showtimes & Venue Selection */}
      <section className="mx-auto mt-8 max-w-7xl px-4">
        {event.releaseStatus === 'coming_soon' && venues.length === 0 && (
          <div className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-amber-200 bg-amber-50 p-5 shadow-sm">
            <div>
              <span className="rounded bg-amber-500 px-2 py-0.5 text-[10px] font-bold uppercase text-white">
                Coming Soon
              </span>
              <h2 className="mt-1.5 text-base font-bold text-amber-950">
                Bookings haven&apos;t opened yet — releasing {formatShortDate(event.releaseDate)}
              </h2>
              <p className="mt-0.5 text-xs text-amber-800">
                Tap Notify Me to receive an instant email and in-app alert the second cinemas open showtimes.
              </p>
            </div>
            <button
              type="button"
              disabled={toggleReleaseNotifyMutation.isPending}
              onClick={() => {
                if (!isAuthenticated) {
                  openAuthModal('login');
                  return;
                }
                toggleReleaseNotifyMutation.mutate();
              }}
              className={`inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-xs font-bold shadow-sm transition ${
                releaseNotifyQuery.data?.subscribed
                  ? 'bg-bms-green text-white'
                  : 'bg-bms-crimson text-white hover:bg-bms-crimson-hover'
              }`}
            >
              <BellRing className="h-4 w-4" />
              {releaseNotifyQuery.data?.subscribed ? 'Alert Enabled ✓' : 'Notify Me When Live'}
            </button>
          </div>
        )}

        <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          {/* BookMyShow Language & Format Quick Selector */}
          {(showsData?.formatLanguageCombos || []).length > 0 && (
            <div className="mb-4 flex flex-wrap items-center gap-2 border-b border-gray-100 pb-3">
              <span className="text-[11px] font-bold uppercase tracking-wide text-bms-muted">
                Language &amp; Format:
              </span>
              <button
                type="button"
                onClick={() => {
                  setSelectedLanguage('All');
                  setSelectedFormat('All');
                }}
                className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${
                  selectedLanguage === 'All' && selectedFormat === 'All'
                    ? 'border-bms-crimson bg-bms-crimson text-white'
                    : 'border-gray-200 bg-gray-50 text-bms-text hover:bg-gray-100'
                }`}
              >
                All Experiences
              </button>
              {showsData.formatLanguageCombos.map((combo) => {
                const isSelectedCombo =
                  selectedLanguage === combo.language && selectedFormat === combo.format;
                return (
                  <button
                    key={`${combo.language}-${combo.format}`}
                    type="button"
                    onClick={() => {
                      setSelectedLanguage(combo.language);
                      setSelectedFormat(combo.format);
                    }}
                    className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${
                      isSelectedCombo
                        ? 'border-bms-crimson bg-bms-crimson/10 text-bms-crimson'
                        : 'border-gray-200 bg-white text-bms-text hover:border-bms-crimson/60'
                    }`}
                  >
                    {combo.language} · {combo.format}{' '}
                    <span className="text-[10px] opacity-70">({combo.count})</span>
                  </button>
                );
              })}
            </div>
          )}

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

              {allVenueAmenities.length > 0 && (
                <select
                  value={selectedAmenity}
                  onChange={(e) => setSelectedAmenity(e.target.value)}
                  className="rounded-md border border-gray-300 px-2.5 py-1.5 text-xs font-medium"
                >
                  <option value="All">All Amenities</option>
                  {allVenueAmenities.map((amenity) => (
                    <option key={amenity} value={amenity}>
                      {amenity}
                    </option>
                  ))}
                </select>
              )}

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

            {!showsQuery.isLoading && filteredVenues.length === 0 && (
              <div className="py-10 text-center">
                <p className="text-sm font-semibold text-bms-text">
                  No shows available in {showAllCities ? 'any city' : selectedCity} for this selection.
                </p>
                {selectedAmenity !== 'All' ? (
                  <button
                    type="button"
                    onClick={() => setSelectedAmenity('All')}
                    className="mt-3 rounded-md bg-bms-slate px-4 py-2 text-xs font-semibold text-white"
                  >
                    Clear Amenity Filter
                  </button>
                ) : (
                  !showAllCities && (
                    <button
                      type="button"
                      onClick={() => setShowAllCities(true)}
                      className="mt-3 rounded-md bg-bms-crimson px-4 py-2 text-xs font-semibold text-white hover:bg-bms-crimson-hover"
                    >
                      View Shows Across All Cities
                    </button>
                  )
                )}
              </div>
            )}

            {filteredVenues.map(({ venue, showtimes }) => (
              <div
                key={venue._id}
                className="flex flex-col justify-between gap-4 py-5 md:flex-row md:items-center"
              >
                <div className="md:w-1/3">
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-bold text-bms-text">{venue.name}</h3>
                    <button
                      type="button"
                      onClick={() => {
                        if (!isAuthenticated) {
                          openAuthModal('login');
                          return;
                        }
                        followVenueMutation.mutate(venue._id);
                      }}
                      title="Follow cinema for new show alerts"
                      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold transition ${
                        (user?.favoriteVenues || []).includes(venue._id)
                          ? 'border-bms-crimson bg-bms-crimson/10 text-bms-crimson'
                          : 'border-gray-200 text-bms-muted hover:border-bms-crimson hover:text-bms-crimson'
                      }`}
                    >
                      <Heart
                        className={`h-2.5 w-2.5 ${
                          (user?.favoriteVenues || []).includes(venue._id)
                            ? 'fill-bms-crimson'
                            : ''
                        }`}
                      />
                      {(user?.favoriteVenues || []).includes(venue._id) ? 'Following' : 'Follow'}
                    </button>
                  </div>
                  <p className="mt-0.5 flex items-center gap-1 text-xs text-bms-muted">
                    <MapPin className="h-3.5 w-3.5 text-bms-crimson" />
                    {venue.address || venue.city} · {venue.screenName}
                  </p>
                  {venue.amenities?.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {venue.amenities.map((amenity) => (
                        <span
                          key={amenity}
                          className="rounded bg-gray-100 px-2 py-0.5 text-[10px] font-semibold text-bms-muted"
                        >
                          {amenity}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex flex-1 flex-wrap gap-3">
                  {showtimes.map((show) => {
                    if (show.availableCount === 0 || show.occupancyStatus === 'sold_out') {
                      return (
                        <button
                          key={show._id}
                          type="button"
                          onClick={() => {
                            if (!isAuthenticated) {
                              openAuthModal('login');
                              return;
                            }
                            waitlistMutation.mutate(show._id);
                          }}
                          className="flex min-w-[128px] flex-col items-center rounded-md border border-gray-300 bg-gray-50 px-3.5 py-2 text-center transition hover:border-amber-400 hover:bg-amber-50"
                        >
                          <span className="text-xs font-bold text-bms-muted">
                            {formatShowTime(show.startTime)}
                          </span>
                          <span className="mt-0.5 inline-flex items-center gap-1 text-[10px] font-semibold text-amber-700">
                            <BellRing className="h-3 w-3" /> Sold Out · Notify Me
                          </span>
                        </button>
                      );
                    }

                    const isAlmostFull = show.occupancyStatus === 'almost_full';
                    const isFillingFast = show.occupancyStatus === 'filling_fast';
                    const pillClasses = isAlmostFull
                      ? 'border-bms-crimson text-bms-crimson hover:bg-bms-crimson hover:text-white'
                      : isFillingFast
                        ? 'border-amber-500 text-amber-700 hover:bg-amber-500 hover:text-white'
                        : 'border-bms-green text-bms-green hover:bg-bms-green hover:text-white';
                    const statusLabel = isAlmostFull
                      ? `${show.format} · Almost Full (${show.availableCount})`
                      : isFillingFast
                        ? `${show.format} · Filling Fast (${show.availableCount})`
                        : `${show.language || 'EN'} · ${show.format} (${show.availableCount})`;

                    return (
                      <Link
                        key={show._id}
                        to={`/shows/${show._id}/seats`}
                        className={`group flex min-w-[122px] flex-col items-center rounded-md border px-3.5 py-2 text-center transition ${pillClasses}`}
                      >
                        <span className="text-xs font-bold">{formatShowTime(show.startTime)}</span>
                        <span className="mt-0.5 text-[10px] text-bms-muted group-hover:text-white/95">
                          {statusLabel}
                        </span>
                      </Link>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <EventReviewsSection eventId={event._id} />

      <TrailerModal
        isOpen={trailerOpen}
        onClose={() => setTrailerOpen(false)}
        title={event.title}
        trailerUrl={event.trailerUrl}
      />
    </div>
  );
}
