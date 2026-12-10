import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, Film, Star, Zap } from 'lucide-react';
import { useAuth } from '../../auth/context/AuthContext.jsx';
import { formatDuration, formatVotes } from '../../../shared/utils/formatters.js';
import { eventsApi } from '../api/eventsApi.js';
import { EventCard } from '../components/EventCard.jsx';
import { EventCarousel } from '../components/EventCarousel.jsx';
import { EventFilters } from '../components/EventFilters.jsx';
import { useEventsQuery } from '../hooks/useEvents.js';

export function HomePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { selectedCity, isAuthenticated, user } = useAuth();

  const urlCategory = searchParams.get('category') || 'All';
  const urlSearch = searchParams.get('search') || '';

  const [category, setCategory] = useState(urlCategory);
  const [language, setLanguage] = useState('All');
  const [format, setFormat] = useState('All');
  const [genre, setGenre] = useState('All');
  const [includeAllCities, setIncludeAllCities] = useState(false);
  const [heroIndex, setHeroIndex] = useState(0);

  useEffect(() => {
    setCategory(urlCategory);
  }, [urlCategory]);

  const effectiveCity = includeAllCities ? 'All' : selectedCity;

  const { data, isLoading, isError, error } = useEventsQuery({
    city: effectiveCity,
    category,
    language,
    format,
    genre,
    search: urlSearch,
  });

  const recommendedQuery = useQuery({
    queryKey: ['events', 'recommended', effectiveCity, user?.id],
    queryFn: () => eventsApi.getRecommendedEvents(effectiveCity),
    enabled: Boolean(isAuthenticated && user?.role === 'user'),
  });

  const events = data?.events || [];
  const recommendedEvents = recommendedQuery.data?.events || [];
  const cacheHit = data?.cacheHit;

  const featuredEvents = useMemo(() => {
    const featured = events.filter((e) => e.isFeatured);
    return featured.length ? featured : events.slice(0, 3);
  }, [events]);

  useEffect(() => {
    setHeroIndex(0);
  }, [featuredEvents.length]);

  useEffect(() => {
    if (featuredEvents.length <= 1) return;
    const timer = setInterval(() => {
      setHeroIndex((prev) => (prev + 1) % featuredEvents.length);
    }, 6000);
    return () => clearInterval(timer);
  }, [featuredEvents.length]);

  const isFiltered =
    category !== 'All' ||
    language !== 'All' ||
    format !== 'All' ||
    genre !== 'All' ||
    Boolean(urlSearch);

  const comingSoonEvents = useMemo(
    () => events.filter((e) => e.releaseStatus === 'coming_soon'),
    [events]
  );

  const movieEvents = useMemo(
    () => events.filter((e) => e.category === 'Movie' && e.releaseStatus !== 'coming_soon'),
    [events]
  );

  const liveEvents = useMemo(
    () => events.filter((e) => e.category !== 'Movie' && e.releaseStatus !== 'coming_soon'),
    [events]
  );

  function handleCategoryChange(nextCategory) {
    setCategory(nextCategory);
    const nextParams = new URLSearchParams(searchParams);
    if (nextCategory === 'All') {
      nextParams.delete('category');
    } else {
      nextParams.set('category', nextCategory);
    }
    setSearchParams(nextParams);
  }

  function handleResetFilters() {
    setCategory('All');
    setLanguage('All');
    setFormat('All');
    setGenre('All');
    setSearchParams({});
  }

  const heroEvent = featuredEvents[heroIndex];

  return (
    <div className="pb-12">
      {/* Hero Spotlight Carousel */}
      {!isFiltered && heroEvent && (
        <section className="relative bg-bms-slate text-white">
          <div className="relative mx-auto max-w-7xl overflow-hidden px-4 py-6 sm:py-8">
            <div className="relative flex min-h-[260px] items-end overflow-hidden rounded-xl bg-bms-slate-dark shadow-xl sm:min-h-[320px]">
              <img
                src={heroEvent.bannerUrl || heroEvent.posterUrl}
                alt={heroEvent.title}
                className="absolute inset-0 h-full w-full object-cover opacity-55"
              />
              <div className="absolute inset-0 bg-gradient-to-r from-bms-slate-dark via-bms-slate-dark/80 to-transparent" />

              <div className="relative z-10 flex w-full flex-col justify-between gap-6 p-6 sm:flex-row sm:items-end sm:p-8">
                <div className="max-w-xl">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="rounded bg-bms-crimson px-2 py-0.5 font-bold uppercase tracking-wide text-white">
                      {heroEvent.category}
                    </span>
                    <span className="flex items-center gap-1 rounded bg-black/50 px-2 py-0.5 font-semibold text-white">
                      <Star className="h-3.5 w-3.5 fill-bms-crimson text-bms-crimson" />
                      {Number(heroEvent.rating || 8.5).toFixed(1)}/10 ·{' '}
                      {formatVotes(heroEvent.votesCount)} Votes
                    </span>
                    {heroEvent.durationMinutes && (
                      <span className="text-gray-300">
                        {formatDuration(heroEvent.durationMinutes)}
                      </span>
                    )}
                  </div>

                  <h1 className="mt-3 text-2xl font-bold tracking-tight sm:text-4xl">
                    {heroEvent.title}
                  </h1>
                  <p className="mt-2 line-clamp-2 text-xs text-gray-200 sm:text-sm">
                    {heroEvent.description}
                  </p>

                  <div className="mt-4 flex flex-wrap items-center gap-3">
                    <Link
                      to={`/events/${heroEvent._id}`}
                      className="rounded-md bg-bms-crimson px-6 py-2.5 text-sm font-semibold text-white shadow transition hover:bg-bms-crimson-hover"
                    >
                      Book Tickets
                    </Link>
                    <span className="text-xs text-gray-300">
                      {heroEvent.languages?.join(' · ')}
                    </span>
                  </div>
                </div>

                {featuredEvents.length > 1 && (
                  <div className="flex items-center gap-2 self-end">
                    <button
                      type="button"
                      onClick={() =>
                        setHeroIndex(
                          (prev) => (prev - 1 + featuredEvents.length) % featuredEvents.length
                        )
                      }
                      aria-label="Previous featured event"
                      className="rounded-full bg-black/50 p-2 text-white hover:bg-black/80"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setHeroIndex((prev) => (prev + 1) % featuredEvents.length)
                      }
                      aria-label="Next featured event"
                      className="rounded-full bg-black/50 p-2 text-white hover:bg-black/80"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Main Content Container */}
      <div className="mx-auto mt-6 max-w-7xl space-y-8 px-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-bms-muted">
            <span>
              Showing events in <strong className="text-bms-text">{effectiveCity}</strong>
            </span>
            <button
              type="button"
              onClick={() => setIncludeAllCities((prev) => !prev)}
              className="font-semibold text-bms-crimson hover:underline"
            >
              {includeAllCities ? `Filter to ${selectedCity}` : 'Browse all cities'}
            </button>
          </div>

          {data && (
            <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-0.5 text-[11px] font-medium text-bms-muted ring-1 ring-gray-200">
              <Zap className={`h-3 w-3 ${cacheHit ? 'text-bms-green' : 'text-amber-500'}`} />
              {cacheHit ? 'Redis Cache HIT' : 'Live DB Query'}
            </span>
          )}
        </div>

        <EventFilters
          category={category}
          language={language}
          format={format}
          genre={genre}
          onCategoryChange={handleCategoryChange}
          onLanguageChange={setLanguage}
          onFormatChange={setFormat}
          onGenreChange={setGenre}
          onReset={handleResetFilters}
        />

        {isLoading && (
          <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
            {Array.from({ length: 5 }).map((_, idx) => (
              <div key={idx} className="animate-pulse space-y-2">
                <div className="aspect-[2/3] w-full rounded-lg bg-gray-200" />
                <div className="h-4 w-3/4 rounded bg-gray-200" />
                <div className="h-3 w-1/2 rounded bg-gray-200" />
              </div>
            ))}
          </div>
        )}

        {isError && (
          <div className="rounded-xl border border-bms-crimson/30 bg-white p-6 text-center text-sm text-bms-crimson shadow-sm">
            Could not load events: {error.message}
          </div>
        )}

        {!isLoading && !isError && events.length === 0 && (
          <div className="rounded-xl border border-gray-200 bg-white p-12 text-center shadow-sm">
            <Film className="mx-auto h-10 w-10 text-gray-300" />
            <h3 className="mt-3 text-base font-bold text-bms-text">
              No matching events in {effectiveCity}
            </h3>
            <p className="mt-1 text-xs text-bms-muted">
              Try browsing all cities, clearing filters, or seeding demo events from Admin Studio.
            </p>
            <div className="mt-4 flex justify-center gap-3">
              {!includeAllCities && (
                <button
                  type="button"
                  onClick={() => setIncludeAllCities(true)}
                  className="rounded-md bg-bms-crimson px-4 py-2 text-xs font-semibold text-white hover:bg-bms-crimson-hover"
                >
                  Browse All Cities
                </button>
              )}
              {isFiltered && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="rounded-md border border-gray-300 px-4 py-2 text-xs font-semibold text-bms-text hover:bg-gray-50"
                >
                  Reset Filters
                </button>
              )}
            </div>
          </div>
        )}

        {!isLoading && !isError && events.length > 0 && (
          <>
            {isFiltered ? (
              <section>
                <h2 className="mb-4 text-xl font-bold text-bms-text">
                  {urlSearch
                    ? `Search results for "${urlSearch}" (${events.length})`
                    : `${category === 'All' ? 'Filtered Events' : `${category}s`} (${events.length})`}
                </h2>
                <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
                  {events.map((event) => (
                    <EventCard key={event._id} event={event} />
                  ))}
                </div>
              </section>
            ) : (
              <div className="space-y-10">
                {recommendedEvents.length > 0 && (
                  <EventCarousel
                    title="Recommended For You"
                    subtitle={
                      recommendedQuery.data?.followedVenueCount > 0 ||
                      recommendedQuery.data?.preferredGenres?.length > 0
                        ? `Tailored from your ${
                            recommendedQuery.data?.followedVenueCount || 0
                          } followed cinema(s) & favorite genres`
                        : `Top-rated picks for you in ${effectiveCity}`
                    }
                    events={recommendedEvents}
                    onSeeAll={() => handleCategoryChange('All')}
                  />
                )}

                <EventCarousel
                  title="Recommended Movies"
                  subtitle={`Now playing in ${effectiveCity}`}
                  events={movieEvents}
                  onSeeAll={() => handleCategoryChange('Movie')}
                />

                <EventCarousel
                  title="Live Concerts, Comedy & Sports"
                  subtitle="Curated live experiences near you"
                  events={liveEvents}
                  onSeeAll={() => handleCategoryChange('Concert')}
                />

                {comingSoonEvents.length > 0 && (
                  <EventCarousel
                    title="Coming Soon · Booking Alerts"
                    subtitle="Tap Notify Me to get instant alerts as soon as tickets open"
                    events={comingSoonEvents}
                  />
                )}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
