# Production Reliability, Gift Cards & Observability Roadmap (Phases 37–41)

> **Scope:** Adding **4 real-world production capabilities** (Verified Razorpay Webhook & Recovery, Global Session Revocation via `tokenVersion` + `.ics` Calendar Pass, Automated 2h Show Reminder Worker + Admin Observability Metrics, and Partial-Balance BMS Gift Cards / E-Vouchers) seamlessly onto **Phases 0–36**.

---

## 1. Phase Breakdown

### Phase 37: Verified Razorpay Webhook, Session Security (`tokenVersion`) & `.ics` Pass
- **Webhook (`POST /api/bookings/webhook/razorpay`):**
  - Preserve `req.rawBody` via `express.json({ verify })` in `app.js`.
  - Verify `x-razorpay-signature` header via constant-time HMAC SHA-256 against `RAZORPAY_WEBHOOK_SECRET || RAZORPAY_KEY_SECRET`.
  - Handle `payment.captured` idempotently (confirming dropped-connection orders cleanly -> `booked` seats + HMAC QR + Email + Notification).
- **Session Revocation (`tokenVersion`):**
  - Add `User.tokenVersion` (`Number`, default `0`), include `ver` in JWT payload, and enforce `decoded.ver === user.tokenVersion` inside `verifyJWT`.
  - Increment `tokenVersion` automatically on `resetPasswordWithOtp`, `POST /api/auth/change-password`, and `POST /api/auth/logout-all` ("Sign Out All Devices").
- **Frontend:** `"Account Security"` modal (`Change Password` + `Sign Out All Devices`) via `ProfileMenu.jsx`, and `"Add to Calendar (.ics)"` download button on `TicketPage.jsx`.

### Phase 38: 2-Hour Show Reminder Scheduler & Admin Observability Dashboard
- **Reminder Worker (`server/src/jobs/reminderJob.js`):**
  - Add `Booking.reminderSent` (`Boolean`, default `false`).
  - Run periodic check alongside `lockCleanup.js` finding `paid`, `pending` upcoming shows starting within 2 hours, atomically flipping `reminderSent: false -> true`, and dispatching Email + In-App Notification.
- **Observability (`server/src/config/metrics.js` & `GET /api/admin/system-health`):**
  - Track Redis cache Hits/Misses, live MongoDB & Redis `ping()` latency (ms), active Socket.io connected clients/rooms (`io.engine.clientsCount`), and background worker last-run status.
- **Frontend:** Add `"System Health"` tab inside `AdminDashboardPage.jsx`.

### Phase 39: BMS Gift Cards / E-Vouchers System (Backend + Frontend)
- **Schema (`server/src/features/bookings/giftCard.model.js`):**
  - `code` (unique e.g. `BMSGIFT...`), `pinHash`, `initialAmount`, `balanceRemaining`, `purchasedBy`, `recipientEmail`, `recipientName`, `expiresAt`, `isActive`.
  - Extend `Booking` (`giftCardCode`, `giftCardAmountUsed`).
- **APIs:**
  - `GET /api/bookings/gift-cards/my`, `POST /api/bookings/gift-cards/purchase` (`₹250–₹10,000`), `POST /api/bookings/gift-cards/validate`.
  - Support partial/full Gift Card redemption in `createCheckoutOrder` & atomic balance deduction in `verifyPaymentAndConfirmBooking` (restoring `balanceRemaining` if booking is cancelled).
- **Frontend:** Gift Card redemption input in `CheckoutPage.jsx` + `"Gift Cards"` buy/view panel in `MyBookingsPage.jsx`.

### Phase 40: Production Reliability & Gift Card Regression Tests (`node:test`)
- Add tests covering Razorpay webhook HMAC verification, `tokenVersion` stale-JWT `401` enforcement, `.ics` calendar generator, Gift Card balance & PIN validation, and cache telemetry metrics.

### Phase 41: Final Full Verification & Docs Sync
- Run `npm --prefix server test`, `node --check`, and `vite build`, then sync `docs/ARCHITECTURE.md` & `docs/PROGRESS.md`.
