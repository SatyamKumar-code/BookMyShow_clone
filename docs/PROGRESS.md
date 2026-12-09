# BookMyShow Clone — Build Progress Tracker

**Current Status:** Phase 2 Complete — Awaiting confirmation to start Phase 3.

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
- [ ] Implement `Event`, `Venue`, and `Show` Mongoose schemas
- [ ] Implement `/api/admin` endpoints (Events CRUD, Venues & Custom Seat Grid creation, Show scheduling, Live Bookings & Revenue Analytics)
- [ ] Implement Redis cache invalidation (`events:*` purge) on admin mutations
- [ ] Build `AdminDashboardPage`, `EventFormModal`, `SeatLayoutBuilder`, `BookingsTable`, and `RevenueStats`
- [ ] Add database seed script for instant demo events, venues, and showtimes

## Phase 4: `events` Feature (Backend + Frontend)
- [ ] Implement Redis-cached `GET /api/events` & `GET /api/events/:id` endpoints
- [ ] Implement `/api/events/:id/shows` and `/api/events/shows/:showId/seats`
- [ ] Build BookMyShow-style `HomePage` (horizontal `2:3` poster carousels, rating badges, search & filter bar)
- [ ] Build `EventDetailsPage` (banner, metadata, date strip, grouped venue showtime pills)

## Phase 5: `bookings` Feature (Real-Time Seat Map, Checkout & QR Ticket)
- [ ] Implement atomic 5-minute seat locking via MongoDB `findOneAndUpdate` + Redis rate limiting + background expired-lock cleanup job
- [ ] Implement Socket.io room handlers (`show:join`, `show:leave`) + Redis Adapter broadcasts (`seat:locked`, `seat:unlocked`, `seat:booked`)
- [ ] Implement Razorpay test order creation & payment verification + `qrcode` ticket generation
- [ ] Build `SeatSelectionPage` (curved SVG screen, row-wise grid with aisles, hover tooltips, 4-state legend, 5-min countdown timer, sticky bottom bar)
- [ ] Build `CheckoutPage`, `TicketPage` (QR pass), and `MyBookingsPage`

## Phase 6: Deployment Config, Verification & Documentation
- [ ] Create `render.yaml` Blueprint (Static Site `client` + Web Service `server` + `REDIS_URL` env var)
- [ ] Run end-to-end verification (multi-instance Nginx + Redis + Socket.io sync, atomic lock conflict check, production build check)
- [ ] Write comprehensive `README.md` with local Docker & Render deployment instructions
