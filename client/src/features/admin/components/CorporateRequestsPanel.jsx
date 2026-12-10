import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, CheckCircle2 } from 'lucide-react';
import { useToast } from '../../../shared/components/Toast.jsx';
import { formatCurrency, formatShortDate, formatShowTime } from '../../../shared/utils/formatters.js';
import { adminApi } from '../api/adminApi.js';

export function CorporateRequestsPanel() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const [drafts, setDrafts] = useState({});

  const reqsQuery = useQuery({
    queryKey: ['admin', 'corporate-requests'],
    queryFn: () => adminApi.getCorporateRequests('all'),
  });

  const reviewMutation = useMutation({
    mutationFn: ({ id, payload }) => adminApi.reviewCorporateRequest(id, payload),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'corporate-requests'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'audit-logs'] });
      showToast(
        `Corporate request ${updated.requestCode} marked ${updated.status}.`,
        'success'
      );
    },
    onError: (err) => showToast(err.message, 'error'),
  });

  function getDraft(r) {
    return (
      drafts[r._id] || {
        status: r.status === 'pending' ? 'quoted' : r.status,
        quotedAmount: String(r.quotedAmount || 0),
        adminNote: r.adminNote || '',
      }
    );
  }

  function updateDraft(id, r, key, val) {
    setDrafts((prev) => ({
      ...prev,
      [id]: {
        ...getDraft(r),
        ...prev[id],
        [key]: val,
      },
    }));
  }

  const requests = reqsQuery.data || [];

  return (
    <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between border-b border-gray-100 pb-3">
        <div className="flex items-center gap-2">
          <Building2 className="h-5 w-5 text-bms-crimson" />
          <div>
            <h3 className="text-sm font-bold text-bms-text">
              B2B Corporate Bulk Group Requests ({requests.length})
            </h3>
            <p className="text-xs text-bms-muted">
              Quote or approve bulk 7–40 seat corporate bookings with optional B2B GSTIN invoices.
            </p>
          </div>
        </div>
      </div>

      {reqsQuery.isLoading ? (
        <p className="py-4 text-xs text-bms-muted">Loading corporate requests...</p>
      ) : requests.length === 0 ? (
        <p className="py-6 text-center text-xs text-bms-muted">
          No B2B corporate bulk requests submitted yet.
        </p>
      ) : (
        <div className="mt-4 space-y-3">
          {requests.map((r) => {
            const draft = getDraft(r);
            return (
              <div key={r._id} className="rounded-lg border border-gray-200 p-4 text-xs">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-bold text-bms-text">
                      <span className="mr-2 font-mono text-bms-crimson">{r.requestCode}</span>
                      {r.companyName} · {r.seatsRequested} seats
                    </p>
                    <p className="text-bms-muted">
                      {r.eventId?.title} · {r.venueId?.name} ({formatShortDate(r.showId?.startTime)}{' '}
                      {formatShowTime(r.showId?.startTime)})
                    </p>
                    <p className="mt-0.5 text-[11px] text-bms-muted">
                      Contact: {r.contactEmail}
                      {r.customerGstin ? ` · GSTIN: ${r.customerGstin}` : ''}
                    </p>
                  </div>
                  <span className="rounded-full bg-gray-100 px-2.5 py-0.5 text-[10px] font-bold uppercase text-bms-slate">
                    {r.status}
                  </span>
                </div>

                <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-12">
                  <select
                    value={draft.status}
                    onChange={(e) => updateDraft(r._id, r, 'status', e.target.value)}
                    className="rounded border border-gray-300 px-2 py-1.5 text-xs sm:col-span-3"
                  >
                    <option value="quoted">Quoted</option>
                    <option value="approved">Approved</option>
                    <option value="rejected">Rejected</option>
                  </select>
                  <input
                    type="number"
                    min={0}
                    value={draft.quotedAmount}
                    onChange={(e) => updateDraft(r._id, r, 'quotedAmount', e.target.value)}
                    placeholder="Quote (₹)"
                    className="rounded border border-gray-300 px-2 py-1.5 text-xs font-bold sm:col-span-3"
                  />
                  <input
                    type="text"
                    value={draft.adminNote}
                    onChange={(e) => updateDraft(r._id, r, 'adminNote', e.target.value)}
                    placeholder="Bulk quote note / contact instructions"
                    className="rounded border border-gray-300 px-2 py-1.5 text-xs sm:col-span-4"
                  />
                  <button
                    type="button"
                    disabled={reviewMutation.isPending}
                    onClick={() =>
                      reviewMutation.mutate({
                        id: r._id,
                        payload: {
                          status: draft.status,
                          quotedAmount: Number(draft.quotedAmount) || 0,
                          adminNote: draft.adminNote,
                        },
                      })
                    }
                    className="inline-flex items-center justify-center gap-1 rounded bg-bms-slate px-3 py-1.5 font-bold text-white hover:bg-bms-slate-dark sm:col-span-2"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" /> Save
                  </button>
                </div>
                {r.quotedAmount > 0 && (
                  <p className="mt-1.5 text-[11px] font-semibold text-bms-green">
                    Latest Quote: {formatCurrency(r.quotedAmount)}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
