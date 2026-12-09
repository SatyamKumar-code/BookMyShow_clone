import { Link } from 'react-router-dom';
import { ShieldAlert, Lock } from 'lucide-react';
import { useAuth } from '../../features/auth/context/AuthContext.jsx';

/**
 * Guards routes requiring authentication and optionally an explicit role (e.g., 'admin').
 */
export function ProtectedRoute({ children, requiredRole }) {
  const { user, isAuthLoading, openAuthModal } = useAuth();

  if (isAuthLoading) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-16 text-center text-sm text-bms-muted">
        Verifying your session...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-md px-4 py-16">
        <div className="rounded-xl border border-gray-200 bg-white p-8 text-center shadow-sm">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-bms-crimson/10 text-bms-crimson">
            <Lock className="h-6 w-6" />
          </div>
          <h2 className="mt-4 text-lg font-bold text-bms-text">Sign in required</h2>
          <p className="mt-1 text-sm text-bms-muted">
            Please sign in to access this page and manage your tickets.
          </p>
          <button
            type="button"
            onClick={() => openAuthModal('login')}
            className="mt-5 w-full rounded-md bg-bms-crimson px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-bms-crimson-hover"
          >
            Sign In
          </button>
        </div>
      </div>
    );
  }

  if (requiredRole && user.role !== requiredRole) {
    const isAdminInCustomerArea = requiredRole === 'user' && user.role === 'admin';
    return (
      <div className="mx-auto max-w-md px-4 py-16">
        <div className="rounded-xl border border-gray-200 bg-white p-8 text-center shadow-sm">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-100 text-amber-600">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <h2 className="mt-4 text-lg font-bold text-bms-text">
            {isAdminInCustomerArea ? 'Customer Booking Disabled for Admins' : 'Admin access only'}
          </h2>
          <p className="mt-1 text-sm text-bms-muted">
            {isAdminInCustomerArea
              ? 'Admin accounts manage events, seat grids, and live revenue inside Admin Studio and cannot book customer tickets.'
              : 'Your account does not have permission to view the Admin Dashboard.'}
          </p>
          {isAdminInCustomerArea && (
            <Link
              to="/admin"
              className="mt-5 inline-block rounded-md bg-bms-crimson px-5 py-2 text-xs font-semibold text-white hover:bg-bms-crimson-hover"
            >
              Go to Admin Studio
            </Link>
          )}
        </div>
      </div>
    );
  }

  return children;
}
