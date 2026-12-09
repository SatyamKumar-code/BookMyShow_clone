# Production Upgrades Roadmap (Categories 1–4)

> **Goal:** Deliver all 14 production enhancements across Customer Conversion, Multiplex Admin Controls, Gate Staff Security, and Performance/Testing—broken into **Phases 18–25** with zero breaking changes to Phases 0–17, tracked in [PROGRESS.md](./PROGRESS.md).

---

## 1. Feature Specifications by Category

### Category 1 — Customer Experience & Conversion
1. **Promo / Coupon Codes (`PromoCode`):**
   - **Schema (`server/src/features/bookings/promoCode.model.js`):** `code` (unique uppercase), `discountType` (`'percent' | 'flat'`), `discountValue`, `maxDiscount` (for percent caps), `minOrderAmount`, `maxUses`, `usedCount`, `expiresAt`, `isActive`.
   - **Flow:** Admin creates/toggles promo codes (`POST /api/admin/promos`, `GET /api/admin/promos`, `PATCH /api/admin/promos/:id`). Users validate/apply a promo code on `CheckoutPage` (`POST /api/bookings/validate-promo`) and pass `promoCode` to `create-order` (atomically incrementing `usedCount` when payment succeeds).
2. **Snacks & Beverages (F&B) Pre-Order Add-ons (`SnackItem`):**
   - **Schema (`server/src/features/bookings/snackItem.model.js`):** `name`, `category` (`'Popcorn' | 'Beverage' | 'Combo' | 'Snacks'`), `price`, `description`, `imageUrl`, `isAvailable`. (Seeded with 4 multiplex combos + Admin CRUD via `/api/admin/snacks`.)
   - **Flow:** On `CheckoutPage`, users can add F&B combos (`snacks: [{ snackId, name, price, quantity }]`). `snacksTotal` is included in `Booking.totalAmount`, printed on the QR M-Ticket, and shown to Staff on QR scan for counter/gate verification.
   - *(Cancellation rule: Pre-ordered F&B is 100% refundable alongside ticket subtotal minus the 20% ticket cancellation fee.)*
3. **Verified Attendee Reviews & Ratings (`Review`):**
   - **Schema (`server/src/features/events/review.model.js`):** `eventId`, `userId`, `bookingId`, `rating` (1–10), `comment`, unique index `(eventId, userId)`.
   - **Eligibility Guard:** Only users with at least one `Booking` for `eventId` having `entryStatus` in `['checked_in', 'partially_checked_in']` can post/update a review (`POST /api/events/:id/reviews`). Submitting recalculates `Event.rating` and `Event.votesCount`.
4. **"How Many Seats?" Contiguous Seat Picker (`SeatCountModal`):**
   - Opens automatically when entering `SeatSelectionPage` (can be skipped or changed via a `"X Seats"` header pill).
   - Choosing `1–6` seats runs a deterministic contiguous-seat finder (`findBestContiguousSeats`) prioritizing middle rows & center columns without crossing aisle gaps (`isAisleAfter`), pre-selecting them immediately while still letting the user tap any seat manually.
5. **Email M-Ticket & Refund Receipts (`server/src/services/email.service.js`):**
   - Uses `nodemailer` configured via optional `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` env vars.
   - Sends HTML e-ticket (with embedded QR PNG CID/attachment) on booking confirmation, 100% show-cancel notices, user refund receipts, and waitlist alerts. Gracefully skips (logs preview) if SMTP env vars are unset so dev/test never fails.

---

### Category 2 — Multiplex Admin & Revenue Controls
6. **Admin Show Cancellation (`POST /api/admin/shows/:showId/cancel`):**
   - Marks `Show.isCancelled = true` and `Show.cancelReason`.
   - Finds all `paid` bookings for that show, processes **100% full refund** (`totalAmount`, including convenience fee & F&B, `cancellationFee: 0`) via Razorpay/simulated refund, updates `paymentStatus = 'refunded'`, emits `seat:unlocked`, and emails affected users.
   - Cancelled shows are excluded from customer `/api/events/:id/shows` and marked `"Cancelled by Venue"` in Admin/Staff views.
7. **Admin Seat Block / VIP Hold (`PATCH /api/admin/shows/:showId/seats/block`):**
   - Extends `Show.seats[].status` enum to `['available', 'locked', 'booked', 'blocked']`.
   - Inside `ShowSeatInspectorModal`, Admin can click any `available` or `blocked` seat to toggle maintenance/VIP block (`'blocked'` <-> `'available'`), broadcasting `seat:blocked` / `seat:unlocked` over Socket.io + Redis Adapter so customers immediately see blocked seats disabled.
8. **CSV Monthly Revenue & GST Report Export (`GET /api/admin/bookings/export?month=YYYY-MM`):**
   - Generates a downloadable `.csv` ledger (`Content-Disposition: attachment`) containing Booking Code, Date, Customer, Event, Venue, Seats, Ticket Subtotal, F&B Total, Convenience Fee, Promo Discount, CGST/SGST (18% on convenience fee / F&B breakdown), Refunded Amount, Retained Charges, Lifecycle Status, and Entry Status.
