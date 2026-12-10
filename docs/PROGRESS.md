# BookMyShow Clone — Build Progress Tracker

**Current Status:** All Phases (0–61) Complete — Production-ready release verified.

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

---

## Production Upgrades Roadmap (`docs/PRODUCTION_UPGRADES_ROADMAP.md`)

## Phase 18: Promo Codes & F&B Snacks Add-ons (Backend)
- [x] Create `PromoCode` and `SnackItem` Mongoose models + seed default multiplex combos
- [x] Implement Admin Promo & Snack CRUD (`/api/admin/promos`, `/api/admin/snacks`)
- [x] Add `POST /api/bookings/validate-promo` and integrate promo discounts + F&B totals into `createCheckoutOrder`, `verifyPayment`, and `cancelBooking`

## Phase 19: Promo/F&B Checkout UI, Contiguous Seat Picker & Email Service
- [x] Install `nodemailer` in `server/` and implement `email.service.js` (M-ticket QR & refund emails with safe dev fallback)
- [x] Build "How Many Seats?" `SeatCountModal` & `findBestContiguousSeats` helper on `SeatSelectionPage`
- [x] Add Promo Code input & F&B Snacks add-on selector to `CheckoutPage` and show F&B + discount details on `TicketPage`

## Phase 20: Verified Attendee Reviews & Show Waitlist ("Notify Me")
- [x] Create `Review` model and `POST/GET /api/events/:id/reviews` (restricted to `checked_in` / `partially_checked_in` attendees, recalculating `Event.rating` & `votesCount`)
- [x] Create `Waitlist` model and `POST /api/events/shows/:showId/waitlist` + automatic notification hook on user cancellation
- [x] Build Reviews section on `EventDetailsPage` and Waitlist banner on `SeatSelectionPage` / `EventDetailsPage`

## Phase 21: Admin Show Cancellation (100% Refund) & Live Seat Block / VIP Hold
- [x] Extend `Show` schema (`isCancelled`, `cancelReason`, seat status `'blocked'`)
- [x] Implement `POST /api/admin/shows/:showId/cancel` (100% full refund to all paid bookings + Socket/email notification)
- [x] Implement `PATCH /api/admin/shows/:showId/seats/block` + real-time `seat:blocked` broadcast & interactive click-to-block in `ShowSeatInspectorModal`

## Phase 22: Admin CSV Monthly Revenue & GST Export
- [x] Implement `GET /api/admin/bookings/export?month=YYYY-MM` generating itemized CSV with GST, discounts, F&B, refunds, and lifecycle columns
- [x] Add `"Export CSV"` button and month-synced download in `AdminDashboardPage` / `BookingsTable`

## Phase 23: HMAC-Signed QR, Partial Group Check-In & Scan Audio/Haptics
- [x] Add HMAC SHA-256 QR payload signing & tamper verification (`FORGED_QR`) in `bookings.service.js` & `staff.service.js`
- [x] Support `checkedInSeats` & `'partially_checked_in'` status in `Booking`, `POST /api/staff/scan`, and `QrTicketScanner.jsx`
- [x] Add Web Audio API scan chimes + mobile `navigator.vibrate` feedback in `QrTicketScanner.jsx`

## Phase 24: Frontend Lazy Code-Splitting & Bundle Optimization
- [x] Convert `/admin`, `/staff`, and booking pages in `App.jsx` to `React.lazy` + `Suspense` fallback
- [x] Verify `vite build` eliminates the >500 kB main chunk warning

## Phase 25: Automated Test Suite, Full Verification & Docs Sync
- [x] Build `server/tests/` suite using `node:test` + `node:assert` covering lock rules, promo/F&B/refund math, contiguous seat picker, HMAC QR, partial check-in, venue guards, and monthly analytics
- [x] Run `npm --prefix server test`, `node --check`, and `vite build`, then sync `docs/ARCHITECTURE.md` & `docs/PROGRESS.md`

---

## Enterprise Upgrades Roadmap (`docs/ENTERPRISE_UPGRADES_ROADMAP.md`)

## Phase 26: BMS Wallet & Zero-Fee Instant Refund (Backend + Frontend)
- [x] Add `User.walletBalance`, `WalletTransaction` schema, and `Booking.walletAmountUsed` / `refundDestination`
- [x] Implement `GET /api/bookings/wallet`, atomic Wallet / Split payment in `create-order` & `verify-payment`, and 0%-fee Instant Wallet refund in `POST /api/bookings/:bookingCode/cancel`
- [x] Update `CancelBookingModal`, `CheckoutPage`, and `MyBookingsPage` with Wallet balance, split-pay toggle, and transaction ledger

