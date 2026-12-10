import { useState } from 'react';
import { Send, ShieldAlert, X } from 'lucide-react';

export function TransferTicketModal({ booking, onClose, onConfirm, isSubmitting }) {
  const [recipientEmail, setRecipientEmail] = useState('');

  if (!booking) return null;

  function handleSubmit(e) {
    e.preventDefault();
    if (!recipientEmail.trim()) return;
    onConfirm({
      bookingCode: booking.bookingCode,
      recipientEmail: recipientEmail.trim(),
    });
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div className="w-full max-w-md overflow-hidden rounded-xl bg-white shadow-2xl">
        <div className="flex items-center justify-between bg-bms-slate px-5 py-4 text-white">
          <div className="flex items-center gap-2">
            <Send className="h-4 w-4 text-bms-crimson" />
            <h3 className="text-base font-bold">Transfer Ticket Ownership</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-gray-300 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          <div className="rounded-lg border border-gray-200 bg-gray-50 p-3 text-xs">
            <p className="font-bold text-bms-text">{booking.eventId?.title}</p>
            <p className="mt-0.5 text-bms-muted">
              Code: <span className="font-mono font-semibold">{booking.bookingCode}</span> · Seats:{' '}
              <strong>{(booking.seats || []).map((s) => s.seatId).join(', ')}</strong>
            </p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-bms-text">
              Recipient&apos;s Registered BookMyShow Email
            </label>
            <input
              type="email"
              required
              value={recipientEmail}
              onChange={(e) => setRecipientEmail(e.target.value)}
              placeholder="friend@example.com"
              className="mt-1.5 w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-bms-crimson focus:outline-none"
            />
          </div>

          <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <p>
              Transferring rotates your cryptographic QR signature immediately. Once confirmed,
              the ticket leaves your account and any old QR screenshots become invalid at the gate.
            </p>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-gray-300 px-4 py-2 text-xs font-semibold text-bms-text hover:bg-gray-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || !recipientEmail.trim()}
              className="inline-flex items-center gap-1.5 rounded-md bg-bms-crimson px-4 py-2 text-xs font-bold text-white hover:bg-bms-crimson-hover disabled:opacity-60"
            >
              <Send className="h-3.5 w-3.5" />
              {isSubmitting ? 'Transferring...' : 'Transfer Ticket'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
