import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { RefreshCw, ShieldCheck } from 'lucide-react';
import { formatShortDate, formatShowTime } from '../../../shared/utils/formatters.js';
import { adminApi } from '../api/adminApi.js';

const ACTION_FILTERS = [
  'all',
  'EVENT_CREATE',
  'EVENT_UPDATE',
  'EVENT_DELETE',
  'VENUE_CREATE',
  'SHOW_SCHEDULE',
  'SHOW_BULK_SCHEDULE',
  'SHOW_CANCEL',
  'SEAT_BLOCK',
  'SEAT_UNBLOCK',
  'STAFF_CREATE',
  'STAFF_UPDATE',
  'PROMO_CREATE',
  'SNACK_CREATE',
  'CACHE_PURGE',
];

export function AuditLogPanel() {
  const [actionFilter, setActionFilter] = useState('all');

  const logsQuery = useQuery({
    queryKey: ['admin', 'audit-logs', actionFilter],
    queryFn: () => adminApi.getAuditLogs({ action: actionFilter, limit: 60 }),
  });

  const logs = logsQuery.data || [];

  return (
    <div className="space-y-4 rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 pb-3">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-bms-crimson" />
          <div>
            <h2 className="text-base font-bold text-bms-text">Security Audit Trail Log</h2>
            <p className="text-xs text-bms-muted">
              Immutable ledger of sensitive admin actions (cancellations, seat blocks, staff transfers &amp; catalog edits).
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
            className="rounded-md border border-gray-300 px-3 py-1.5 text-xs font-semibold text-bms-text"
          >
            {ACTION_FILTERS.map((act) => (
              <option key={act} value={act}>
                {act === 'all' ? 'All Actions' : act}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => logsQuery.refetch()}
            className="inline-flex items-center gap-1 rounded-md border border-gray-300 px-3 py-1.5 text-xs font-semibold text-bms-text hover:bg-gray-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${logsQuery.isFetching ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {logsQuery.isLoading ? (
        <p className="py-10 text-center text-xs text-bms-muted">Loading audit logs...</p>
      ) : logs.length === 0 ? (
        <p className="py-10 text-center text-xs text-bms-muted">
          No audit entries recorded yet for this filter.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200 text-left text-xs">
            <thead className="bg-gray-50 font-semibold uppercase text-bms-muted">
              <tr>
                <th className="px-3 py-2.5">Timestamp</th>
                <th className="px-3 py-2.5">Actor</th>
                <th className="px-3 py-2.5">Action</th>
                <th className="px-3 py-2.5">Target</th>
                <th className="px-3 py-2.5">Summary</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {logs.map((entry) => (
                <tr key={entry._id} className="hover:bg-gray-50/70">
                  <td className="whitespace-nowrap px-3 py-2.5 text-bms-muted">
                    {formatShortDate(entry.createdAt)} · {formatShowTime(entry.createdAt)}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 font-semibold text-bms-text">
                    {entry.actorName}{' '}
                    <span className="rounded bg-bms-slate/10 px-1.5 py-0.5 text-[10px] uppercase text-bms-slate">
                      {entry.actorRole}
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5">
                    <span
                      className={`rounded px-2 py-0.5 font-mono text-[10px] font-bold ${
                        entry.action.includes('CANCEL') || entry.action.includes('DELETE')
                          ? 'bg-red-100 text-bms-crimson'
                          : entry.action.includes('BLOCK')
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-gray-100 text-bms-slate'
                      }`}
                    >
                      {entry.action}
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-bms-muted">
                    {entry.targetType}
                  </td>
                  <td className="px-3 py-2.5 text-bms-text">{entry.summary}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
