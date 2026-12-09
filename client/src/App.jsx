import { Route, Routes } from 'react-router-dom';
import { ToastProvider } from './shared/components/Toast.jsx';
import { AuthProvider } from './features/auth/context/AuthContext.jsx';
import { Navbar } from './shared/components/Navbar.jsx';
import { Footer } from './shared/components/Footer.jsx';
import { AuthModal } from './features/auth/components/AuthModal.jsx';
import { ProtectedRoute } from './shared/components/ProtectedRoute.jsx';
import { AdminDashboardPage } from './features/admin/pages/AdminDashboardPage.jsx';
import { HomePage } from './features/events/pages/HomePage.jsx';
import { EventDetailsPage } from './features/events/pages/EventDetailsPage.jsx';
import { SeatSelectionPage } from './features/bookings/pages/SeatSelectionPage.jsx';
import { CheckoutPage } from './features/bookings/pages/CheckoutPage.jsx';
import { TicketPage } from './features/bookings/pages/TicketPage.jsx';
import { MyBookingsPage } from './features/bookings/pages/MyBookingsPage.jsx';

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <div className="flex min-h-screen flex-col bg-bms-canvas text-bms-text">
          <Navbar />
          <main className="flex-1">
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/events/:id" element={<EventDetailsPage />} />
              <Route path="/shows/:showId/seats" element={<SeatSelectionPage />} />
              <Route
                path="/checkout"
                element={
                  <ProtectedRoute requiredRole="user">
                    <CheckoutPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/tickets/:bookingCode"
                element={
                  <ProtectedRoute>
                    <TicketPage />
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
              <Route
                path="/admin"
                element={
                  <ProtectedRoute requiredRole="admin">
                    <AdminDashboardPage />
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
