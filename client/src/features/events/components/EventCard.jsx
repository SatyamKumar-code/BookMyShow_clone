import { Link } from 'react-router-dom';
import { Star, ThumbsUp } from 'lucide-react';
import { formatVotes } from '../../../shared/utils/formatters.js';

export function EventCard({ event }) {
  return (
    <Link
      to={`/events/${event._id}`}
      className="group block w-44 shrink-0 sm:w-48 md:w-52"
    >
      <div className="relative aspect-[2/3] w-full overflow-hidden rounded-lg bg-gray-200 shadow-sm transition-transform duration-200 group-hover:-translate-y-1 group-hover:shadow-md">
        <img
          src={event.posterUrl}
          alt={event.title}
          loading="lazy"
          className="h-full w-full object-cover"
        />

        {/* Top-left format / coming-soon badge */}
        {event.releaseStatus === 'coming_soon' ? (
          <span className="absolute left-2 top-2 rounded bg-amber-500 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white shadow">
            Coming Soon
          </span>
        ) : (
          event.formats?.[0] && (
            <span className="absolute left-2 top-2 rounded bg-black/70 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white">
              {event.formats[0]}
            </span>
          )
        )}

        {Number(event.interestedCount) > 0 && (
          <span className="absolute right-2 top-2 inline-flex items-center gap-1 rounded bg-black/75 px-1.5 py-0.5 text-[10px] font-bold text-bms-green">
            <ThumbsUp className="h-3 w-3 fill-bms-green" />
            {event.interestedCount}
          </span>
        )}

        {/* Signature BookMyShow dark rating strip */}
        <div className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-black/85 px-2.5 py-1.5 text-xs text-white">
          <span className="flex items-center gap-1 font-semibold">
            <Star className="h-3.5 w-3.5 fill-bms-crimson text-bms-crimson" />
            {Number(event.rating || 8.5).toFixed(1)}/10
          </span>
          <span className="text-[11px] text-gray-300">
            {formatVotes(event.votesCount)} Votes
          </span>
        </div>
      </div>

      <h3 className="mt-2.5 line-clamp-1 text-base font-bold text-bms-text group-hover:text-bms-crimson">
        {event.title}
      </h3>
      <p className="mt-0.5 line-clamp-1 text-xs text-bms-muted">
        <span className="mr-1.5 inline-block rounded border border-gray-300 px-1 py-0 text-[10px] font-bold text-bms-text">
          {event.censorRating || 'UA'}
        </span>
        {event.genres?.length ? event.genres.join(' / ') : event.category}
      </p>
      <p className="mt-0.5 line-clamp-1 text-[11px] text-gray-400">
        {event.languages?.join(', ')}
      </p>
    </Link>
  );
}
