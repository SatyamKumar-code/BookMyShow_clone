import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { KeyRound, LogOut, MailCheck, ShieldCheck, X } from 'lucide-react';
import { queryKeys } from '../../../app/queryKeys.js';
import { useToast } from '../../../shared/components/Toast.jsx';
import { authApi } from '../api/authApi.js';
import { useAuth } from '../context/AuthContext.jsx';

export function SecurityModal({ isOpen, onClose }) {
    const queryClient = useQueryClient();
    const navigate = useNavigate();
    const { user } = useAuth();
    const { showToast } = useToast();

    const [currentPassword, setCurrentPassword] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [busy, setBusy] = useState(false);

    if (!isOpen) return null;

    async function handleChangePassword(e) {
        e.preventDefault();
        setBusy(true);
        try {
            const res = await authApi.changePassword({ currentPassword, newPassword });
            if (res.user) {
                queryClient.setQueryData(queryKeys.me, res.user);
            }
            setCurrentPassword('');
            setNewPassword('');
            showToast(res.message || 'Password updated cleanly!', 'success');
            onClose();
        } catch (err) {
            showToast(err.message, 'error');
        } finally {
            setBusy(false);
        }
    }

    async function handleLogoutAll() {
        setBusy(true);
        try {
            const res = await authApi.logoutAllDevices();
            queryClient.setQueryData(queryKeys.me, null);
            queryClient.invalidateQueries({ queryKey: queryKeys.myBookings });
            showToast(res.message || 'Signed out from all devices.', 'info');
            onClose();
            navigate('/', { replace: true });
        } catch (err) {
            showToast(err.message, 'error');
        } finally {
            setBusy(false);
        }
    }

    async function handleToggle2fa() {
        setBusy(true);
        try {
            const nextState = !user?.twoFactorEnabled;
            const res = await authApi.toggleTwoFactor({ enabled: nextState });
            if (res.user) {
                queryClient.setQueryData(queryKeys.me, res.user);
            }
            showToast(res.message, 'success');
        } catch (err) {
            showToast(err.message, 'error');
        } finally {
            setBusy(false);
        }
    }

    return (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
            onClick={onClose}
        >
            <div
                className="w-full max-w-md rounded-xl bg-white p-6 text-bms-text shadow-2xl"
                onClick={(e) => e.stopPropagation()}
            >
                <div className="flex items-start justify-between border-b border-gray-100 pb-3">
                    <div className="flex items-center gap-2">
                        <ShieldCheck className="h-5 w-5 text-bms-crimson" />
                        <h2 className="text-base font-bold">Account Security &amp; Sessions</h2>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="rounded-full p-1 text-bms-muted hover:bg-gray-100"
                    >
                        <X className="h-4 w-4" />
                    </button>
                </div>

                <form onSubmit={handleChangePassword} className="mt-4 space-y-3">
                    <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-bms-muted">
                        <KeyRound className="h-3.5 w-3.5 text-bms-crimson" /> Change Password
                    </p>
                    <input
                        type="password"
                        required
                        value={currentPassword}
                        onChange={(e) => setCurrentPassword(e.target.value)}
                        placeholder="Current password"
                        className="w-full rounded-md border border-gray-300 px-3 py-2 text-xs focus:border-bms-crimson focus:outline-none"
                    />
                    <input
                        type="password"
                        required
                        minLength={6}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="New password (min 6 characters)"
                        className="w-full rounded-md border border-gray-300 px-3 py-2 text-xs focus:border-bms-crimson focus:outline-none"
                    />
                    <button
                        type="submit"
                        disabled={busy}
                        className="w-full rounded-md bg-bms-slate py-2 text-xs font-bold text-white hover:bg-bms-slate-dark disabled:opacity-60"
                    >
                        {busy ? 'Updating...' : 'Update Password (Revoke Other Devices)'}
                    </button>
                </form>

                <div className="mt-5 rounded-lg border border-gray-200 bg-gray-50 p-3.5">
                    <div className="flex items-center justify-between gap-3">
                        <div>
                            <p className="flex items-center gap-1.5 text-xs font-bold text-bms-text">
                                <MailCheck className="h-3.5 w-3.5 text-bms-green" />
                                Email 2-Factor Verification (2FA)
                            </p>
                            <p className="mt-0.5 text-[11px] text-bms-muted">
                                {user?.twoFactorEnabled
                                    ? 'Active: 6-digit email OTP is required on every login.'
                                    : 'Optional: Require a 6-digit email OTP when signing in.'}
                            </p>
                        </div>
                        <button
                            type="button"
                            disabled={busy}
                            onClick={handleToggle2fa}
                            className={`shrink-0 rounded-md px-3 py-1.5 text-[11px] font-bold transition ${
                                user?.twoFactorEnabled
                                    ? 'border border-gray-300 bg-white text-bms-text hover:bg-gray-100'
                                    : 'bg-bms-green text-white hover:opacity-90'
                            }`}
                        >
                            {user?.twoFactorEnabled ? 'Disable 2FA' : 'Enable 2FA'}
                        </button>
                    </div>
                </div>

                <div className="mt-5 border-t border-gray-100 pt-4">
                    <p className="text-xs font-bold text-bms-text">Lost a phone or shared computer?</p>
                    <p className="mt-0.5 text-[11px] text-bms-muted">
                        Invalidate all active JWT login cookies across every browser and device immediately.
                    </p>
                    <button
                        type="button"
                        disabled={busy}
                        onClick={handleLogoutAll}
                        className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-red-300 bg-red-50 py-2 text-xs font-bold text-bms-crimson hover:bg-red-100 disabled:opacity-60"
                    >
                        <LogOut className="h-3.5 w-3.5" /> Sign Out of All Devices
                    </button>
                </div>
            </div>
        </div>
    );
}