## Phase 27: Multi-Day Bulk Show Scheduler & Screen Conflict Guard (Backend + Frontend)
- [x] Implement `assertNoScreenConflict` (event duration + turnover buffer) for single & bulk show scheduling and `POST /api/admin/shows/bulk`
- [x] Add Bulk Multi-Day & Time-Slot Scheduler mode + conflict summary UI in `AdminDashboardPage`

## Phase 28: Dynamic Pricing Engine — Early-Bird & "Filling Fast" Surge (Backend + Frontend)
- [x] Extend `Show` schema with opt-in `pricingConfig` and create pure `computeDynamicSeatPrice` engine
- [x] Integrate authoritative dynamic pricing into `getShowSeats`, `createCheckoutOrder`, Admin Show form, and `SeatSelectionPage`

## Phase 29: YouTube Trailer Modal, Seat View Quality Tags & Shareable Pass
- [x] Add `Event.trailerUrl` (`EventFormModal` + `seed.js`) and safe `TrailerModal` on `EventDetailsPage` / `EventCard`
- [x] Add `getSeatViewQuality` tags to `SeatItem` tooltips and Share Pass / Copy Invite actions on `TicketPage` & `SeatSelectionPage`

## Phase 30: Admin Box Office Charts & Security Audit Trail Log (Backend + Frontend)
- [x] Create `AuditLog` model, record Admin mutations automatically, add `GET /api/admin/audit-logs`, and compute `charts` metrics in `GET /api/admin/bookings`
- [x] Build `AdminAnalyticsCharts` visual dashboard and `"Audit Log"` tab in `AdminDashboardPage`

## Phase 31: Enterprise Regression Tests, Verification & Final Docs Sync
- [x] Expand `server/tests/` (`node:test`) for Wallet, Screen Conflicts, Dynamic Pricing, Seat Quality, and Box Office Charts
- [x] Run `npm --prefix server test`, `node --check`, and `vite build`, then sync `docs/ARCHITECTURE.md` & `docs/PROGRESS.md`

---

## Consumer Engagement & Integration Roadmap (`docs/CONSUMER_ENGAGEMENT_AND_TESTING_ROADMAP.md`)

## Phase 32: BMS Wallet Top-Up & Forgot/Reset Password OTP Flow (Backend + Frontend)
- [x] Extend `User` (`resetOtpHash`, `resetOtpExpiresAt`) and `WalletTransaction.source` (`'topup'`)
- [x] Implement `POST /api/auth/forgot-password`, `POST /api/auth/reset-password`, and `POST /api/bookings/wallet/topup`
- [x] Add Forgot/Reset OTP view in `AuthModal` and Wallet Top-Up UI in `MyBookingsPage`

## Phase 33: Refer & Earn (`₹100` Wallet Credit) & Loyalty Tier System (Backend + Frontend)
- [x] Add `referralCode`, `referredBy`, `referralRewarded`, `loyaltyPoints`, and `loyaltyTier` to `User`
- [x] Credit `₹100` referral bonus to referrer + invitee on first paid booking and update loyalty points/tier
- [x] Add Referral Code signup input in `AuthModal` and Refer & Earn + Loyalty badge card in `MyBookingsPage`

## Phase 34: In-App Notification Bell & "Interested 👍" Event Watchlist (Backend + Frontend)
- [x] Create `Notification` model & endpoints (`/api/notifications`) + `POST /api/events/:id/interested` watchlist toggle
- [x] Persist in-app notifications on booking confirmation, refunds, waitlist alerts, and referral rewards
- [x] Add Notification Bell dropdown in `Navbar` and "Interested 👍" toggle on `EventDetailsPage` & `EventCard`

## Phase 35: Express HTTP Integration & RBAC Test Suite
- [x] Build `server/tests/httpIntegration.test.js` covering JWT `401` auth guards, Admin/Staff/Customer `403` RBAC isolation, `/api/health`, Wallet Top-Up, OTP reset, and Loyalty tier math

## Phase 36: End-to-End Verification & Final Docs Sync
- [x] Run `npm --prefix server test`, `node --check`, and `vite build`, then sync `docs/ARCHITECTURE.md` & `docs/PROGRESS.md`

---

## Production Reliability Roadmap (`docs/PRODUCTION_RELIABILITY_ROADMAP.md`)

