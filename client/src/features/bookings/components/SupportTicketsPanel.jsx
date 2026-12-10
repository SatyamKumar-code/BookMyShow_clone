import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { LifeBuoy, Send } from 'lucide-react';
import { useToast } from '../../../shared/components/Toast.jsx';
import { formatCurrency, formatShortDate } from '../../../shared/utils/formatters.js';
import { bookingsApi } from '../api/bookingsApi.js';

const CATEGORY_OPTIONS = [
  { id: 'double_debit', label: 'Double Debit / Payment Issue' },
  { id: 'seat_issue', label: 'Seat Comfort / Auditorium Issue' },
  { id: 'qr_problem', label: 'Gate QR / Entry Assistance' },
  { id: 'cancellation_refund', label: 'Cancellation / Refund Query' },
  { id: 'general', label: 'General Inquiry' },
];

export function SupportTicketsPanel({ bookings = [], defaultBookingCode = '' }) {
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const [bookingCode, setBookingCode] = useState(defaultBookingCode || '');
  const [category, setCategory] = useState('general');
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');

  useEffect(() => {
    if (defaultBookingCode) {
      setBookingCode(defaultBookingCode);
    }
  }, [defaultBookingCode]);

  const ticketsQuery = useQuery({
    queryKey: ['support', 'my'],
    queryFn: bookingsApi.getMySupportTickets,
  });

  const createMutation = useMutation({
    mutationFn: bookingsApi.createSupportTicket,
    onSuccess: (ticket) => {
      queryClient.invalidateQueries({ queryKey: ['support', 'my'] });
      setSubject('');
      setDescription('');
      setBookingCode('');
      showToast(`Support ticket ${ticket.ticketCode} submitted!`, 'success');
    },
    onError: (err) => showToast(err.message, 'error'),
  });

  function handleSubmit(e) {
    e.preventDefault();
    createMutation.mutate({
      bookingCode,
      category,
      subject,
      description,
    });
  }

  const tickets = ticketsQuery.data || [];

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleSubmit}
        className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm"
      >
        <div className="flex items-center gap-2 border-b border-gray-100 pb-3">
          <LifeBuoy className="h-5 w-5 text-bms-crimson" />
          <div>
            <h2 className="text-base font-bold text-bms-text">Help &amp; Booking Dispute Desk</h2>
            <p className="text-xs text-bms-muted">
              Raise a payment, refund, or venue issue directly with our support admins.
            </p>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-semibold text-bms-text">
              Related Booking (Optional)
            </label>
            <select
              value={bookingCode}
              onChange={(e) => setBookingCode(e.target.value)}
              className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-xs focus:border-bms-crimson focus:outline-none"
            >
              <option value="">General Account Query (No Booking)</option>
              {bookings.map((b) => (
                <option key={b._id} value={b.bookingCode}>
                  {b.bookingCode} · {b.eventId?.title} ({formatShortDate(b.showId?.startTime)})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-bms-text">Issue Category</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-xs focus:border-bms-crimson focus:outline-none"
            >
              {CATEGORY_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-bms-text">Subject</label>
            <input
              type="text"
              required
              minLength={3}
              maxLength={120}
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="e.g. Sound issue in Audi 2 or duplicate UPI charge"
              className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-xs focus:border-bms-crimson focus:outline-none"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-bms-text">Description</label>
            <textarea
              required
              rows={3}
              minLength={10}
              maxLength={1000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Share details so our Admin team can investigate and issue goodwill credits if applicable..."
              className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-xs focus:border-bms-crimson focus:outline-none"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={createMutation.isPending}
          className="mt-4 inline-flex items-center gap-1.5 rounded-md bg-bms-crimson px-5 py-2 text-xs font-bold text-white hover:bg-bms-crimson-hover disabled:opacity-60"
        >
          <Send className="h-3.5 w-3.5" />
          {createMutation.isPending ? 'Submitting Ticket...' : 'Submit Support Ticket'}
        </button>
      </form>

      <div className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
        <h3 className="border-b border-gray-100 pb-3 text-sm font-bold text-bms-text">
          My Support Tickets ({tickets.length})
        </h3>
        {ticketsQuery.isLoading ? (
          <p className="py-6 text-xs text-bms-muted">Loading support tickets...</p>
        ) : tickets.length === 0 ? (
          <p className="py-6 text-center text-xs text-bms-muted">No support tickets raised yet.</p>
        ) : (
          <div className="mt-4 space-y-3">
            {tickets.map((t) => (
              <div key={t._id} className="rounded-lg border border-gray-200 p-4 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-bms-slate">{t.ticketCode}</span>
                    {t.bookingCode && (
                      <span className="rounded bg-gray-100 px-2 py-0.5 font-mono text-[11px] font-semibold">
                        {t.bookingCode}
                      </span>
                    )}
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                      t.status === 'resolved'
                        ? 'bg-bms-green/10 text-bms-green'
                        : t.status === 'rejected'
                          ? 'bg-gray-200 text-gray-700'
                          : t.status === 'in_review'
                            ? 'bg-sky-100 text-sky-800'
                            : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {t.status.replace('_', ' ')}
                  </span>
                </div>
                <p className="mt-1.5 font-bold text-bms-text">{t.subject}</p>
                <p className="mt-0.5 text-bms-muted">{t.description}</p>
                <p className="mt-1 text-[11px] text-gray-400">
                  Submitted {formatShortDate(t.createdAt)}
                </p>

                {t.goodwillCreditAmount > 0 && (
                  <p className="mt-2 rounded bg-bms-green/10 px-2.5 py-1.5 font-semibold text-bms-green">
                    Goodwill BMS Wallet Credit Issued: +{formatCurrency(t.goodwillCreditAmount)}
                  </p>
                )}

                {t.adminNote && (
                  <div className="mt-2 rounded border border-gray-200 bg-gray-50 px-3 py-2 text-[11px]">
                    <span className="font-bold text-bms-text">Admin Note: </span>
                    <span className="text-bms-muted">{t.adminNote}</span>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
