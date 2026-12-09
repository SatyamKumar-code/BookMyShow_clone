import { X } from 'lucide-react';

/**
 * Safely parse a YouTube watch/short/embed URL into a privacy-enhanced embed URL.
 */
export function extractYouTubeEmbedUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  try {
    const parsed = new URL(rawUrl.trim());
    const allowedHosts = new Set([
      'youtube.com',
      'www.youtube.com',
      'm.youtube.com',
      'youtu.be',
      'www.youtube-nocookie.com',
    ]);
    if (!allowedHosts.has(parsed.hostname.toLowerCase())) return null;

    let videoId = '';
    if (parsed.hostname.toLowerCase() === 'youtu.be') {
      videoId = parsed.pathname.slice(1).split('/')[0];
    } else if (parsed.pathname.startsWith('/embed/')) {
      videoId = parsed.pathname.split('/embed/')[1]?.split('/')[0] || '';
    } else if (parsed.pathname.startsWith('/shorts/')) {
      videoId = parsed.pathname.split('/shorts/')[1]?.split('/')[0] || '';
    } else {
      videoId = parsed.searchParams.get('v') || '';
    }

    if (!/^[a-zA-Z0-9_-]{6,20}$/.test(videoId)) return null;
    return `https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1&rel=0`;
  } catch {
    return null;
  }
}

export function TrailerModal({ isOpen, onClose, title, trailerUrl }) {
  if (!isOpen) return null;

  const embedUrl = extractYouTubeEmbedUrl(trailerUrl);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl overflow-hidden rounded-2xl bg-bms-slate shadow-2xl ring-1 ring-white/15"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-3 text-white">
          <h3 className="text-sm font-bold">{title || 'Official Trailer'}</h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1 text-gray-300 hover:bg-white/10 hover:text-white"
            aria-label="Close trailer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {embedUrl ? (
          <div className="aspect-video w-full bg-black">
            <iframe
              src={embedUrl}
              title={`${title || 'Event'} Trailer`}
              className="h-full w-full"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
            />
          </div>
        ) : (
          <div className="p-10 text-center text-sm text-gray-300">
            Valid YouTube trailer URL unavailable for this event.
          </div>
        )}
      </div>
    </div>
  );
}
