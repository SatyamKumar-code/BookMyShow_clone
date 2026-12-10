# Operations Resilience, B2B & Personalization Roadmap (Phases 49–54)

> **Scope:** Adding **4 critical production & revenue features** (Customer Support Desk + Admin Goodwill Wallet Adjustments, Offline Gate QR Manifest & Auto-Sync, B2B Corporate GSTIN & Bulk Group Requests `> 6` Seats, and Followed Favorite Cinemas + Personalized Recommendations) cleanly onto **Phases 0–48** without breaking existing code.

---

## 1. Phase Breakdown

### Phase 49: Customer Support Desk & Admin Goodwill Wallet Adjustments
- **Schema (`server/src/features/support/supportTicket.model.js`):**
  - `ticketCode` (`SUP-YYYY-XXXXXX`), `userId`, `bookingCode`, `category` (`'double_debit' | 'seat_issue' | 'qr_problem' | 'cancellation_refund' | 'general'`), `subject`, `description`, `status` (`'open' | 'in_review' | 'resolved' | 'rejected'`), `adminNote`, `goodwillCreditAmount`, `resolvedBy`, `resolvedAt`.
- **APIs:**
  - Customer: `GET /api/support/my`, `POST /api/support` (customer-only, linked optionally to their booking).
  - Admin: `GET /api/admin/support`, `PATCH /api/admin/support/:id/resolve` (updates status, optionally credits BMS Wallet using existing `'admin_adjustment'` `WalletTransaction` source + `AuditLog` + email/in-app alert).
- **Frontend:**
  - Support drawer/section in `MyBookingsPage.jsx` & quick `"Report Issue"` action in `TicketPage.jsx`.
  - `"Support Desk"` tab in `AdminDashboardPage.jsx` (`SupportDeskPanel.jsx`).

### Phase 50: Offline Gate QR Manifest & Auto-Sync for Staff
- **Backend (`server/src/features/staff/`):**
  - `GET /api/staff/manifest/:showId`: Strictly venue-isolated (`assignedVenueId` for Staff); returns lightweight show snapshot + per-booking `bookingCode`, `qrSignature`, `seats`, `checkedInSeats`, `entryStatus`.
  - `POST /api/staff/sync-offline`: Accepts `{ showId, scans: [{ qrPayload, scannedAt, gateLabel }] }`; verifies HMAC QR signatures, venue scope, and half-time entry window per scan idempotently, committing valid offline scans and returning `{ syncedCount, skippedAlreadyCheckedIn, errors }`.
- **Frontend (`staffApi.js`, `QrTicketScanner.jsx`, `StaffDashboardPage.jsx`):**
  - Cache manifest JSON in `localStorage` per show, automatically verify QR signature offline using HMAC/booking code fallback when `navigator.onLine === false` (or network timeout), queue offline check-ins locally, and auto-sync when online or via `"Sync Offline Scans"`.

### Phase 51: B2B Corporate GSTIN Invoicing & Bulk Group Requests (`> 6` Seats)
- **Backend:**
  - Extend `Booking` (`customerGstin`, `companyName`) with pure 15-character Indian GSTIN validator `validateIndianGstin(gstin)`.
  - Create `CorporateRequest` (`server/src/features/bookings/corporateRequest.model.js`) for group sizes `7–40` seats (`POST /api/bookings/corporate-request`, `GET /api/bookings/corporate-request/my`, `GET /api/admin/corporate-requests`, `PATCH /api/admin/corporate-requests/:id`).
- **Frontend:**
  - Optional **Add B2B Company GSTIN** fields in `CheckoutPage.jsx`, printed cleanly on `GstInvoiceModal` inside `TicketPage.jsx`.
  - `"Need 7+ Seats? Corporate Bulk Request"` modal on `SeatSelectionPage.jsx` + Admin review card in `AdminDashboardPage.jsx`.

### Phase 52: Favorite Venues (`Follow Cinema`) & Personalized `"Recommended For You"` Feed
- **Backend (`auth.model.js`, `events.service.js`, `admin.service.js`):**
  - Extend `User`: `favoriteVenues: [ObjectId]`, `favoriteGenres: [String]`.
  - Add `POST /api/events/venues/:venueId/follow` (returns `{ following, favoriteVenues }`) & `GET /api/events/recommended` (pure scoring helper `scoreRecommendedEvents` ranking events by past booked genres + followed venues + ratings).
  - Trigger `"New Show at Your Followed Cinema!"` in-app alert when Admin schedules a show at a followed venue.
- **Frontend:**
  - `"Follow"` toggle chip next to venues on `EventDetailsPage.jsx` and a `"Recommended For You"` carousel on `HomePage.jsx` for logged-in customers.

### Phase 53: Enterprise Operations & Personalization Regression Tests (`node:test`)
- Automated unit & Express HTTP tests covering Support goodwill wallet adjustments, Offline Staff manifest + batch sync idempotency, Indian GSTIN regex & corporate request bounds, and recommendation scoring weights.

### Phase 54: Final Full Verification & Documentation Sync
- Run `npm --prefix server test`, `node --check`, and `npm --prefix client run build`, then sync `docs/ARCHITECTURE.md` & `docs/PROGRESS.md`.
