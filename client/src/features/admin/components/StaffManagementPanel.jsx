import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  Edit3,
  KeyRound,
  MapPin,
  QrCode,
  ShieldOff,
  UserCheck,
  UserPlus,
  X,
  XCircle,
} from 'lucide-react';
import { queryKeys } from '../../../app/queryKeys.js';
import { useToast } from '../../../shared/components/Toast.jsx';
import { formatShowTime } from '../../../shared/utils/formatters.js';
import { adminApi } from '../api/adminApi.js';

export function StaffManagementPanel() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  // Create Staff state
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [cityFilterForCreate, setCityFilterForCreate] = useState('All');
  const [assignedVenueId, setAssignedVenueId] = useState('');
  const [gateLabel, setGateLabel] = useState('Main Gate');

  // Directory & Report Filters
  const [directoryVenueFilter, setDirectoryVenueFilter] = useState('all');
  const [scanDate, setScanDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [scanVenueFilter, setScanVenueFilter] = useState('all');

  // Edit / Transfer Modal state
  const [editingStaff, setEditingStaff] = useState(null);
  const [editName, setEditName] = useState('');
  const [editVenueId, setEditVenueId] = useState('');
  const [editGateLabel, setEditGateLabel] = useState('');
  const [newStaffPassword, setNewStaffPassword] = useState('');

  const venuesQuery = useQuery({
    queryKey: queryKeys.adminVenues,
    queryFn: adminApi.getVenues,
  });

  const staffQuery = useQuery({
    queryKey: ['admin', 'staff', directoryVenueFilter],
    queryFn: () => adminApi.getStaffList(directoryVenueFilter),
  });

  const reportQuery = useQuery({
    queryKey: ['admin', 'staff-scans', scanDate, scanVenueFilter],
    queryFn: () => adminApi.getStaffDailyScanReport(scanDate, scanVenueFilter),
  });

  const venues = venuesQuery.data || [];

  const venueCities = useMemo(() => {
    return ['All', ...Array.from(new Set(venues.map((v) => v.city).filter(Boolean))).sort()];
  }, [venues]);

  const filteredVenuesForCreate = useMemo(() => {
    if (cityFilterForCreate === 'All') return venues;
    return venues.filter((v) => v.city === cityFilterForCreate);
  }, [venues, cityFilterForCreate]);

  const invalidateStaffQueries = () => {
    queryClient.invalidateQueries({ queryKey: ['admin', 'staff'] });
    queryClient.invalidateQueries({ queryKey: ['admin', 'staff-scans'] });
  };

  const createStaffMutation = useMutation({
    mutationFn: adminApi.createStaff,
    onSuccess: (created) => {
      setName('');
      setEmail('');
      setPassword('');
      setGateLabel('Main Gate');
      invalidateStaffQueries();
      showToast(
        `Staff ${created.name} assigned to ${created.assignedVenue?.name || 'venue'}`,
        'success'
      );
    },
    onError: (err) => showToast(err.message, 'error'),
  });

  const updateStaffMutation = useMutation({
    mutationFn: ({ id, payload }) => adminApi.updateStaff(id, payload),
    onSuccess: (updated) => {
      invalidateStaffQueries();
      setEditingStaff(null);
      showToast(
        `Updated ${updated.name} → ${updated.assignedVenue?.name || 'venue'} (${updated.gateLabel})`,
        'success'
      );
    },
    onError: (err) => showToast(err.message, 'error'),
  });

  const resetPasswordMutation = useMutation({
    mutationFn: ({ id, nextPassword }) => adminApi.resetStaffPassword(id, nextPassword),
    onSuccess: (res) => {
      setNewStaffPassword('');
      showToast(res.message || 'Staff password updated', 'success');
    },
    onError: (err) => showToast(err.message, 'error'),
  });

  const toggleStatusMutation = useMutation({
    mutationFn: ({ id, isActive }) => adminApi.updateStaffStatus(id, isActive),
    onSuccess: (updated) => {
      invalidateStaffQueries();
      showToast(`${updated.name} ${updated.isActive ? 'activated' : 'deactivated'}`, 'info');
    },
    onError: (err) => showToast(err.message, 'error'),
  });

  function handleCreateSubmit(e) {
    e.preventDefault();
    if (!assignedVenueId) {
      showToast('Please select a Mall / Theater / Venue for this Staff member', 'error');
      return;
    }
    createStaffMutation.mutate({
      name,
      email,
      password,
      assignedVenueId,
      gateLabel,
    });
  }

  function openEditModal(member) {
    setEditingStaff(member);
    setEditName(member.name);
    setEditVenueId(member.assignedVenueId || '');
    setEditGateLabel(member.gateLabel || 'Main Gate');
    setNewStaffPassword('');
  }

  function handleEditSubmit(e) {
    e.preventDefault();
    if (!editingStaff) return;
    updateStaffMutation.mutate({
      id: editingStaff.id,
      payload: {
        name: editName,
        assignedVenueId: editVenueId,
        gateLabel: editGateLabel,
      },
    });
  }

  function handlePasswordReset(e) {
    e.preventDefault();
    if (!editingStaff || !newStaffPassword) return;
    resetPasswordMutation.mutate({
      id: editingStaff.id,
      nextPassword: newStaffPassword,
    });
  }

  const staffList = staffQuery.data || [];
  const report = reportQuery.data;

  return (
    <div className="space-y-8">
      {/* Create Staff + Staff Directory */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <form
          onSubmit={handleCreateSubmit}
          className="space-y-3.5 rounded-xl border border-gray-200 bg-white p-5 shadow-sm lg:col-span-4"
        >
          <div className="flex items-center gap-2">
            <UserPlus className="h-5 w-5 text-bms-crimson" />
            <div>
              <h3 className="text-sm font-bold text-bms-text">Create Venue Gate Staff</h3>
              <p className="text-[11px] text-bms-muted">
                Staff only sees &amp; scans tickets for their assigned Mall / Theater / Venue.
              </p>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-bms-muted">Staff Name</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Rohan Gate 1"
              className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-bms-crimson focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-bms-muted">Staff Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="staff1@bookmyshow.local"
              className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-bms-crimson focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-bms-muted">Password</label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 6 characters"
              className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-bms-crimson focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-medium text-bms-muted">Filter City</label>
              <select
                value={cityFilterForCreate}
                onChange={(e) => {
                  setCityFilterForCreate(e.target.value);
                  setAssignedVenueId('');
                }}
                className="mt-1 w-full rounded-md border border-gray-300 px-2.5 py-2 text-xs"
              >
                {venueCities.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-bms-muted">Gate / Entry</label>
              <input
                type="text"
                value={gateLabel}
                onChange={(e) => setGateLabel(e.target.value)}
                placeholder="Main Gate"
                className="mt-1 w-full rounded-md border border-gray-300 px-2.5 py-2 text-xs"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-bms-muted">
              Assigned Mall / Theater / Venue
            </label>
            <select
              required
              value={assignedVenueId}
              onChange={(e) => setAssignedVenueId(e.target.value)}
              className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-xs font-medium focus:border-bms-crimson focus:outline-none"
            >
              <option value="">Select Venue Location...</option>
              {filteredVenuesForCreate.map((v) => (
                <option key={v._id} value={v._id}>
                  {v.city} — {v.name} ({v.screenName})
                </option>
              ))}
            </select>
          </div>

          <button
            type="submit"
            disabled={createStaffMutation.isPending}
            className="w-full rounded-md bg-bms-crimson py-2.5 text-xs font-semibold text-white hover:bg-bms-crimson-hover disabled:opacity-60"
          >
            {createStaffMutation.isPending ? 'Creating Staff...' : 'Create Staff Account'}
          </button>
        </form>

        {/* Staff Directory */}
        <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm lg:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-bms-text">
              Gate Staff Directory ({staffList.length})
            </h3>

            <select
              value={directoryVenueFilter}
              onChange={(e) => setDirectoryVenueFilter(e.target.value)}
              className="rounded-md border border-gray-300 px-2.5 py-1.5 text-xs font-medium"
            >
              <option value="all">All Venues</option>
              {venues.map((v) => (
                <option key={v._id} value={v._id}>
                  {v.city} — {v.name}
                </option>
              ))}
            </select>
          </div>

          {staffList.length === 0 ? (
            <p className="mt-4 text-xs text-bms-muted">
              No staff accounts found for this venue filter.
            </p>
          ) : (
            <div className="mt-3 overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200 text-left text-xs">
                <thead className="bg-gray-50 font-semibold uppercase text-bms-muted">
                  <tr>
                    <th className="px-3 py-2.5">Staff Member</th>
                    <th className="px-3 py-2.5">Assigned Venue &amp; Gate</th>
                    <th className="px-3 py-2.5">Status</th>
                    <th className="px-3 py-2.5">Manage</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {staffList.map((member) => (
                    <tr key={member.id}>
                      <td className="px-3 py-2.5">
                        <p className="font-semibold text-bms-text">{member.name}</p>
                        <p className="text-[11px] text-bms-muted">{member.email}</p>
                      </td>
                      <td className="px-3 py-2.5">
                        {member.assignedVenue ? (
                          <div>
                            <p className="flex items-center gap-1 font-semibold text-bms-text">
                              <MapPin className="h-3 w-3 text-bms-crimson" />
                              {member.assignedVenue.name}
                            </p>
                            <p className="text-[11px] text-bms-muted">
                              {member.assignedVenue.city} · {member.gateLabel || 'Main Gate'}
                            </p>
                          </div>
                        ) : (
                          <span className="text-[11px] font-semibold text-amber-700">
                            Unassigned (Assign Venue)
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        {member.isActive ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-bms-green/10 px-2 py-0.5 font-semibold text-bms-green">
                            <CheckCircle2 className="h-3 w-3" /> Active
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2 py-0.5 font-semibold text-bms-crimson">
                            <XCircle className="h-3 w-3" /> Disabled
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditModal(member)}
                            className="inline-flex items-center gap-1 rounded border border-gray-300 px-2 py-1 text-[11px] font-semibold text-bms-text hover:bg-gray-50"
                          >
                            <Edit3 className="h-3 w-3" /> Transfer / Edit
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              toggleStatusMutation.mutate({
                                id: member.id,
                                isActive: !member.isActive,
                              })
                            }
                            className={`inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-semibold ${
                              member.isActive
                                ? 'border-red-200 text-bms-crimson hover:bg-red-50'
                                : 'border-bms-green/40 text-bms-green hover:bg-bms-green/10'
                            }`}
                          >
                            {member.isActive ? (
                              <>
                                <ShieldOff className="h-3 w-3" /> Disable
                              </>
                            ) : (
                              <>
                                <UserCheck className="h-3 w-3" /> Enable
                              </>
                            )}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Daily Staff & Admin Scan Report */}
      <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 pb-4">
          <div className="flex items-center gap-2">
            <QrCode className="h-5 w-5 text-bms-crimson" />
            <div>
              <h3 className="text-base font-bold text-bms-text">
                Daily Staff &amp; Admin Scan Report
              </h3>
              <p className="text-xs text-bms-muted">
                Filter by date and venue to track daily ticket validations per Staff member.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={scanVenueFilter}
              onChange={(e) => setScanVenueFilter(e.target.value)}
              className="rounded-md border border-gray-300 bg-gray-50 px-2.5 py-1.5 text-xs font-medium"
            >
              <option value="all">All Venues</option>
              {venues.map((v) => (
                <option key={v._id} value={v._id}>
                  {v.city} — {v.name}
                </option>
              ))}
            </select>

            <div className="flex items-center gap-2 rounded-md border border-gray-300 bg-gray-50 px-3 py-1.5">
              <span className="text-xs font-medium text-bms-muted">Date:</span>
              <input
                type="date"
                value={scanDate}
                onChange={(e) => setScanDate(e.target.value)}
                className="bg-transparent text-xs font-semibold text-bms-text focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* Summary Strip */}
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-lg border border-bms-green/20 bg-bms-green/5 p-3.5">
            <p className="text-[11px] font-medium uppercase text-bms-green">
              Checked-In Seats ({report?.date || scanDate})
            </p>
            <p className="mt-1 text-xl font-bold text-bms-text">
              {report?.summary?.totalCheckedInTickets || 0} Seat(s)
            </p>
          </div>
          <div className="rounded-lg border border-gray-200 bg-gray-50 p-3.5">
            <p className="text-[11px] font-medium uppercase text-bms-muted">QR Ticket Scans</p>
            <p className="mt-1 text-xl font-bold text-bms-text">
              {report?.summary?.totalScans || 0} Booking(s)
            </p>
          </div>
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-3.5">
            <p className="text-[11px] font-medium uppercase text-amber-800">
              Missed Show Tickets (Past Half-Time)
            </p>
            <p className="mt-1 text-xl font-bold text-amber-900">
              {report?.summary?.totalMissedTickets || 0} Seat(s)
            </p>
          </div>
        </div>

        {/* Per-Staff Leaderboard */}
        <div className="mt-5 overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200 text-left text-xs">
            <thead className="bg-gray-50 font-semibold uppercase text-bms-muted">
              <tr>
                <th className="px-3 py-2.5">Staff / Admin</th>
                <th className="px-3 py-2.5">Assigned Venue</th>
                <th className="px-3 py-2.5">Role</th>
                <th className="px-3 py-2.5">Bookings Scanned</th>
                <th className="px-3 py-2.5">Seats Checked In</th>
                <th className="px-3 py-2.5">Last Scan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {(report?.staffStats || []).map((row) => (
                <tr key={row.userId}>
                  <td className="px-3 py-2.5">
                    <p className="font-semibold text-bms-text">{row.name}</p>
                    <p className="text-[11px] text-bms-muted">{row.email}</p>
                  </td>
                  <td className="px-3 py-2.5 text-bms-muted">
                    {row.role === 'admin'
                      ? 'All Venues'
                      : row.assignedVenue
                        ? `${row.assignedVenue.name} (${row.assignedVenue.city}) · ${row.gateLabel}`
                        : 'Unassigned'}
                  </td>
                  <td className="px-3 py-2.5">
                    <span
                      className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                        row.role === 'admin'
                          ? 'bg-bms-crimson/10 text-bms-crimson'
                          : 'bg-bms-slate/10 text-bms-slate'
                      }`}
                    >
                      {row.role}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 font-semibold text-bms-text">
                    {row.bookingsScanned}
                  </td>
                  <td className="px-3 py-2.5 font-bold text-bms-green">
                    {row.ticketsCheckedIn}
                  </td>
                  <td className="px-3 py-2.5 text-bms-muted">
                    {row.lastScannedAt ? formatShowTime(row.lastScannedAt) : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Recent Scans Log */}
        {report?.recentScans?.length > 0 && (
          <div className="mt-6">
            <h4 className="text-xs font-bold uppercase text-bms-muted">Recent Verified Entries</h4>
            <div className="mt-2 overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200 text-left text-xs">
                <thead className="bg-gray-50 font-semibold uppercase text-bms-muted">
                  <tr>
                    <th className="px-3 py-2">Booking</th>
                    <th className="px-3 py-2">Customer</th>
                    <th className="px-3 py-2">Event &amp; Venue</th>
                    <th className="px-3 py-2">Seats</th>
                    <th className="px-3 py-2">Scanned By / Gate</th>
                    <th className="px-3 py-2">Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {report.recentScans.map((scan) => (
                    <tr key={scan.bookingCode}>
                      <td className="px-3 py-2 font-mono font-semibold">{scan.bookingCode}</td>
                      <td className="px-3 py-2">{scan.customerName}</td>
                      <td className="px-3 py-2 text-bms-muted">
                        {scan.eventTitle} · {scan.venueName}
                      </td>
                      <td className="px-3 py-2 font-semibold">{scan.seats.join(', ')}</td>
                      <td className="px-3 py-2">
                        {scan.scannedByName}{' '}
                        <span className="text-[10px] text-bms-muted">
                          ({scan.gateLabel || scan.scannedByRole})
                        </span>
                      </td>
                      <td className="px-3 py-2 text-bms-muted">
                        {formatShowTime(scan.scannedAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Edit / Transfer Staff Venue & Password Reset Modal */}
      {editingStaff && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          onClick={() => setEditingStaff(null)}
        >
          <div
            className="w-full max-w-md rounded-xl bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-bms-text">
                  Manage &amp; Transfer Staff
                </h3>
                <p className="text-xs text-bms-muted">{editingStaff.email}</p>
              </div>
              <button
                type="button"
                onClick={() => setEditingStaff(null)}
                className="rounded-full p-1 text-bms-muted hover:bg-gray-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleEditSubmit} className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-medium text-bms-muted">Staff Name</label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-bms-muted">
                  Assigned Venue / Theater
                </label>
                <select
                  required
                  value={editVenueId}
                  onChange={(e) => setEditVenueId(e.target.value)}
                  className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-xs font-medium"
                >
                  <option value="">Select Venue...</option>
                  {venues.map((v) => (
                    <option key={v._id} value={v._id}>
                      {v.city} — {v.name} ({v.screenName})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-bms-muted">Gate Label</label>
                <input
                  type="text"
                  value={editGateLabel}
                  onChange={(e) => setEditGateLabel(e.target.value)}
                  placeholder="Main Gate / Audi 1 Entry"
                  className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
                />
              </div>

              <button
                type="submit"
                disabled={updateStaffMutation.isPending}
                className="w-full rounded-md bg-bms-crimson py-2 text-xs font-semibold text-white hover:bg-bms-crimson-hover disabled:opacity-60"
              >
                {updateStaffMutation.isPending ? 'Saving Changes...' : 'Save Venue & Details'}
              </button>
            </form>

            {/* Password Reset Sub-form */}
            <form
              onSubmit={handlePasswordReset}
              className="mt-5 space-y-2.5 border-t border-gray-100 pt-4"
            >
              <label className="flex items-center gap-1.5 text-xs font-bold text-bms-text">
                <KeyRound className="h-3.5 w-3.5 text-bms-crimson" />
                Reset Staff Password
              </label>
              <div className="flex gap-2">
                <input
                  type="password"
                  required
                  minLength={6}
                  value={newStaffPassword}
                  onChange={(e) => setNewStaffPassword(e.target.value)}
                  placeholder="New password (min 6 chars)"
                  className="flex-1 rounded-md border border-gray-300 px-3 py-1.5 text-xs"
                />
                <button
                  type="submit"
                  disabled={resetPasswordMutation.isPending || newStaffPassword.length < 6}
                  className="rounded-md bg-bms-slate px-3 py-1.5 text-xs font-semibold text-white hover:bg-bms-slate-dark disabled:opacity-50"
                >
                  Reset
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
