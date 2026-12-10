import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Building2, Send, X } from 'lucide-react';
import { useToast } from '../../../shared/components/Toast.jsx';
import { bookingsApi } from '../api/bookingsApi.js';

export function CorporateBulkModal({ isOpen, onClose, show, userEmail = '' }) {
  const { showToast } = useToast();
  const [seatsRequested, setSeatsRequested] = useState(12);
  const [companyName, setCompanyName] = useState('');
  const [customerGstin, setCustomerGstin] = useState('');
  const [contactEmail, setContactEmail] = useState(userEmail || '');
  const [notes, setNotes] = useState('');

  const submitMutation = useMutation({
    mutationFn: bookingsApi.createCorporateRequest,
    onSuccess: (reqDoc) => {
      showToast(
        `Corporate request ${reqDoc.requestCode} submitted for ${reqDoc.seatsRequested} seats!`,
        'success'
      );
      setCompanyName('');
      setCustomerGstin('');
      setNotes('');
      onClose();
    },
    onError: (err) => showToast(err.message, 'error'),
  });

  if (!isOpen || !show) return null;

  function handleSubmit(e) {
    e.preventDefault();
    submitMutation.mutate({
      showId: show._id,
      seatsRequested: Number(seatsRequested),
      companyName,
      customerGstin,
      contactEmail,
      notes,
    });
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-xl bg-white p-6 text-xs text-bms-text shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between border-b border-gray-100 pb-3">
          <div>
            <span className="inline-flex items-center gap-1 rounded bg-bms-slate/10 px-2 py-0.5 text-[10px] font-bold uppercase text-bms-slate">
              <Building2 className="h-3 w-3 text-bms-crimson" /> Corporate Bulk Booking
            </span>
            <h2 className="mt-1 text-base font-bold">{show.event?.title}</h2>
            <p className="text-[11px] text-bms-muted">
              Request 7–40 contiguous seats with B2B GSTIN Tax Invoice support.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1 text-bms-muted hover:bg-gray-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-bms-muted">Seats Needed (7–40)</label>
              <input
                type="number"
                min={7}
                max={40}
                required
                value={seatsRequested}
                onChange={(e) => setSeatsRequested(e.target.value)}
                className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 font-bold focus:border-bms-crimson focus:outline-none"
              />
            </div>
            <div>
              <label className="block font-semibold text-bms-muted">Contact Email</label>
              <input
                type="email"
                required
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
                className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 focus:border-bms-crimson focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block font-semibold text-bms-muted">Company / Organization Name</label>
            <input
              type="text"
              required
              minLength={2}
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              placeholder="Acme Tech Pvt Ltd"
              className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 focus:border-bms-crimson focus:outline-none"
            />
          </div>

          <div>
            <label className="block font-semibold text-bms-muted">
              15-Digit Company GSTIN (Optional)
            </label>
            <input
              type="text"
              maxLength={15}
              value={customerGstin}
              onChange={(e) => setCustomerGstin(e.target.value.toUpperCase())}
              placeholder="27AABCU9603R1ZM"
              className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 font-mono uppercase focus:border-bms-crimson focus:outline-none"
            />
          </div>

          <div>
            <label className="block font-semibold text-bms-muted">Notes / Seating Preference</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Prefer Executive middle rows + F&B combo invoice..."
              className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 focus:border-bms-crimson focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={submitMutation.isPending}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-md bg-bms-crimson py-2.5 font-bold text-white hover:bg-bms-crimson-hover disabled:opacity-60"
          >
            <Send className="h-3.5 w-3.5" />
            {submitMutation.isPending ? 'Submitting Request...' : 'Request Bulk Group Quote'}
          </button>
        </form>
      </div>
    </div>
  );
}
