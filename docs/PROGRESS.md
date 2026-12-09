# BookMyShow Clone — Build Progress Tracker

**Current Status:** Phase 17 Complete — All Phases (0–17) Finished!

---

## Phase 0: Architecture & Planning
- [x] Create `docs/ARCHITECTURE.md` (monorepo tree, MongoDB schemas, Redis strategy, API endpoints, Socket.io events, Nginx config, design tokens)
- [x] Create `docs/PROGRESS.md` (this checklist)

## Phase 1: Monorepo, Infrastructure & Boilerplate
- [x] Initialize root monorepo scripts and environment templates (`.env.example`, `.gitignore`)
- [x] Scaffold `server/` (pure JS Express + Socket.io + MongoDB Mongoose + `ioredis` + `@socket.io/redis-adapter`)
- [x] Scaffold `client/` (pure JS React + Vite + Tailwind CSS + TanStack Query + React Router + `socket.io-client`)
- [x] Configure `nginx/nginx.conf` with `ip_hash` and WebSocket upgrade headers
- [x] Configure `docker-compose.yml` (2 Node server instances + 1 Redis + 1 Nginx + MongoDB option / external URI)
- [x] Verify `/api/health` endpoint and container/dev startup

## Phase 2: `auth` Feature (Backend + Frontend)
- [x] Implement `User` Mongoose schema with bcrypt hashing & role (`user` | `admin`)
- [x] Implement `/api/auth` endpoints (`register`, `login`, `logout`, `me`, `city`) with `HttpOnly` JWT cookies
- [x] Implement `verifyJWT` & `requireRole` middlewares
- [x] Build frontend `AuthContext`, sticky BookMyShow `Navbar` (`#1F2533`), City Picker, and `AuthModal`

## Phase 3: `admin` Feature (Backend + Frontend)
- [x] Implement `Event`, `Venue`, and `Show` Mongoose schemas
- [x] Implement `/api/admin` endpoints (Events CRUD, Venues & Custom Seat Grid creation, Show scheduling, Live Bookings & Revenue Analytics)
- [x] Implement Redis cache invalidation (`events:*` purge) on admin mutations
- [x] Build `AdminDashboardPage`, `EventFormModal`, `SeatLayoutBuilder`, `BookingsTable`, and `RevenueStats`
- [x] Add database seed script for instant demo events, venues, and showtimes

## Phase 4: `events` Feature (Backend + Frontend)
- [x] Implement Redis-cached `GET /api/events` & `GET /api/events/:id` endpoints
- [x] Implement `/api/events/:id/shows` and `/api/events/shows/:showId/seats`
- [x] Build BookMyShow-style `HomePage` (horizontal `2:3` poster carousels, rating badges, search & filter bar)
- [x] Build `EventDetailsPage` (banner, metadata, date strip, grouped venue showtime pills)

## Phase 5: `bookings` Feature (Real-Time Seat Map, Checkout & QR Ticket)
- [x] Implement atomic 5-minute seat locking via MongoDB `findOneAndUpdate` + Redis rate limiting + background expired-lock cleanup job
- [x] Implement Socket.io room handlers (`show:join`, `show:leave`) + Redis Adapter broadcasts (`seat:locked`, `seat:unlocked`, `seat:booked`)
- [x] Implement Razorpay test order creation & payment verification + `qrcode` ticket generation
- [x] Build `SeatSelectionPage` (curved SVG screen, row-wise grid with aisles, hover tooltips, 4-state legend, 5-min countdown timer, sticky bottom bar)
- [x] Build `CheckoutPage`, `TicketPage` (QR pass), and `MyBookingsPage`

## Phase 6: Deployment Config, Verification & Documentation
- [x] Create `render.yaml` Blueprint (Static Site `client` + Web Service `server` + `REDIS_URL` env var)
- [x] Run end-to-end verification (multi-instance Nginx + Redis + Socket.io sync, atomic lock conflict check, production build check)
- [x] Write comprehensive `README.md` with local Docker & Render deployment instructions

---

## Expansion Roadmap (`docs/CANCELLATION_AND_ADMIN_CONTROL.md`)

## Phase 7: Ticket Cancellation, Refunds & Booking History
- [x] Extend `Booking` schema backward-compatibly (`paymentMethod`, `paymentMethodLabel`, `cancellationFee`, `refundAmount`, `refundStatus`, `razorpayRefundId`, `cancelledAt`)
- [x] Record original payment method during checkout (`create-order` / `verify-payment`)
- [x] Implement `POST /api/bookings/:bookingCode/cancel` (show-time guard `startTime > now`, 20% cancellation fee, Razorpay/simulated original-method refund, atomic seat release + Socket.io `seat:unlocked`)
- [x] Update `GET /api/bookings/my`, `MyBookingsPage`, and `TicketPage` with **Upcoming**, **Past Show History**, and **Cancelled & Refunded** tabs + cancellation confirmation modal

## Phase 8: Admin Control-Only Guard & Live Seat Inspector
- [x] Block `admin` role on customer booking mutations (`lock`, `create-order`, `verify-payment`) with `403`
- [x] Hide customer booking actions (`My Bookings`, checkout `Pay` bar) for Admin accounts in `Navbar`, `ProfileMenu`, and `SeatSelectionPage`
- [x] Build `ShowSeatInspectorModal` inside `AdminDashboardPage` showing real-time booked/locked/available seat grid and booked seat IDs list