## Phase 37: Verified Razorpay Webhook, Session Security (`tokenVersion`) & `.ics` Pass
- [x] Capture `req.rawBody` in `app.js` and implement HMAC-verified `POST /api/bookings/webhook/razorpay` for idempotent `payment.captured` recovery
- [x] Add `User.tokenVersion` verification in `verifyJWT`, plus `POST /api/auth/change-password` and `POST /api/auth/logout-all`
- [x] Add Security/Sessions modal in `ProfileMenu` and `"Add to Calendar (.ics)"` pass download on `TicketPage`

## Phase 38: 2-Hour Show Reminder Scheduler & Admin Observability Dashboard
- [x] Add `Booking.reminderSent`, build `reminderJob.js` worker, and dispatch 2-hour pre-show email & in-app alerts
- [x] Build `metrics.js` telemetry tracker & `GET /api/admin/system-health` + `"System Health"` tab in `AdminDashboardPage`

## Phase 39: BMS Gift Cards / E-Vouchers System (Backend + Frontend)
- [x] Create `GiftCard` model & endpoints (`/api/bookings/gift-cards/my`, `/purchase`, `/validate`)
- [x] Integrate Gift Card partial/full balance deduction & cancellation restoration in `bookings.service.js`
- [x] Add Gift Card redemption in `CheckoutPage` and Gift Card buy/wallet panel in `MyBookingsPage`

## Phase 40: Production Reliability & Gift Card Regression Tests (`node:test`)
- [x] Add automated unit & Express integration tests for Webhook HMAC, `tokenVersion` revocation, `.ics` generator, Gift Cards, and Telemetry

## Phase 41: Final Full Verification & Docs Sync
- [x] Run `npm --prefix server test`, `node --check`, and `vite build`, then sync `docs/ARCHITECTURE.md` & `docs/PROGRESS.md`

---

## Customer Experience, Rescheduling & Pass Roadmap (`docs/CUSTOMER_EXPERIENCE_ROADMAP.md`)

## Phase 42: Venue Amenities, Event Cast/Crew & Live Show Occupancy Indicators
- [x] Add `Venue.amenities`, `Event.censorRating` & `castCrew`, and per-show occupancy thresholds (`available`, `filling_fast`, `almost_full`, `sold_out`)
- [x] Update Admin `EventFormModal` & `SeatLayoutBuilder`, plus `EventDetailsPage` amenity filters, Cast/Crew cards, and live colored showtime pills

## Phase 43: Showtime Reschedule / Ticket Exchange (`Swap Showtime & Seats`)
- [x] Implement `POST /api/bookings/:bookingCode/reschedule` (`>= 2h` guard, atomic seat swap, waitlist alert, fare diff wallet/pay settlement & new QR)
- [x] Add `RescheduleModal` flow on `MyBookingsPage` and `TicketPage`

## Phase 44: BMS Superstar / Monthly Pass Subscription
- [x] Add `User.bmsPass`, `/api/bookings/pass` & `/api/bookings/pass/purchase` (`0%` convenience fee waiver quota)
- [x] Integrate Superstar Pass waiver into `bookings.service.js`, `CheckoutPage`, and `MyBookingsPage`

## Phase 45: Group Split-Pay & Individual Friend Seat M-Tickets
- [x] Create `SplitSession` model & endpoints (`/api/bookings/split/initiate`, `/:splitCode`, `/:splitCode/pay`) + friend pass route
- [x] Add Split-Pay initiation in `CheckoutPage` and shareable `/split/:splitCode` & `/friend-pass/:bookingCode/:seatId` pages

## Phase 46: Itemized GST Tax Invoice & 2-Factor Login Alerts
- [x] Create `taxInvoice.js` helper and printable GST Tax Invoice (`CGST 9% + SGST 9%`) view on `TicketPage`
- [x] Add optional Email OTP 2FA (`User.twoFactorEnabled`) & Login Alert emails in `auth.service.js`, `SecurityModal`, and `AuthModal`

## Phase 47: Customer Experience Regression Tests (`node:test`)
- [x] Add automated unit & integration tests for Occupancy thresholds, Reschedule rules, BMS Pass waivers, Split-Pay math, GST breakdown & 2FA guards

## Phase 48: Final Full Verification & Documentation Sync
- [x] Run `npm --prefix server test`, `node --check`, and `vite build`, then sync `docs/ARCHITECTURE.md` & `docs/PROGRESS.md`

---

## Operations Resilience, B2B & Personalization Roadmap (`docs/OPERATIONS_ENTERPRISE_ROADMAP.md`)

## Phase 49: Customer Support Desk & Admin Goodwill Wallet Adjustments
- [x] Create `SupportTicket` model, customer endpoints (`/api/support/my`, `/api/support`), and Admin resolution endpoint with `admin_adjustment` BMS Wallet credit
- [x] Build Customer support issue drawer on `MyBookingsPage`/`TicketPage` and Admin `SupportDeskPanel` tab

