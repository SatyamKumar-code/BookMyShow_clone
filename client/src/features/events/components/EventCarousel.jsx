import { useRef } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { EventCard } from './EventCard.jsx';

export function EventCarousel({ title, subtitle, events, onSeeAll }) {
  const scrollRef = useRef(null);

  if (!events?.length) return null;

  function scrollByDirection(direction) {
    if (!scrollRef.current) return;
    const amount = direction === 'left' ? -480 : 480;
    scrollRef.current.scrollBy({ left: amount, behavior: 'smooth' });
  }

  return (
    <section className="relative">
      <div className="mb-4 flex items-end justify-between">
        <div>
          <h2 className="text-xl font-bold text-bms-text sm:text-2xl">{title}</h2>
          {subtitle && <p className="mt-0.5 text-xs text-bms-muted">{subtitle}</p>}
        </div>
        {onSeeAll && (
          <button
            type="button"
            onClick={onSeeAll}
            className="text-xs font-semibold text-bms-crimson hover:underline"
          >
            See All &rsaquo;
          </button>
        )}
      </div>

      <div className="group/carousel relative">
        <button
          type="button"
          onClick={() => scrollByDirection('left')}
          aria-label="Scroll left"
          className="absolute -left-3 top-1/3 z-10 hidden h-10 w-10 items-center justify-center rounded-full bg-black/60 text-white shadow-md transition hover:bg-black/80 group-hover/carousel:md:flex"
        >
          <ChevronLeft className="h-5 w-5" />
        </button>

        <div
          ref={scrollRef}
          className="flex gap-5 overflow-x-auto scroll-smooth pb-2 no-scrollbar"
        >
          {events.map((event) => (
            <EventCard key={event._id} event={event} />
          ))}
        </div>

        <button
          type="button"
          onClick={() => scrollByDirection('right')}
          aria-label="Scroll right"
          className="absolute -right-3 top-1/3 z-10 hidden h-10 w-10 items-center justify-center rounded-full bg-black/60 text-white shadow-md transition hover:bg-black/80 group-hover/carousel:md:flex"
        >
          <ChevronRight className="h-5 w-5" />
        </button>
      </div>
    </section>
  );
}