## Phase 9: Admin Monthly Revenue & Cancellation Analytics
- [x] Upgrade `GET /api/admin/bookings?month=YYYY-MM` to compute Realized (past show, non-cancellable), Active (upcoming, cancellable), and Cancelled/Refunded metrics
- [x] Upgrade `RevenueStats`, `BookingsTable`, and `AdminDashboardPage` with Month picker, status filters, and itemized monthly KPI cards

## Phase 10: Regression Verification & Docs Sync
- [x] Run syntax, route, and Vite production build checks ensuring no Phase 0–6 regressions
- [x] Sync `docs/ARCHITECTURE.md` and mark `docs/PROGRESS.md` complete

---

## Staff & QR Entry Scanner Roadmap (`docs/STAFF_SCANNER_AND_ENTRY.md`)

## Phase 11: Staff Role, Staff Management & Missed-Show Tracking (Backend)
- [x] Extend `User` schema (`role: ['user', 'admin', 'staff']`, `isActive`, `createdBy`) and guard `verifyJWT` / `login` for deactivated accounts
- [x] Extend `Booking` schema (`entryStatus: ['pending', 'checked_in', 'missed']`, `scannedAt`, `scannedBy`)
- [x] Block `staff` from public registration and from customer booking routes (`requireCustomerOnly`)
- [x] Implement Admin Staff endpoints (`POST /api/admin/staff`, `GET /api/admin/staff`, `PATCH /api/admin/staff/:id/status`)
- [x] Implement automatic & lazy Missed-Show transition (`now > startTime + duration/2`)

## Phase 12: QR Scanner Validation, 7-Day Schedule & Scan Analytics API (Backend)
- [x] Implement atomic `POST /api/staff/scan` (Staff & Admin) with duplicate-scan rejection, 30-min pre-show opening, and half-time cutoff
- [x] Implement `GET /api/staff/my-scans` and `GET /api/staff/upcoming-7days` (7-day day-wise booked seat counts, no revenue/edit access)
- [x] Implement `GET /api/admin/staff-scans?date=YYYY-MM-DD` (per-staff daily scan counts for Admin)

## Phase 13: Staff Portal & Live QR Camera/Manual Scanner (Frontend)
- [x] Install `html5-qrcode` in `client/` and build `QrTicketScanner.jsx` (webcam QR scan + manual `bookingCode` / JSON fallback)
- [x] Build `StaffDashboardPage.jsx` (`/staff`) with Scanner, Personal Daily Scan Count, and Next 7 Days Booked Ticket Counts
- [x] Update `Navbar.jsx`, `ProfileMenu.jsx`, and `ProtectedRoute.jsx` for `staff` role (`allowedRoles` support)

## Phase 14: Admin Staff Oversight, Missed-Show UI Badges & Verification
- [x] Add Staff Management, Daily Staff Scan Report, and QR Scanner tab to `AdminDashboardPage.jsx`
- [x] Display `Checked In` and `Missed Show` badges in `MyBookingsPage.jsx`, `TicketPage.jsx`, and `BookingsTable.jsx`
- [x] Run end-to-end syntax, logic, and Vite build verification, and sync `docs/ARCHITECTURE.md` & `docs/PROGRESS.md`

---

## Venue-Scoped Staff Control Roadmap (`docs/STAFF_VENUE_ACCESS_CONTROL.md`)

## Phase 15: Venue-Scoped Staff Schema & Reassignment API (Backend)
- [x] Extend `User` (`assignedVenueId`, `gateLabel`) and `Booking` (`scannedGateLabel`, `scannedVenueName`) backward-compatibly
- [x] Populate `assignedVenue` in `toSafeObject` / `verifyJWT` / `loginUser` / `getUserById` so venue transfers take effect immediately
- [x] Require `assignedVenueId` in `POST /api/admin/staff` and add `PATCH /api/admin/staff/:id` (edit/transfer venue, gate, status) and `PATCH /api/admin/staff/:id/password`

## Phase 16: Strict Staff Venue Isolation & Wrong-Venue Guard (Backend)
- [x] Enforce `WRONG_VENUE` guard in `POST /api/staff/scan` for `role === 'staff'` (Admins remain unrestricted across all venues) and log `scannedGateLabel` / `scannedVenueName`
- [x] Restrict `GET /api/staff/upcoming-7days` strictly to `assignedVenueId` for Staff and include `assignedVenue` metadata
- [x] Add optional `venueId` filtering and `assignedVenue` details to `GET /api/admin/staff` and `GET /api/admin/staff-scans`

## Phase 17: Venue-Aware Staff UI, Transfer Modal & Verification (Frontend)
- [x] Upgrade `StaffManagementPanel.jsx` with City/Venue selector on Staff create, Edit/Transfer Venue & Reset Password modal, and Venue filter on Directory & Daily Scan Report
- [x] Upgrade `StaffDashboardPage.jsx` & `QrTicketScanner.jsx` to show assigned Venue/Gate badge and `WRONG_VENUE` rejection alert
- [x] Run end-to-end syntax, logic, and Vite build verification, and sync `docs/ARCHITECTURE.md` & `docs/PROGRESS.md`
