# Next-Gen Ticketing, Formats, GA Zones & F&B Concessions Roadmap (Phases 55–61)

> **Scope:** Adding **5 major production capabilities** (Checkout Idempotency & Anti-Scalper Lock Quotas, Per-Show Language/Format `IMAX`/`4DX` & Coming Soon Alerts, Secure P2P Ticket Transfer & Face-Value Resale Pool, General Admission Standing Zones for Concerts/Sports, and Post-Booking F&B Concession Orders + Staff Kitchen Queue) cleanly onto **Phases 0–54** without breaking existing code.

---

## 1. Phase Breakdown

### Phase 55: Checkout Idempotency Guard, Multi-Show Anti-Scalper Lock Cap & Orphan Order Sweeper
- **Backend (`server/src/shared/middleware/idempotency.js`, `bookings.service.js`, `bookings.routes.js`):**
  - Redis-backed (with automatic in-memory `Map` fallback) `requireIdempotency` middleware parsing `X-Idempotency-Key` on `POST /api/bookings/create-order`, `POST /api/bookings/verify-payment`, `POST /api/bookings/wallet/topup`, and `POST /api/bookings/gift-cards/purchase`. Replays cached HTTP response on duplicate network retries and rejects concurrent in-flight duplicates (`409`).
  - Anti-scalper quota in `lockSeats`: enforces `MAX_ACTIVE_LOCKS_PER_USER = 10` across all upcoming shows held simultaneously by the same user.
  - Background orphan order sweeper (`cleanupExpiredPendingOrders`) safely expiring stale unpaid `pending` bookings (`> 15 min` old).
- **Frontend (`bookingsApi.js`, `CheckoutPage.jsx`):**
  - Generate stable client-side `idempotencyKey` per checkout order/payment attempt and send via `X-Idempotency-Key` header.

### Phase 56: Per-Show Language & Format Selector (`IMAX`, `4DX`, `2D/3D`) + "Coming Soon" Alerts
- **Backend (`Show`, `Event`, `events.service.js`, `admin.service.js`):**
  - Extend `Show`: `language` (e.g., `'Hindi'`, `'English'`), `format` (`'2D' | '3D' | 'IMAX 2D' | 'IMAX 3D' | '4DX' | 'Dolby Atmos' | 'Live'`).
  - Extend `Event`: `releaseStatus` (`'now_showing' | 'coming_soon'`), `releaseDate`, `releaseSubscribers: [ObjectId]`.
  - Add `POST /api/events/:id/notify-release` (customer toggle) + automatic Email & In-App notification dispatch when an event transitions to `'now_showing'` or gets its first active showtime scheduled.
  - Add `?format=...&releaseStatus=...` filter support on `GET /api/events` and `GET /api/events/:id/shows`.
- **Frontend (`EventFormModal.jsx`, `AdminDashboardPage.jsx`, `EventDetailsPage.jsx`, `HomePage.jsx`):**
  - Admin controls for Event release status + Show Language & Format pickers.
  - BookMyShow-style **Language & Format Filter Bar / Sheet** on `EventDetailsPage.jsx` and `"Coming Soon"` carousel + `"Notify Me"` CTA on `HomePage.jsx` & `EventDetailsPage.jsx`.

### Phase 57: Secure P2P Ticket Transfer & Sold-Out Face-Value Resale Pool
- **Backend (`Booking`, `bookings.service.js`, `bookings.routes.js`):**
  - Extend `Booking`: `qrNonce`, `transferredFromUserId`, `transferredAt`, `resaleStatus` (`'none' | 'listed' | 'sold'`), `resaleListedAt`. Include `qrNonce` inside HMAC QR signing & verification so transferred tickets immediately invalidate prior screenshots (`FORGED_QR`).
  - `POST /api/bookings/:bookingCode/transfer`: Customer-only (`>= 2h` before showtime, `entryStatus === 'pending'`, active confirmed booking) transfers ownership to a registered customer email, rotates `qrNonce`, and sends notifications.
  - `POST /api/bookings/:bookingCode/resale/list`, `POST /api/bookings/:bookingCode/resale/cancel`, and `GET / POST /api/bookings/shows/:showId/resale`: Official face-value resale listing on sold-out shows (zero markup allowed), alerting Waitlist users and paying original owner into BMS Wallet upon claim while issuing a fresh rotated QR to the buyer.
