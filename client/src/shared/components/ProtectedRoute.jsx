import { Navigate } from 'react-router-dom';
import { Lock } from 'lucide-react';
import { useAuth } from '../../features/auth/context/AuthContext.jsx';

export function getRoleHomePath(role) {
  if (role === 'admin') return '/admin';
  if (role === 'staff') return '/staff';
  return '/';
}

/**
 * Guards routes requiring authentication and optionally an explicit role or allowedRoles list.
 * Redirects authenticated users with disallowed roles straight to their own role home.
 */
export function ProtectedRoute({ children, requiredRole, allowedRoles }) {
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
            Please sign in to access this page.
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

  const permittedRoles = allowedRoles || (requiredRole ? [requiredRole] : null);

  if (permittedRoles && !permittedRoles.includes(user.role)) {
    return <Navigate to={getRoleHomePath(user.role)} replace />;
  }

  return children;
}

/**
 * Guards public/customer discovery & booking pages so Admin and Staff cannot visit them via URL.
 */
export function CustomerRoute({ children }) {
  const { user, isAuthLoading } = useAuth();

  if (isAuthLoading) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-16 text-center text-sm text-bms-muted">
        Loading...
      </div>
    );
  }

  if (user?.role === 'admin' || user?.role === 'staff') {
    return <Navigate to={getRoleHomePath(user.role)} replace />;
  }

  return children;
}

export function RoleHomeRedirect() {
  const { user, isAuthLoading } = useAuth();
  if (isAuthLoading) return null;
  return <Navigate to={getRoleHomePath(user?.role)} replace />;
}
