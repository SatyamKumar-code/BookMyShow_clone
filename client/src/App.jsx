import { lazy, Suspense } from 'react';
import { Route, Routes } from 'react-router-dom';
import { ToastProvider } from './shared/components/Toast.jsx';
import { AuthProvider } from './features/auth/context/AuthContext.jsx';
import { Navbar } from './shared/components/Navbar.jsx';
import { Footer } from './shared/components/Footer.jsx';
import { AuthModal } from './features/auth/components/AuthModal.jsx';
import {
  CustomerRoute,
  ProtectedRoute,
  RoleHomeRedirect,
} from './shared/components/ProtectedRoute.jsx';
import { HomePage } from './features/events/pages/HomePage.jsx';

const EventDetailsPage = lazy(() =>
  import('./features/events/pages/EventDetailsPage.jsx').then((m) => ({
    default: m.EventDetailsPage,
  }))
);
const SeatSelectionPage = lazy(() =>
  import('./features/bookings/pages/SeatSelectionPage.jsx').then((m) => ({
    default: m.SeatSelectionPage,
  }))
);
const CheckoutPage = lazy(() =>
  import('./features/bookings/pages/CheckoutPage.jsx').then((m) => ({
    default: m.CheckoutPage,
  }))
);
const TicketPage = lazy(() =>
  import('./features/bookings/pages/TicketPage.jsx').then((m) => ({
    default: m.TicketPage,
  }))
);
const MyBookingsPage = lazy(() =>
  import('./features/bookings/pages/MyBookingsPage.jsx').then((m) => ({
    default: m.MyBookingsPage,
  }))
);
const SplitPayPage = lazy(() =>
  import('./features/bookings/pages/SplitPayPage.jsx').then((m) => ({
    default: m.SplitPayPage,
  }))
);
const FriendPassPage = lazy(() =>
  import('./features/bookings/pages/FriendPassPage.jsx').then((m) => ({
    default: m.FriendPassPage,
  }))
);
const StaffDashboardPage = lazy(() =>
  import('./features/staff/pages/StaffDashboardPage.jsx').then((m) => ({
    default: m.StaffDashboardPage,
  }))
);
const AdminDashboardPage = lazy(() =>
  import('./features/admin/pages/AdminDashboardPage.jsx').then((m) => ({
    default: m.AdminDashboardPage,
  }))
);

function RouteLoadingFallback() {
  return (
    <div className="mx-auto flex max-w-7xl items-center justify-center px-4 py-20">
      <div className="flex items-center gap-3 rounded-xl border border-gray-200 bg-white px-5 py-3 shadow-sm">
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-bms-crimson border-t-transparent" />
        <span className="text-xs font-semibold text-bms-muted">Loading page...</span>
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
            <Suspense fallback={<RouteLoadingFallback />}>
              <Routes>
              {/* Customer / Guest Routes (Blocked for Admin & Staff) */}
              <Route
                path="/"
                element={
                  <CustomerRoute>
                    <HomePage />
                  </CustomerRoute>
                }
              />
              <Route
                path="/events/:id"
                element={
                  <CustomerRoute>
                    <EventDetailsPage />
                  </CustomerRoute>
                }
              />
              <Route
                path="/shows/:showId/seats"
                element={
                  <CustomerRoute>
                    <SeatSelectionPage />
                  </CustomerRoute>
                }
              />
              <Route
                path="/checkout"
                element={
                  <ProtectedRoute requiredRole="user">
                    <CheckoutPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/bookings"
                element={
                  <ProtectedRoute requiredRole="user">
                    <MyBookingsPage />
                  </ProtectedRoute>
                }
              />

              {/* Ticket Detail (Customer owner or Admin inspection) */}
              <Route
                path="/tickets/:bookingCode"
                element={
                  <ProtectedRoute allowedRoles={['user', 'admin']}>
                    <TicketPage />
                  </ProtectedRoute>
                }
              />

              {/* Group Split-Pay & Individual Friend Seat Pass Share Routes */}
              <Route
                path="/split/:splitCode"
                element={
                  <CustomerRoute>
                    <SplitPayPage />
                  </CustomerRoute>
                }
              />
              <Route
                path="/friend-pass/:bookingCode/:seatId"
                element={
                  <CustomerRoute>
                    <FriendPassPage />
                  </CustomerRoute>
                }
              />

              {/* Gate Staff Only Route */}
              <Route
                path="/staff"
                element={
                  <ProtectedRoute allowedRoles={['staff']}>
                    <StaffDashboardPage />
                  </ProtectedRoute>
                }
              />

              {/* Admin Only Route */}
              <Route
                path="/admin"
                element={
                  <ProtectedRoute requiredRole="admin">
                    <AdminDashboardPage />
                  </ProtectedRoute>
                }
              />

              {/* Fallback */}
              <Route path="*" element={<RoleHomeRedirect />} />
              </Routes>
            </Suspense>
          </main>
          <Footer />
          <AuthModal />
        </div>
      </AuthProvider>
    </ToastProvider>
  );
}
