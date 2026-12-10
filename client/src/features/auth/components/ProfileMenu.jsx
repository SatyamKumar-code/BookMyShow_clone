import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown, LayoutDashboard, LogOut, QrCode, ShieldCheck, Ticket } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { SecurityModal } from './SecurityModal.jsx';

export function ProfileMenu() {
  const { user, isAdmin, isStaff, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const [securityOpen, setSecurityOpen] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    function handleOutsideClick(e) {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  if (!user) return null;

  const firstName = user.name.split(' ')[0];

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="flex items-center gap-2 rounded-md bg-white/10 px-3 py-1.5 text-sm font-medium text-white transition hover:bg-white/15"
      >
        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-bms-crimson text-xs font-bold uppercase text-white">
          {firstName.charAt(0)}
        </span>
        <span className="hidden sm:inline">Hi, {firstName}</span>
        <ChevronDown className="h-3.5 w-3.5 text-gray-300" />
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-56 rounded-lg border border-gray-200 bg-white py-1.5 text-bms-text shadow-xl">
          <div className="border-b border-gray-100 px-4 py-2.5">
            <div className="flex items-center justify-between gap-2">
              <p className="truncate text-sm font-semibold">{user.name}</p>
              {isAdmin && (
                <span className="rounded bg-bms-crimson/10 px-1.5 py-0.5 text-[10px] font-bold uppercase text-bms-crimson">
                  Admin
                </span>
              )}
              {isStaff && (
                <span className="rounded bg-bms-green/10 px-1.5 py-0.5 text-[10px] font-bold uppercase text-bms-green">
                  Staff
                </span>
              )}
            </div>
            <p className="truncate text-xs text-bms-muted">{user.email}</p>
          </div>

          {!isAdmin && !isStaff && (
            <Link
              to="/bookings"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2.5 px-4 py-2 text-sm hover:bg-gray-50"
            >
              <Ticket className="h-4 w-4 text-bms-muted" />
              My Bookings
            </Link>
          )}

          {isStaff && (
            <Link
              to="/staff"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2.5 px-4 py-2 text-sm font-medium text-bms-green hover:bg-gray-50"
            >
              <QrCode className="h-4 w-4" />
              Gate Scanner
            </Link>
          )}

          {isAdmin && (
            <Link
              to="/admin"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2.5 px-4 py-2 text-sm font-medium text-bms-crimson hover:bg-gray-50"
            >
              <LayoutDashboard className="h-4 w-4" />
              Admin Studio
            </Link>
          )}

          <div className="mt-1 border-t border-gray-100 pt-1">
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                setSecurityOpen(true);
              }}
              className="flex w-full items-center gap-2.5 px-4 py-2 text-left text-sm text-bms-text hover:bg-gray-50"
            >
              <ShieldCheck className="h-4 w-4 text-bms-crimson" />
              Security &amp; Sessions
            </button>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                logout();
              }}
              className="flex w-full items-center gap-2.5 px-4 py-2 text-left text-sm text-bms-muted hover:bg-gray-50 hover:text-bms-text"
            >
              <LogOut className="h-4 w-4" />
              Sign Out
            </button>
          </div>
        </div>
      )}

      <SecurityModal isOpen={securityOpen} onClose={() => setSecurityOpen(false)} />
    </div>
  );
}
