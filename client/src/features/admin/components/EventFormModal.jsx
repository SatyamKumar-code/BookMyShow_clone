import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { CENSOR_RATINGS, CITIES, FORMATS, GENRES, LANGUAGES } from '../../../shared/utils/constants.js';

function formatCastInput(castCrew) {
  if (!Array.isArray(castCrew) || castCrew.length === 0) return '';
  return castCrew.map((item) => (item.role ? `${item.name} (${item.role})` : item.name)).join(', ');
}

function parseCastInput(text) {
  return String(text || '')
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)
    .map((entry) => {
      const match = entry.match(/^(.+?)\s*\(([^)]+)\)\s*$/);
      if (match) {
        return { name: match[1].trim(), role: match[2].trim() };
      }
      return { name: entry, role: 'Cast' };
    });
}

export function EventFormModal({ isOpen, onClose, onSave, initialEvent, isSubmitting }) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('Movie');
  const [durationMinutes, setDurationMinutes] = useState(140);
  const [rating, setRating] = useState(8.8);
  const [censorRating, setCensorRating] = useState('UA');
  const [castCrewInput, setCastCrewInput] = useState('');
  const [posterUrl, setPosterUrl] = useState('');
  const [bannerUrl, setBannerUrl] = useState('');
  const [trailerUrl, setTrailerUrl] = useState('');
  const [selectedGenres, setSelectedGenres] = useState(['Action']);
  const [selectedLanguages, setSelectedLanguages] = useState(['English', 'Hindi']);
  const [selectedFormats, setSelectedFormats] = useState(['2D']);
  const [selectedCities, setSelectedCities] = useState(['Mumbai']);
  const [releaseStatus, setReleaseStatus] = useState('now_showing');
  const [isFeatured, setIsFeatured] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (initialEvent) {
      setTitle(initialEvent.title || '');
      setDescription(initialEvent.description || '');
      setCategory(initialEvent.category || 'Movie');
      setDurationMinutes(initialEvent.durationMinutes || 120);
      setRating(initialEvent.rating || 8.5);
      setCensorRating(initialEvent.censorRating || 'UA');
      setCastCrewInput(formatCastInput(initialEvent.castCrew));
      setPosterUrl(initialEvent.posterUrl || '');
      setBannerUrl(initialEvent.bannerUrl || '');
      setTrailerUrl(initialEvent.trailerUrl || '');
      setSelectedGenres(initialEvent.genres || []);
      setSelectedLanguages(initialEvent.languages || ['English']);
      setSelectedFormats(initialEvent.formats || ['2D']);
      setSelectedCities(initialEvent.cities || []);
      setReleaseStatus(initialEvent.releaseStatus || 'now_showing');
      setIsFeatured(Boolean(initialEvent.isFeatured));
    } else {
      setTitle('');
      setDescription('');
      setCategory('Movie');
      setDurationMinutes(140);
      setRating(8.8);
      setCensorRating('UA');
      setCastCrewInput('');
      setPosterUrl(
        'https://images.unsplash.com/photo-1536440136628-849c177e76a1?auto=format&fit=crop&w=600&h=900&q=80'
      );
      setBannerUrl('');
      setTrailerUrl('');
      setSelectedGenres(['Action', 'Thriller']);
      setSelectedLanguages(['Hindi', 'English']);
      setSelectedFormats(['2D', 'IMAX 2D']);
      setSelectedCities(['Mumbai']);
      setReleaseStatus('now_showing');
      setIsFeatured(false);
    }
    setErrorMsg('');
  }, [initialEvent, isOpen]);

  if (!isOpen) return null;

  function toggleArrayValue(list, setList, value) {
    setList(list.includes(value) ? list.filter((v) => v !== value) : [...list, value]);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setErrorMsg('');
    try {
      await onSave({
        title: title.trim(),
        description: description.trim(),
        category,
        durationMinutes: Number(durationMinutes),
        rating: Number(rating),
        censorRating,
        castCrew: parseCastInput(castCrewInput),
        posterUrl: posterUrl.trim(),
        bannerUrl: bannerUrl.trim() || posterUrl.trim(),
        trailerUrl: trailerUrl.trim(),
        genres: selectedGenres,
        languages: selectedLanguages,
        formats: selectedFormats,
        cities: selectedCities,
        releaseStatus,
        isFeatured,
      });
      onClose();
    } catch (err) {
      setErrorMsg(err.message);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      onClick={onClose}
    >
      <div
        className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl bg-white p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-gray-100 pb-3">
          <h2 className="text-lg font-bold text-bms-text">
            {initialEvent ? 'Edit Event' : 'Create New Event'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1 text-bms-muted hover:bg-gray-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {errorMsg && (
          <div className="mt-3 rounded-md border border-bms-crimson/30 bg-bms-crimson/10 px-3 py-2 text-xs font-medium text-bms-crimson">
            {errorMsg}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-bms-muted">Title</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Pushpa 2: The Rule"
                className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-bms-crimson focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-bms-muted">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
              >
                {['Movie', 'Concert', 'Comedy', 'Sports'].map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-medium text-bms-muted">Duration (min)</label>
                <input
                  type="number"
                  min={15}
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(e.target.value)}
                  className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-bms-muted">Rating (0–10)</label>
                <input
                  type="number"
                  step="0.1"
                  min={0}
                  max={10}
                  value={rating}
                  onChange={(e) => setRating(e.target.value)}
                  className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-bms-muted">Poster URL (2:3 ratio)</label>
              <input
                type="url"
                required
                value={posterUrl}
                onChange={(e) => setPosterUrl(e.target.value)}
                className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-bms-muted">Banner URL (optional)</label>
              <input
                type="url"
                value={bannerUrl}
                onChange={(e) => setBannerUrl(e.target.value)}
                placeholder="Wide backdrop image URL"
                className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-bms-muted">
                YouTube Trailer URL (optional)
              </label>
              <input
                type="url"
                value={trailerUrl}
                onChange={(e) => setTrailerUrl(e.target.value)}
                placeholder="https://www.youtube.com/watch?v=..."
                className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-bms-muted">Censor Certificate</label>
              <select
                value={censorRating}
                onChange={(e) => setCensorRating(e.target.value)}
                className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
              >
                {CENSOR_RATINGS.map((cert) => (
                  <option key={cert} value={cert}>
                    {cert}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-bms-muted">Release Status</label>
              <select
                value={releaseStatus}
                onChange={(e) => setReleaseStatus(e.target.value)}
                className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
              >
                <option value="now_showing">Now Showing (Bookings Open)</option>
                <option value="coming_soon">Coming Soon (Notify Subscribers)</option>
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-bms-muted">
                Cast &amp; Crew (comma-separated, e.g. Allu Arjun (Lead), Sukumar (Director))
              </label>
              <input
                type="text"
                value={castCrewInput}
                onChange={(e) => setCastCrewInput(e.target.value)}
                placeholder="Actor Name (Lead), Director Name (Director)"
                className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-bms-muted">Synopsis</label>
              <textarea
                required
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-bms-crimson focus:outline-none"
              />
            </div>
          </div>

          {/* Chip Groups */}
          <div>
            <label className="block text-xs font-medium text-bms-muted">Genres</label>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {GENRES.map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => toggleArrayValue(selectedGenres, setSelectedGenres, g)}
                  className={`rounded-full border px-2.5 py-0.5 text-xs transition ${
                    selectedGenres.includes(g)
                      ? 'border-bms-crimson bg-bms-crimson text-white'
                      : 'border-gray-300 text-bms-muted hover:border-gray-400'
                  }`}
                >
                  {g}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-bms-muted">Languages</label>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {LANGUAGES.map((lang) => (
                <button
                  key={lang}
                  type="button"
                  onClick={() => toggleArrayValue(selectedLanguages, setSelectedLanguages, lang)}
                  className={`rounded-full border px-2.5 py-0.5 text-xs transition ${
                    selectedLanguages.includes(lang)
                      ? 'border-bms-slate bg-bms-slate text-white'
                      : 'border-gray-300 text-bms-muted hover:border-gray-400'
                  }`}
                >
                  {lang}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-bms-muted">Formats</label>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {FORMATS.map((fmt) => (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() => toggleArrayValue(selectedFormats, setSelectedFormats, fmt)}
                    className={`rounded-full border px-2.5 py-0.5 text-xs transition ${
                      selectedFormats.includes(fmt)
                        ? 'border-bms-green bg-bms-green text-white'
                        : 'border-gray-300 text-bms-muted hover:border-gray-400'
                    }`}
                  >
                    {fmt}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-bms-muted">Active Cities</label>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {CITIES.map((city) => (
                  <button
                    key={city}
                    type="button"
                    onClick={() => toggleArrayValue(selectedCities, setSelectedCities, city)}
                    className={`rounded-full border px-2.5 py-0.5 text-xs transition ${
                      selectedCities.includes(city)
                        ? 'border-bms-crimson bg-bms-crimson/10 font-medium text-bms-crimson'
                        : 'border-gray-300 text-bms-muted hover:border-gray-400'
                    }`}
                  >
                    {city}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs font-medium text-bms-text">
            <input
              type="checkbox"
              checked={isFeatured}
              onChange={(e) => setIsFeatured(e.target.checked)}
              className="rounded border-gray-300 text-bms-crimson focus:ring-bms-crimson"
            />
            Feature in Home Hero Carousel
          </label>

          <div className="flex justify-end gap-2 border-t border-gray-100 pt-3">
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-gray-300 px-4 py-2 text-sm font-medium text-bms-text hover:bg-gray-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="rounded-md bg-bms-crimson px-5 py-2 text-sm font-semibold text-white hover:bg-bms-crimson-hover disabled:opacity-60"
            >
              {isSubmitting ? 'Saving...' : initialEvent ? 'Update Event' : 'Publish Event'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
