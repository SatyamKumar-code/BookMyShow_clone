import { Route, Routes } from 'react-router-dom';
import { ToastProvider } from './shared/components/Toast.jsx';
import { AuthProvider, useAuth } from './features/auth/context/AuthContext.jsx';
import { Navbar } from './shared/components/Navbar.jsx';
import { Footer } from './shared/components/Footer.jsx';
import { AuthModal } from './features/auth/components/AuthModal.jsx';
import { ProtectedRoute } from './shared/components/ProtectedRoute.jsx';

function ComingSoonSection({ title, subtitle }) {
  const { selectedCity, user } = useAuth();
  return (
    <div className="mx-auto max-w-5xl px-4 py-12">
      <div className="rounded-xl border border-gray-200 bg-white p-8 shadow-sm">
        <span className="inline-block rounded bg-bms-crimson/10 px-2.5 py-0.5 text-xs font-semibold text-bms-crimson">
          {selectedCity}
        </span>
        <h1 className="mt-3 text-2xl font-bold text-bms-text">{title}</h1>
        <p className="mt-1 text-sm text-bms-muted">{subtitle}</p>
        {user && (
          <p className="mt-4 text-xs text-bms-green">
            Signed in as {user.name} ({user.role})
          </p>
        )}
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <div className="flex min-h-screen flex-col bg-bms-canvas text-bms-text">
          <Navbar />
          <main className="flex-1">
            <Routes>
              <Route
                path="/"
                element={
                  <ComingSoonSection
                    title="Discover Movies, Concerts & Live Events"
                    subtitle="Phase 2 Auth & City Navigation ready — Event Discovery carousels arrive in Phase 4."
                  />
                }
              />
              <Route
                path="/bookings"
                element={
                  <ProtectedRoute>
                    <ComingSoonSection
                      title="My Bookings & QR Tickets"
                      subtitle="Protected route verified — Booking & QR pass view arrives in Phase 5."
                    />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin"
                element={
                  <ProtectedRoute requiredRole="admin">
                    <ComingSoonSection
                      title="Admin Studio"
                      subtitle="Admin RBAC guard verified — Event & Seat Grid Builder arrives in Phase 3."
                    />
                  </ProtectedRoute>
                }
              />
            </Routes>
          </main>
          <Footer />
          <AuthModal />
        </div>
      </AuthProvider>
    </ToastProvider>
  );
}
