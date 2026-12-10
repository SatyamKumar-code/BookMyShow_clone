import { useQuery } from '@tanstack/react-query';
import { Activity, Clock, Cpu, Database, Radio, RefreshCw, Server, Zap } from 'lucide-react';
import { formatShortDate, formatShowTime } from '../../../shared/utils/formatters.js';
import { adminApi } from '../api/adminApi.js';

function formatUptime(seconds = 0) {
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;
  if (hrs > 0) return `${hrs}h ${mins}m ${secs}s`;
  if (mins > 0) return `${mins}m ${secs}s`;
  return `${secs}s`;
}

export function SystemHealthPanel() {
  const healthQuery = useQuery({
    queryKey: ['admin', 'system-health'],
    queryFn: adminApi.getSystemHealth,
    refetchInterval: 15000,
  });

  const data = healthQuery.data;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
        <div className="flex items-center gap-2.5">
          <Activity className="h-5 w-5 text-bms-crimson" />
          <div>
            <h2 className="text-base font-bold text-bms-text">
              System Observability &amp; Runtime Health
            </h2>
            <p className="text-xs text-bms-muted">
              Live database/Redis ping latency, cache hit efficiency, active WebSockets &amp; background job heartbeats.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => healthQuery.refetch()}
          className="inline-flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs font-semibold text-bms-text hover:bg-gray-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${healthQuery.isFetching ? 'animate-spin' : ''}`} />
          Refresh Now
        </button>
      </div>

      {healthQuery.isLoading ? (
        <p className="py-10 text-center text-xs text-bms-muted">Reading live telemetry...</p>
      ) : data ? (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase text-bms-muted">MongoDB Atlas</span>
                <Database className="h-4 w-4 text-bms-green" />
              </div>
              <p className="mt-2 text-xl font-bold text-bms-text">
                {data.databases?.mongo?.latencyMs !== null
                  ? `${data.databases.mongo.latencyMs} ms`
                  : data.databases?.mongo?.status || 'Disconnected'}
              </p>
              <p className="mt-0.5 text-[11px] text-bms-green">
                Status: {data.databases?.mongo?.status || 'unknown'}
              </p>
            </div>

            <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase text-bms-muted">Redis Cache / PubSub</span>
                <Zap className="h-4 w-4 text-amber-500" />
              </div>
              <p className="mt-2 text-xl font-bold text-bms-text">
                {data.databases?.redis?.latencyMs !== null
                  ? `${data.databases.redis.latencyMs} ms`
                  : data.databases?.redis?.status || 'Disconnected'}
              </p>
              <p className="mt-0.5 text-[11px] text-bms-muted">
                Hit Rate: <strong className="text-bms-text">{data.cache?.hitRatePercent || 0}%</strong> ({data.cache?.hits || 0} hits / {data.cache?.misses || 0} misses)
              </p>
            </div>

            <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase text-bms-muted">Socket.io Live</span>
                <Radio className="h-4 w-4 text-bms-crimson" />
              </div>
              <p className="mt-2 text-xl font-bold text-bms-text">
                {data.realtime?.connectedClients || 0} client(s)
              </p>
              <p className="mt-0.5 text-[11px] text-bms-muted">
                Active show rooms: <strong>{data.realtime?.activeShowRooms || 0}</strong>
              </p>
            </div>

            <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase text-bms-muted">Node Instance</span>
                <Cpu className="h-4 w-4 text-bms-slate" />
              </div>
              <p className="mt-2 text-xl font-bold text-bms-text">
                {data.memoryRssMb} MB RSS
              </p>
              <p className="mt-0.5 flex items-center gap-1 text-[11px] text-bms-muted">
                <Server className="h-3 w-3" /> {data.instanceId} · Up {formatUptime(data.uptimeSeconds)}
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
            <h3 className="flex items-center gap-2 text-sm font-bold text-bms-text">
              <Clock className="h-4 w-4 text-bms-crimson" /> Background Worker Heartbeats
            </h3>
            <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
              {[
                { key: 'lockCleanup', title: 'Seat Lock Expiry Sweep (30s)', unit: 'seats released' },
                { key: 'missedShowSync', title: 'Missed-Show Sync (30s)', unit: 'tickets transitioned' },
                { key: 'showReminders', title: '2-Hour Show Reminder Worker (5m)', unit: 'reminders sent' },
              ].map((item) => {
                const job = data.jobs?.[item.key] || {};
                return (
                  <div key={item.key} className="rounded-lg border border-gray-200 bg-gray-50 p-3.5 text-xs">
                    <p className="font-bold text-bms-text">{item.title}</p>
                    <p className="mt-1 text-bms-muted">
                      Total Runs: <strong>{job.runs || 0}</strong> · Last Batch:{' '}
                      <strong>{job.lastProcessedCount || 0}</strong> {item.unit}
                    </p>
                    <p className="mt-0.5 text-[11px] text-bms-muted">
                      Last Run:{' '}
                      {job.lastRunAt
                        ? `${formatShortDate(job.lastRunAt)} ${formatShowTime(job.lastRunAt)}`
                        : 'Awaiting first cycle'}
                    </p>
                    {job.lastError && (
                      <p className="mt-1 text-[11px] font-semibold text-bms-crimson">
                        Last Error: {job.lastError}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}
