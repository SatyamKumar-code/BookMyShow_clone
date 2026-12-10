import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, LifeBuoy, Wallet } from 'lucide-react';
import { useToast } from '../../../shared/components/Toast.jsx';
import { formatCurrency, formatShortDate } from '../../../shared/utils/formatters.js';
import { adminApi } from '../api/adminApi.js';

export function SupportDeskPanel() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const [statusFilter, setStatusFilter] = useState('all');
  const [drafts, setDrafts] = useState({});

  const ticketsQuery = useQuery({
    queryKey: ['admin', 'support', statusFilter],
    queryFn: () => adminApi.getSupportTickets(statusFilter),
  });

  const resolveMutation = useMutation({
    mutationFn: ({ ticketId, payload }) => adminApi.resolveSupportTicket(ticketId, payload),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'support'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'audit-logs'] });
      showToast(
        res.ticket.goodwillCreditAmount > 0
          ? `Resolved ${res.ticket.ticketCode} + Credited ${formatCurrency(res.ticket.goodwillCreditAmount)} to wallet.`
          : `Updated ${res.ticket.ticketCode} (${res.ticket.status}).`,
        'success'
      );
    },
    onError: (err) => showToast(err.message, 'error'),
  });

  function getDraft(ticket) {
    return (
      drafts[ticket._id] || {
        status: ticket.status === 'open' ? 'resolved' : ticket.status,
        adminNote: ticket.adminNote || '',
        goodwillCreditAmount: String(ticket.goodwillCreditAmount || 0),
      }
    );
  }

  function updateDraft(ticketId, ticket, key, value) {
    setDrafts((prev) => ({
      ...prev,
      [ticketId]: {
        ...getDraft(ticket),
        ...prev[ticketId],
        [key]: value,
      },
    }));
  }

  const tickets = ticketsQuery.data || [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
        <div className="flex items-center gap-2">
          <LifeBuoy className="h-5 w-5 text-bms-crimson" />
          <div>
            <h2 className="text-base font-bold text-bms-text">
              Customer Support Desk ({tickets.length})
            </h2>
            <p className="text-xs text-bms-muted">
              Review customer disputes and issue optional 1-click goodwill BMS Wallet adjustments.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5 text-xs font-semibold">
          {['all', 'open', 'in_review', 'resolved', 'rejected'].map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`rounded-full border px-3 py-1 capitalize ${
                statusFilter === st
                  ? 'border-bms-crimson bg-bms-crimson text-white'
                  : 'border-gray-300 text-bms-muted hover:bg-gray-50'
              }`}
            >
              {st.replace('_', ' ')}
            </button>
          ))}
        </div>
      </div>

      {ticketsQuery.isLoading ? (
        <p className="py-8 text-center text-xs text-bms-muted">Loading support queue...</p>
      ) : tickets.length === 0 ? (
        <div className="rounded-xl border border-gray-200 bg-white p-10 text-center text-xs text-bms-muted shadow-sm">
          No support tickets in this queue.
        </div>
      ) : (
        <div className="space-y-4">
          {tickets.map((ticket) => {
            const draft = getDraft(ticket);
            const creditAlreadyIssued = Number(ticket.goodwillCreditAmount) > 0;

            return (
              <div
                key={ticket._id}
                className="rounded-xl border border-gray-200 bg-white p-5 text-xs shadow-sm"
              >
                <div className="flex flex-wrap items-start justify-between gap-2 border-b border-gray-100 pb-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-bold text-bms-slate">
                        {ticket.ticketCode}
                      </span>
                      <span className="rounded bg-gray-100 px-2 py-0.5 text-[10px] font-bold uppercase text-bms-muted">
                        {ticket.category.replace('_', ' ')}
                      </span>
                      {ticket.bookingCode && (
                        <span className="rounded bg-bms-crimson/10 px-2 py-0.5 font-mono text-[11px] font-bold text-bms-crimson">
                          {ticket.bookingCode}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-sm font-bold text-bms-text">{ticket.subject}</p>
                    <p className="mt-0.5 text-bms-muted">{ticket.description}</p>
                  </div>

                  <div className="text-right text-[11px] text-bms-muted">
                    <p className="font-semibold text-bms-text">{ticket.userId?.name}</p>
                    <p>{ticket.userId?.email}</p>
                    <p>Raised {formatShortDate(ticket.createdAt)}</p>
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-12">
                  <div className="sm:col-span-3">
                    <label className="block text-[11px] font-semibold text-bms-muted">
                      Resolution Status
                    </label>
                    <select
                      value={draft.status}
                      onChange={(e) => updateDraft(ticket._id, ticket, 'status', e.target.value)}
                      className="mt-1 w-full rounded-md border border-gray-300 px-2.5 py-1.5 text-xs"
                    >
                      <option value="in_review">In Review</option>
                      <option value="resolved">Resolved</option>
                      <option value="rejected">Rejected</option>
                    </select>
                  </div>

                  <div className="sm:col-span-3">
                    <label className="flex items-center gap-1 text-[11px] font-semibold text-bms-muted">
                      <Wallet className="h-3 w-3 text-bms-green" /> Goodwill Credit (₹)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={5000}
                      disabled={creditAlreadyIssued}
                      value={draft.goodwillCreditAmount}
                      onChange={(e) =>
                        updateDraft(ticket._id, ticket, 'goodwillCreditAmount', e.target.value)
                      }
                      className="mt-1 w-full rounded-md border border-gray-300 px-2.5 py-1.5 text-xs font-bold disabled:bg-gray-100"
                    />
                  </div>

                  <div className="sm:col-span-6">
                    <label className="block text-[11px] font-semibold text-bms-muted">
                      Admin Response Note
                    </label>
                    <input
                      type="text"
                      value={draft.adminNote}
                      onChange={(e) => updateDraft(ticket._id, ticket, 'adminNote', e.target.value)}
                      placeholder="Explain resolution or credit details to customer..."
                      className="mt-1 w-full rounded-md border border-gray-300 px-2.5 py-1.5 text-xs"
                    />
                  </div>
                </div>

                <div className="mt-3 flex items-center justify-between">
                  <span className="text-[11px] text-bms-muted">
                    Current Status: <strong className="uppercase">{ticket.status}</strong>
                    {creditAlreadyIssued &&
                      ` · Already credited ${formatCurrency(ticket.goodwillCreditAmount)}`}
                  </span>

                  <button
                    type="button"
                    disabled={resolveMutation.isPending}
                    onClick={() =>
                      resolveMutation.mutate({
                        ticketId: ticket._id,
                        payload: {
                          status: draft.status,
                          adminNote: draft.adminNote,
                          goodwillCreditAmount: creditAlreadyIssued
                            ? 0
                            : Number(draft.goodwillCreditAmount) || 0,
                        },
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded-md bg-bms-slate px-4 py-1.5 font-bold text-white hover:bg-bms-slate-dark disabled:opacity-60"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" /> Update &amp; Notify
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