9. **Waitlist ("Notify Me") (`Waitlist`):**
   - **Schema (`server/src/features/events/waitlist.model.js`):** `showId`, `userId`, `email`, `seatsWanted`, `status` (`'waiting' | 'notified'`), unique `(showId, userId)`.
   - When a show reaches 0 available seats, `SeatSelectionPage` / `EventDetailsPage` offers `"Join Waitlist (Notify Me)"` (`POST /api/events/shows/:showId/waitlist`).
   - Whenever a user cancels seats on that show (`cancelBooking`), waiting entries are marked `'notified'` and emailed/notified automatically.

---

### Category 3 — Gate Staff & Security Upgrades
10. **HMAC-Signed QR Payloads:**
    - `signQrPayload(payload)` attaches `sig = HMAC-SHA256(QR_SIGNING_SECRET || JWT_SECRET, "${bookingCode}|${showId}|${seats}")` into the QR JSON.
    - `POST /api/staff/scan` verifies `sig` whenever a JSON QR payload is scanned — rejecting forged/tampered QR JSON with `FORGED_QR` — while preserving manual plain `bookingCode` lookup for Staff/Admin convenience.
11. **Partial Group Check-In:**
    - Adds `checkedInSeats: [String]` on `Booking` and `'partially_checked_in'` to `entryStatus` enum (`['pending', 'partially_checked_in', 'checked_in', 'missed']`).
    - When a multi-seat booking (`A1, A2, A3, A4`) is scanned, Staff can check in **all remaining seats** OR select specific arriving seats (e.g., `['A1', 'A2']`). If `checkedInSeats.length < seats.length`, `entryStatus` becomes `'partially_checked_in'` so the remaining friends (`A3, A4`) can still scan in before half-time! Once all seats check in, `entryStatus` becomes `'checked_in'`.
    - *(Cancellation is blocked once `checkedInSeats.length > 0`.)*
12. **Gate Scan Audio & Haptic Feedback (`client/src/features/staff/utils/scanFeedback.js`):**
    - Uses browser Web Audio API (`AudioContext`) for a crisp double-chime on `VALID_ENTRY`, low tone on `TOO_EARLY` / `PARTIAL`, and error buzz + `navigator.vibrate([120, 60, 120])` on rejected scans—zero external audio files required.

---

### Category 4 — Performance & Automated Testing
13. **Lazy Code-Splitting (`React.lazy` + `Suspense`):**
    - Code-split `AdminDashboardPage`, `StaffDashboardPage`, `SeatSelectionPage`, `CheckoutPage`, `TicketPage`, and `MyBookingsPage` in `App.jsx` so `html5-qrcode` (~370 KB) is isolated into the Staff/Admin chunk and customer landing pages load fast without Vite chunk warnings.
14. **Automated Concurrency & Business-Logic Test Suite (`server/tests/`):**
    - Uses Node's built-in `node:test` + `node:assert` (`npm --prefix server test`) covering:
      - Promo code discount calculations & expiry/min-order guards
      - F&B + convenience fee + cancellation fee + 100% admin show-cancel math
      - Contiguous seat auto-picker algorithm (respecting aisle gaps)
      - HMAC QR signing & tamper rejection (`FORGED_QR`)
      - Partial group check-in state transitions (`pending` -> `partially_checked_in` -> `checked_in`)
      - Entry window (`-30m` to half-time), `WRONG_VENUE` guard, and monthly revenue aggregation.

---

## 2. Step-by-Step Delivery Phases (Phases 18–25)
- **Phase 18:** Promo Codes & F&B Snacks Add-ons (Backend models, Admin CRUD, Checkout validation & totals).
- **Phase 19:** Promo & F&B Checkout UI, Contiguous Seat Auto-Picker Modal (`SeatSelectionPage`), & Email M-Ticket/Refund Service (`nodemailer`).
- **Phase 20:** Verified Attendee Reviews & Ratings + Show Waitlist ("Notify Me" on 100% occupancy + auto-notify on cancellation).
- **Phase 21:** Admin Show Cancellation (100% Auto-Refund) & Live Seat Block / VIP Hold (`ShowSeatInspectorModal` + Socket.io).
- **Phase 22:** Admin CSV Monthly Revenue & GST Export (Backend stream + Dashboard Download button).
- **Phase 23:** HMAC-Signed QR Payloads, Partial Group Check-In (`partially_checked_in`), & Gate Scan Audio/Haptic Feedback.
- **Phase 24:** Frontend `React.lazy` Route Code-Splitting (eliminating >500 KB bundle warning).
- **Phase 25:** Automated `node:test` Suite, Full Build/Regression Verification, and `ARCHITECTURE.md` / `PROGRESS.md` Final Sync.
