import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, CalendarDays, CheckSquare, MapPin, QrCode, Ticket } from 'lucide-react';
import { formatShortDate, formatShowTime } from '../../../shared/utils/formatters.js';
import { useAuth } from '../../auth/context/AuthContext.jsx';
import { staffApi } from '../api/staffApi.js';
import { QrTicketScanner } from '../components/QrTicketScanner.jsx';

export function StaffDashboardPage() {
  const queryClient = useQueryClient();
  const { user, isAdmin } = useAuth();
  const [activeTab, setActiveTab] = useState('scanner');
  const [scanDate, setScanDate] = useState(() => new Date().toISOString().slice(0, 10));

  const myScansQuery = useQuery({
    queryKey: ['staff', 'my-scans', scanDate],
    queryFn: () => staffApi.getMyScans(scanDate),
  });

  const scheduleQuery = useQuery({
    queryKey: ['staff', 'upcoming-7days'],
    queryFn: staffApi.getUpcomingSevenDays,
  });

  const assignedVenue =
    scheduleQuery.data?.assignedVenue || myScansQuery.data?.assignedVenue || user?.assignedVenue;
  const gateLabel =
    scheduleQuery.data?.gateLabel || myScansQuery.data?.gateLabel || user?.gateLabel;

  const sevenDayTotalBooked = useMemo(() => {
    const days = scheduleQuery.data?.days || [];
    return days.reduce((sum, d) => sum + (d.totalBookedTickets || 0), 0);
  }, [scheduleQuery.data]);

  function handleScanComplete() {
    queryClient.invalidateQueries({ queryKey: ['staff', 'my-scans'] });
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-bms-text">Gate Staff Scanner Portal</h1>
          <p className="text-sm text-bms-muted">
            {isAdmin
              ? 'Admin mode: unrestricted scanning across all venues.'
              : 'Validate QR entry tickets and track booked seats for your assigned venue.'}
          </p>

          {!isAdmin && assignedVenue && (
            <div className="mt-2 inline-flex flex-wrap items-center gap-2 rounded-lg border border-bms-crimson/25 bg-bms-crimson/5 px-3 py-1.5 text-xs">
              <MapPin className="h-4 w-4 text-bms-crimson" />
              <span className="font-bold text-bms-text">{assignedVenue.name}</span>
              <span className="text-bms-muted">
                ({assignedVenue.city} · {assignedVenue.screenName})
              </span>
              {gateLabel && (
                <span className="rounded bg-bms-slate px-2 py-0.5 text-[10px] font-bold uppercase text-white">
                  {gateLabel}
                </span>
              )}
            </div>
          )}

          {!isAdmin && !assignedVenue && !scheduleQuery.isLoading && (
            <div className="mt-2 inline-flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-900">
              <AlertTriangle className="h-4 w-4 text-amber-600" />
              No venue assigned to your account yet. Ask an Admin to assign a Venue.
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 rounded-md border border-gray-300 bg-white px-3 py-1.5 shadow-sm">
          <span className="text-xs font-medium text-bms-muted">Scan Date:</span>
          <input
            type="date"
            value={scanDate}
            onChange={(e) => setScanDate(e.target.value)}
            className="text-xs font-semibold text-bms-text focus:outline-none"
          />
        </div>
      </div>

      {/* Staff KPI Cards */}
      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-medium uppercase text-bms-muted">
                My Scans ({myScansQuery.data?.date || scanDate})
              </p>
              <p className="mt-2 text-2xl font-bold text-bms-text">
                {myScansQuery.data?.todayTicketsCheckedIn || 0} Seat(s)
              </p>
              <p className="mt-1 text-xs text-bms-muted">
                Across {myScansQuery.data?.todayBookingsScanned || 0} ticket scan(s)
              </p>
            </div>
            <div className="rounded-lg bg-bms-green/10 p-2.5 text-bms-green">
              <CheckSquare className="h-5 w-5" />
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-medium uppercase text-bms-muted">Total My Scans</p>
              <p className="mt-2 text-2xl font-bold text-bms-text">
                {myScansQuery.data?.totalAllTimeBookingsScanned || 0}
              </p>
              <p className="mt-1 text-xs text-bms-muted">Verified ticket check-ins</p>
            </div>
            <div className="rounded-lg bg-bms-crimson/10 p-2.5 text-bms-crimson">
              <QrCode className="h-5 w-5" />
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-medium uppercase text-bms-muted">
                Next 7 Days Booked Seats
              </p>
              <p className="mt-2 text-2xl font-bold text-bms-text">{sevenDayTotalBooked}</p>
              <p className="mt-1 text-xs text-bms-muted">
                Across {scheduleQuery.data?.days?.length || 0} scheduled day(s)
              </p>
            </div>
            <div className="rounded-lg bg-bms-slate/10 p-2.5 text-bms-slate">
              <CalendarDays className="h-5 w-5" />
            </div>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="mt-8 border-b border-gray-200">
        <div className="flex gap-6 overflow-x-auto text-sm font-semibold">
          <button
            type="button"
            onClick={() => setActiveTab('scanner')}
            className={`whitespace-nowrap border-b-2 pb-3 transition ${
              activeTab === 'scanner'
                ? 'border-bms-crimson text-bms-crimson'
                : 'border-transparent text-bms-muted hover:text-bms-text'
            }`}
          >
            QR Ticket Scanner &amp; My Scans
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('schedule')}
            className={`whitespace-nowrap border-b-2 pb-3 transition ${
              activeTab === 'schedule'
                ? 'border-bms-crimson text-bms-crimson'
                : 'border-transparent text-bms-muted hover:text-bms-text'
            }`}
          >
            Next 7 Days Booked Tickets ({sevenDayTotalBooked})
          </button>
        </div>
      </div>

      <div className="mt-6">
        {activeTab === 'scanner' && (
          <div className="space-y-6">
            <QrTicketScanner onScanComplete={handleScanComplete} />

            {/* Personal Scan Log */}
            <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
              <h3 className="text-sm font-bold text-bms-text">
                Tickets Scanned by Me ({myScansQuery.data?.date || scanDate})
              </h3>
              {!myScansQuery.data?.scans?.length ? (
                <p className="mt-3 text-xs text-bms-muted">
                  No tickets scanned on this date yet.
                </p>
              ) : (
                <div className="mt-3 overflow-x-auto">
                  <table className="min-w-full divide-y divide-gray-200 text-left text-xs">
                    <thead className="bg-gray-50 font-semibold uppercase text-bms-muted">
                      <tr>
                        <th className="px-3 py-2.5">Booking Code</th>
                        <th className="px-3 py-2.5">Customer</th>
                        <th className="px-3 py-2.5">Event &amp; Venue</th>
                        <th className="px-3 py-2.5">Seats</th>
                        <th className="px-3 py-2.5">Scanned Time</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {myScansQuery.data.scans.map((s) => (
                        <tr key={s.bookingCode}>
                          <td className="px-3 py-2.5 font-mono font-semibold text-bms-text">
                            {s.bookingCode}
                          </td>
                          <td className="px-3 py-2.5 text-bms-text">{s.customerName}</td>
                          <td className="px-3 py-2.5 text-bms-muted">
                            {s.eventTitle} · {s.venueName}
                          </td>
                          <td className="px-3 py-2.5 font-semibold text-bms-slate">
                            {s.seats.join(', ')}
                          </td>
                          <td className="px-3 py-2.5 text-bms-muted">
                            {formatShowTime(s.scannedAt)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'schedule' && (
          <div className="space-y-4">
            {scheduleQuery.isLoading && (
              <p className="text-sm text-bms-muted">Loading 7-day show schedule...</p>
            )}

            {!scheduleQuery.isLoading && !scheduleQuery.data?.days?.length && (
              <div className="rounded-xl border border-gray-200 bg-white p-10 text-center text-sm text-bms-muted">
                No shows scheduled in the next 7 days.
              </div>
            )}

            {(scheduleQuery.data?.days || []).map((day) => (
              <div
                key={day.date}
                className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 pb-3">
                  <div className="flex items-center gap-2">
                    <Ticket className="h-4 w-4 text-bms-crimson" />
                    <h3 className="text-sm font-bold text-bms-text">
                      {formatShortDate(`${day.date}T00:00:00`)} ({day.date})
                    </h3>
                  </div>
                  <span className="rounded-full bg-bms-green/10 px-3 py-0.5 text-xs font-bold text-bms-green">
                    {day.totalBookedTickets} / {day.totalCapacity} Booked Seats
                  </span>
                </div>

                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {day.shows.map((show) => (
                    <div
                      key={show._id}
                      className="rounded-lg border border-gray-200 bg-gray-50 p-3 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-bms-text">{show.eventTitle}</span>
                        <span className="rounded bg-white px-2 py-0.5 font-semibold text-bms-crimson ring-1 ring-gray-200">
                          {formatShowTime(show.startTime)}
                        </span>
                      </div>
                      <p className="mt-1 text-bms-muted">
                        {show.venueName} ({show.screenName}) · {show.city}
                      </p>
                      <div className="mt-2 flex items-center justify-between text-[11px]">
                        <span className="text-bms-muted">
                          {show.format} · {show.language}
                        </span>
                        <span className="font-bold text-bms-green">
                          {show.bookedTickets} / {show.totalSeats} Booked
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
