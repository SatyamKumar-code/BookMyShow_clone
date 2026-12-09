import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, MessageSquarePlus, Star } from 'lucide-react';
import { queryKeys } from '../../../app/queryKeys.js';
import { useToast } from '../../../shared/components/Toast.jsx';
import { formatShortDate } from '../../../shared/utils/formatters.js';
import { useAuth } from '../../auth/context/AuthContext.jsx';
import { eventsApi } from '../api/eventsApi.js';

export function EventReviewsSection({ eventId }) {
  const queryClient = useQueryClient();
  const { isAuthenticated, openAuthModal } = useAuth();
  const { showToast } = useToast();

  const [rating, setRating] = useState(9);
  const [comment, setComment] = useState('');

  const reviewsQuery = useQuery({
    queryKey: ['events', 'reviews', eventId],
    queryFn: () => eventsApi.getEventReviews(eventId),
    enabled: Boolean(eventId),
  });

  const submitMutation = useMutation({
    mutationFn: () => eventsApi.submitEventReview({ eventId, rating, comment }),
    onSuccess: () => {
      setComment('');
      queryClient.invalidateQueries({ queryKey: ['events', 'reviews', eventId] });
      queryClient.invalidateQueries({ queryKey: queryKeys.eventDetail(eventId) });
      showToast('Thank you! Your verified attendee review has been published.', 'success');
    },
    onError: (err) => showToast(err.message, 'error'),
  });

  const reviews = reviewsQuery.data?.reviews || [];

  function handleSubmit(e) {
    e.preventDefault();
    if (!isAuthenticated) {
      openAuthModal('login');
      return;
    }
    submitMutation.mutate();
  }

  return (
    <section className="mx-auto mt-8 max-w-7xl px-4">
      <div className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 pb-4">
          <div>
            <h2 className="text-lg font-bold text-bms-text">
              Verified Attendee Reviews ({reviews.length})
            </h2>
            <p className="text-xs text-bms-muted">
              Only ticket holders whose QR pass was scanned at the venue can submit a review.
            </p>
          </div>

          {reviewsQuery.data?.averageRating && (
            <div className="inline-flex items-center gap-1.5 rounded-lg bg-bms-slate px-3 py-1.5 text-xs font-bold text-white">
              <Star className="h-4 w-4 fill-bms-crimson text-bms-crimson" />
              {reviewsQuery.data.averageRating} / 10 Avg
            </div>
          )}
        </div>

        {/* Review Submission Form */}
        <form
          onSubmit={handleSubmit}
          className="mt-4 rounded-lg border border-gray-200 bg-gray-50 p-4 text-xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="flex items-center gap-1.5 font-bold text-bms-text">
              <MessageSquarePlus className="h-4 w-4 text-bms-crimson" />
              Rate your experience (1–10)
            </span>

            <div className="flex flex-wrap gap-1">
              {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setRating(val)}
                  className={`h-7 w-7 rounded font-bold transition ${
                    rating === val
                      ? 'bg-bms-crimson text-white'
                      : 'bg-white text-bms-text ring-1 ring-gray-300 hover:bg-gray-100'
                  }`}
                >
                  {val}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              maxLength={400}
              placeholder="Share what you liked about the movie, audio, or venue..."
              className="flex-1 rounded-md border border-gray-300 bg-white px-3 py-2 text-xs focus:border-bms-crimson focus:outline-none"
            />
            <button
              type="submit"
              disabled={submitMutation.isPending}
              className="rounded-md bg-bms-crimson px-4 py-2 text-xs font-semibold text-white hover:bg-bms-crimson-hover disabled:opacity-60"
            >
              {submitMutation.isPending ? 'Submitting...' : 'Submit Review'}
            </button>
          </div>
        </form>

        {/* Reviews List */}
        {reviews.length === 0 ? (
          <p className="mt-5 text-center text-xs text-bms-muted">
            No verified attendee reviews yet. Be the first after checking in at a show!
          </p>
        ) : (
          <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
            {reviews.map((rev) => (
              <div
                key={rev._id}
                className="rounded-lg border border-gray-200 bg-white p-4 text-xs shadow-sm"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-bms-text">{rev.userName}</span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-bms-green/10 px-2 py-0.5 text-[10px] font-semibold text-bms-green">
                      <CheckCircle2 className="h-3 w-3" /> Verified Attendee
                    </span>
                  </div>
                  <span className="inline-flex items-center gap-1 font-bold text-bms-text">
                    <Star className="h-3.5 w-3.5 fill-bms-crimson text-bms-crimson" />
                    {rev.rating}/10
                  </span>
                </div>
                {rev.comment && (
                  <p className="mt-2 leading-relaxed text-bms-muted">{rev.comment}</p>
                )}
                <p className="mt-2 text-[10px] text-gray-400">
                  {formatShortDate(rev.createdAt)}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
