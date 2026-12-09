# BookMyShow Clone — Build Progress Tracker

**Current Status:** Phase 10 Complete — All Phases (0–10) Finished!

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