## Phase 50: Offline Gate QR Manifest & Auto-Sync for Staff
- [x] Implement `GET /api/staff/manifest/:showId` and idempotent `POST /api/staff/sync-offline` batch merge endpoint
- [x] Add browser manifest cache, offline QR fallback queue, and auto-sync in `StaffDashboardPage` & `QrTicketScanner`

## Phase 51: B2B Corporate GSTIN Invoicing & Bulk Group Requests (`> 6` Seats)
- [x] Extend `Booking` (`customerGstin`, `companyName`) with GSTIN validation + create `CorporateRequest` endpoints
- [x] Add optional GSTIN fields in `CheckoutPage`/`GstInvoiceModal` and bulk request modal on `SeatSelectionPage` + Admin approval UI

## Phase 52: Favorite Venues (`Follow Cinema`) & Personalized `"Recommended For You"` Feed
- [x] Add `User.favoriteVenues`, `POST /api/events/venues/:venueId/follow`, `GET /api/events/recommended` & new-show alerts for followers
- [x] Add Follow Cinema chip in `EventDetailsPage` and `"Recommended For You"` carousel on `HomePage`

## Phase 53: Enterprise Operations & Personalization Regression Tests (`node:test`)
- [x] Add unit & integration tests for Support goodwill credit, Offline manifest/sync, GSTIN & bulk bounds, and Recommendation scoring

## Phase 54: Final Full Verification & Documentation Sync
- [x] Run `npm --prefix server test`, `node --check`, and `vite build`, then sync `docs/ARCHITECTURE.md` & `docs/PROGRESS.md`

---

## Next-Gen Ticketing, Formats, GA Zones & F&B Concessions Roadmap (`docs/NEXT_GEN_TICKETING_ROADMAP.md`)

## Phase 55: Checkout Idempotency Guard, Anti-Scalper Lock Cap & Orphan Order Sweeper
- [x] Implement Redis/memory `requireIdempotency` middleware on checkout, wallet top-up, and gift card purchase routes
- [x] Enforce `MAX_ACTIVE_LOCKS_PER_USER = 10` across active shows and schedule orphan `pending` order cleanup
- [x] Send stable `X-Idempotency-Key` headers from `CheckoutPage.jsx` & `bookingsApi.js`

## Phase 56: Per-Show Language & Format Selector (`IMAX`, `4DX`, `2D/3D`) + Coming Soon Alerts
- [x] Extend `Show` (`language`, `format`) and `Event` (`releaseStatus`, `releaseDate`, `releaseSubscribers`) with release notification triggers
- [x] Update Admin `EventFormModal` / Show scheduler and build Language & Format selector + Coming Soon `"Notify Me"` UI on `EventDetailsPage` & `HomePage`

## Phase 57: Secure P2P Ticket Transfer & Sold-Out Face-Value Resale Pool
- [x] Add `qrNonce` rotation + `POST /api/bookings/:bookingCode/transfer` and face-value Resale pool endpoints for sold-out shows
- [x] Add `"Transfer Ticket"`, `"List at Face Value"`, and sold-out resale claim UI in `MyBookingsPage`, `TicketPage`, and `SeatSelectionPage`

## Phase 58: General Admission & Standing Zones (Concerts, Standup & Sports)
- [x] Add `seatingMode: 'general_admission'` zone capacity schemas, atomic zone locking, and headcount-aware Staff QR check-in
- [x] Build Admin GA Zone configurator, customer Zone Quantity Picker in `SeatSelectionPage`, and headcount progress in `QrTicketScanner`

## Phase 59: Post-Booking F&B Concession Orders & Staff Kitchen Fulfillment Queue
- [x] Create `ConcessionOrder` schema, customer post-booking snack endpoints, and venue-scoped Staff kitchen fulfillment APIs
- [x] Add `"Order Snacks & Combos"` modal on `TicketPage` / `MyBookingsPage` and `"Concession Queue"` tab in `StaffDashboardPage`

## Phase 60: Next-Gen Ticketing Regression Tests (`node:test`)
- [x] Add automated unit & Express HTTP tests covering Idempotency guard, Format/Coming Soon, Ticket Transfer `qrNonce`, GA zones, and Concession queue RBAC

## Phase 61: Final Full Verification & Documentation Sync
- [x] Run `npm --prefix server test`, `node --check`, and `vite build`, then sync `docs/ARCHITECTURE.md` & `docs/PROGRESS.md`
