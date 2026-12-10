import { RotateCcw } from 'lucide-react';
import { CATEGORIES, FORMATS, GENRES, LANGUAGES } from '../../../shared/utils/constants.js';

export function EventFilters({
  category,
  language,
  format = 'All',
  genre,
  onCategoryChange,
  onLanguageChange,
  onFormatChange,
  onGenreChange,
  onReset,
}) {
  const hasActiveFilter =
    category !== 'All' || language !== 'All' || format !== 'All' || genre !== 'All';

  return (
    <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* Category Tabs */}
        <div className="flex flex-wrap items-center gap-2">
          {CATEGORIES.map((cat) => {
            const active = cat === category;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => onCategoryChange(cat)}
                className={`rounded-full px-3.5 py-1 text-xs font-semibold transition ${
                  active
                    ? 'bg-bms-crimson text-white shadow-sm'
                    : 'bg-gray-100 text-bms-text hover:bg-gray-200'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>

        {/* Language & Genre Selectors */}
        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={language}
            onChange={(e) => onLanguageChange(e.target.value)}
            aria-label="Filter by language"
            className="rounded-md border border-gray-300 bg-white px-2.5 py-1.5 text-xs font-medium text-bms-text focus:border-bms-crimson focus:outline-none"
          >
            <option value="All">All Languages</option>
            {LANGUAGES.map((lang) => (
              <option key={lang} value={lang}>
                {lang}
              </option>
            ))}
          </select>

          <select
            value={format}
            onChange={(e) => onFormatChange?.(e.target.value)}
            aria-label="Filter by format"
            className="rounded-md border border-gray-300 bg-white px-2.5 py-1.5 text-xs font-medium text-bms-text focus:border-bms-crimson focus:outline-none"
          >
            <option value="All">All Formats</option>
            {FORMATS.map((fmt) => (
              <option key={fmt} value={fmt}>
                {fmt}
              </option>
            ))}
          </select>

          <select
            value={genre}
            onChange={(e) => onGenreChange(e.target.value)}
            aria-label="Filter by genre"
            className="rounded-md border border-gray-300 bg-white px-2.5 py-1.5 text-xs font-medium text-bms-text focus:border-bms-crimson focus:outline-none"
          >
            <option value="All">All Genres</option>
            {GENRES.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>

          {hasActiveFilter && (
            <button
              type="button"
              onClick={onReset}
              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold text-bms-crimson hover:bg-bms-crimson/10"
            >
              <RotateCcw className="h-3 w-3" /> Reset
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