- **Frontend (`MyBookingsPage.jsx`, `TicketPage.jsx`, `SeatSelectionPage.jsx`):**
  - `"Transfer Ticket"` modal (recipient email) & `"List at Face Value"` button on eligible upcoming bookings.
  - `"Official Face-Value Resale Available"` claim card on sold-out `SeatSelectionPage.jsx`.

### Phase 58: General Admission & Standing Zones (Concerts, Standup & Sports)
- **Backend (`Venue`, `Show`, `Booking`, `staff.service.js`):**
  - Extend `Venue` & `Show`: `seatingMode` (`'seated' | 'general_admission'`), `zones: [{ zoneId, name, price, totalCapacity, lockedCount, bookedCount }]`.
  - Extend `Booking`: `gaItems: [{ zoneId, name, quantity, unitPrice }]`, `totalHeadcount`, `checkedInHeadcount`.
  - Atomic Mongo capacity locking & checkout support (`POST /api/bookings/lock-zones`), plus headcount-aware Staff QR check-in (`checkInCount`) in `POST /api/staff/scan`.
- **Frontend (`SeatLayoutBuilder.jsx`, `AdminDashboardPage.jsx`, `SeatSelectionPage.jsx`, `QrTicketScanner.jsx`):**
  - Admin GA Zone builder alongside existing grid builder.
  - Interactive Zone Tier Quantity Picker on `SeatSelectionPage.jsx` when `show.seatingMode === 'general_admission'`, and headcount progress display during Gate QR scan.

### Phase 59: Post-Booking F&B Concession Orders & Staff Kitchen Fulfillment Queue
- **Backend (`ConcessionOrder` model, `concessions.service.js`, `bookings.routes.js`, `staff.routes.js`):**
  - New `ConcessionOrder` ledger: `orderCode`, `bookingId`, `bookingCode`, `showId`, `venueId`, `userId`, `items`, `totalAmount`, `deliveryMode` (`'counter_pickup' | 'in_seat'`), `seatLabel`, `pickupPin`, `status` (`'preparing' | 'ready' | 'delivered' | 'cancelled'`).
  - Customer routes: `POST /api/bookings/:bookingCode/concessions`, `GET /api/bookings/:bookingCode/concessions` (wallet or simulated/Razorpay settlement).
  - Staff/Admin routes: `GET /api/staff/concessions` (strictly scoped to `assignedVenueId` for Staff) & `PATCH /api/staff/concessions/:id/status` sending instant In-App `"Food Ready"` notification when marked `'ready'`.
- **Frontend (`TicketPage.jsx`, `MyBookingsPage.jsx`, `StaffDashboardPage.jsx`):**
  - `"Order Snacks & Combos"` modal on active tickets showing delivery mode, Pickup PIN, and live kitchen status badge.
  - `"Concession Queue"` live prep & handover tab in `StaffDashboardPage.jsx`.

### Phase 60: Next-Gen Ticketing Regression Tests (`node:test`)
- Automated unit & Express HTTP tests in `server/tests/nextGenTicketing.test.js` verifying Idempotency-Key deduplication & multi-show lock quotas, Language/Format filtering & Coming Soon alerts, Ticket Transfer `qrNonce` rotation & resale rules, GA zone capacity & headcount gate check-in, and Concession pickup PIN & Staff venue queue RBAC.

### Phase 61: Final Full Verification & Documentation Sync
- Run `npm --prefix server test`, `node --check`, and `npm --prefix client run build`, then sync `docs/ARCHITECTURE.md` & `docs/PROGRESS.md`.
