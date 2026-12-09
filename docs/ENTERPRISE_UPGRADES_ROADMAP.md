# Enterprise Upgrades Roadmap (Phases 26–31)

> **Scope:** Adding **all 5 enterprise features** (BMS Wallet & Zero-Fee Instant Refunds, Multi-Day Bulk Show Scheduler with Screen Conflict Guard, Dynamic Pricing Engine, YouTube Trailer Modal + Seat View Quality Tags + Shareable Pass, and Admin Box Office Charts + Audit Log) incrementally while preserving full backward compatibility with **Phases 0–25**.

---

## 1. Phase Breakdown

### Phase 26: BMS Wallet & Zero-Fee Instant Refund (Backend + Frontend)
- **Schemas (`User`, `WalletTransaction`, `Booking`):**
  - `User.walletBalance` (`Number`, `default: 0`, `min: 0`).
  - `WalletTransaction`: `userId`, `type` (`'credit' | 'debit'`), `source` (`'refund_credit' | 'booking_payment'`), `amount`, `balanceAfter`, `bookingCode`, `description`, `createdAt`.
  - `Booking`: `walletAmountUsed` (`Number`, `default: 0`), `refundDestination` (`'original' | 'wallet'`).
- **APIs:**
  - `GET /api/bookings/wallet`: Return user's `walletBalance` & recent wallet ledger.
  - Upgrade `POST /api/bookings/create-order` & `POST /api/bookings/verify-payment`: support `useWallet: true` (full wallet payment or atomic split Wallet + Razorpay remainder).
  - Upgrade `POST /api/bookings/:bookingCode/cancel`: support `refundDestination: 'original' | 'wallet'`:
    - `'original'`: 20% ticket cancellation fee deducted + refund to original payment method.
    - `'wallet'`: **0% cancellation fee** (100% of ticket + snacks credited instantly to `walletBalance`).
- **UI:** `CancelBookingModal.jsx` refund destination selector (`Original Source` vs `Instant BMS Wallet · 0% Fee`), `CheckoutPage.jsx` Wallet balance toggle & split calculation, and Wallet Ledger card in `MyBookingsPage.jsx`.

### Phase 27: Multi-Day Bulk Show Scheduler & Screen Conflict Guard (Backend + Frontend)
- **Conflict Guard (`server/src/features/admin/admin.service.js`):**
  - `assertNoScreenConflict({ venueId, startTime, durationMinutes })`: prevents overlapping shows on the same venue screen within `[startTime, startTime + duration + 20 min turnover buffer]` (applied to both single `scheduleShow` and bulk scheduling).
  - `POST /api/admin/shows/bulk`: accepts `{ eventId, venueId, startDate, endDate, timeSlots: ['10:30', '14:00', ...], format, language }`, schedules all non-conflicting slots cleanly, skips conflicts with clear report, and invalidates Redis `events:*` cache.
- **UI (`AdminDashboardPage.jsx`):** Single vs Bulk 7-Day Schedule mode with preset time-slot chips, date range pickers, and conflict summary banner.

### Phase 28: Dynamic Pricing Engine — Early-Bird & "Filling Fast" Surge (Backend + Frontend)
- **Schema (`Show`):** Optional `pricingConfig` (`enabled`, `earlyBirdDiscountPercent`, `earlyBirdHoursBefore`, `surgeThresholdPercent`, `surgeMultiplierPercent`, `weekendSurgePercent`) — disabled by default so legacy shows remain fixed-price unless enabled by Admin.
- **Backend (`server/src/features/events/pricingEngine.js`):**
  - Pure `computeDynamicSeatPrice({ basePrice, show, occupancyRatio, now })` returning `{ effectivePrice, basePrice, appliedRule, badgeLabel, adjustmentPercent }`.
  - Integrated into `GET /api/events/shows/:showId/seats` and `POST /api/bookings/create-order` (authoritative backend lock->checkout pricing).
- **UI (`SeatSelectionPage.jsx`, `SeatItem.jsx`, `AdminDashboardPage.jsx`):** Admin opt-in toggle when scheduling shows + live `"Early Bird"` / `"Filling Fast"` pricing banner and tooltip price details.

### Phase 29: YouTube Trailer Modal, Seat View Quality Tags & Shareable Pass (Frontend + Schema)
- **Schema (`Event`):** Optional `trailerUrl` (`String`), editable in `EventFormModal.jsx` and seeded in `seed.js`.
- **UI:**
  - `TrailerModal.jsx`: safely parses YouTube URLs (`youtube.com`, `youtu.be`) via strict allowlist into `youtube-nocookie.com/embed/...` modal triggered from `EventDetailsPage.jsx` / `EventCard.jsx`.
  - `getSeatViewQuality({ seat, totalRows, totalCols })` in `seatPicker.js` surfacing `"Sweet Spot Acoustic"`, `"Center Row"`, `"Front Row"`, or `"Aisle Easy-Exit"` inside `SeatItem.jsx` tooltips.
  - Enhanced **"Share M-Ticket / Pass"** & **"Share Seating Link"** actions on `TicketPage.jsx` and `SeatSelectionPage.jsx`.

### Phase 30: Admin Box Office Charts & Security Audit Trail Log (Backend + Frontend)
- **Schema (`AuditLog`):** `actorId`, `actorName`, `actorRole`, `action`, `targetType`, `targetId`, `summary`, `createdAt`.
- **Backend (`admin.service.js`, `admin.controller.js`, `admin.routes.js`):**
  - Automatically log mutations (Event create/update/delete, Show schedule/bulk/cancel, Seat VIP block/unblock, Staff create/transfer/password-reset/status-toggle, Promo/Snack create/update).
  - Enrich `GET /api/admin/bookings?month=YYYY-MM` with `charts` (`dailyRevenueSeries`, `topEvents`, `fbAttachRatePercent`, `promoRedemptionStats`).
  - Add `GET /api/admin/audit-logs`.
- **UI:** Build `AdminAnalyticsCharts.jsx` (pure lightweight responsive charts) and **"Audit Log"** tab in `AdminDashboardPage.jsx`.

### Phase 31: Enterprise Regression Tests, Verification & Final Docs Sync
- Add `node:test` coverage for Wallet payment/0%-fee instant refunds, Screen Conflict detection, Dynamic Pricing rules, Seat View Quality helper, and Box Office chart aggregation.
- Run `npm --prefix server test`, `node --check`, and `npm --prefix client run build`, and sync `docs/ARCHITECTURE.md` & `docs/PROGRESS.md`.
