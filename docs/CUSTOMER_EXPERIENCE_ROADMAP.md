# Customer Experience, Rescheduling & Pass Roadmap (Phases 42–48)

> **Scope:** Adding **5 major BookMyShow customer & security features** (Venue Amenities + Cast/Crew + Live Occupancy Pills, Showtime Reschedule/Exchange, BMS Superstar Pass Subscription, Group Split-Pay + Friend Seat Links, and GST Tax Invoice + Optional 2FA / Login Email Alerts) incrementally onto **Phases 0–41** without breaking existing flows.

---

## 1. Phase Breakdown

### Phase 42: Venue Amenities, Event Cast/Crew & Live Show Occupancy Indicators
- **Models & Service Extensions:**
  - `Venue` (`server/src/features/events/venue.model.js`): add `amenities: [String]` (`'Dolby Atmos'`, `'IMAX Laser'`, `'Wheelchair Accessible'`, `'Recliner Seats'`, `'Food Court'`, `'Valet Parking'`, `'M-Ticket'`).
  - `Event` (`server/src/features/events/event.model.js`): add `censorRating` (`'U' | 'UA' | 'UA 13+' | 'UA 16+' | 'A' | 'S'`, default `'UA'`) and `castCrew` (`[{ name, role }]`).
  - `events.service.js`: attach `amenities` onto grouped venue showtimes, plus per-show `occupancyPercent` and `occupancyStatus` (`'available'`, `'filling_fast'` >=60% booked, `'almost_full'` >=85% booked, `'sold_out'` 0 available).
- **Frontend:**
  - `Admin` `EventFormModal.jsx` & `SeatLayoutBuilder.jsx` allow editing `censorRating`, `castCrew`, and `amenities`.
  - `EventCard.jsx` displays censor rating badge; `EventDetailsPage.jsx` shows Cast & Crew cards, amenity filter chips, and color-coded BookMyShow availability showtime pills.

### Phase 43: Showtime Reschedule / Ticket Exchange (`Swap Showtime & Seats`)
- **Backend (`server/src/features/bookings/`):**
  - Extend `Booking`: `rescheduledCount` (`Number`, default `0`), `rescheduledFrom` (`{ bookingCode, showStartTime, venueName, seats }` audit snapshot).
  - Add `POST /api/bookings/:bookingCode/reschedule`:
    - Guards: owner only, `paymentStatus === 'paid'`, `entryStatus === 'pending'`, upcoming showtime `>= 2 hours` away (`startTime - now >= 2 * 60 * 60 * 1000`), target show belongs to the same `eventId`.
    - Validates & atomically books requested target seats (`Show.findOneAndUpdate`), atomically releases previous seats (`emitSeatUnlocked` + `notifyWaitlistForShow`), calculates fare difference (`newTotal - previousTotal`), credits surplus directly to BMS Wallet or debits shortfall cleanly, regenerates HMAC QR & `qrSignature`, and sends updated confirmation email + notification.
- **Frontend:**
  - Add `RescheduleModal.jsx` triggered from `MyBookingsPage.jsx` and `TicketPage.jsx` allowing users to pick another showtime/venue for the same event, auto-pick or pick seats, preview exact fare difference, and swap instantly.

### Phase 44: BMS Superstar / Monthly Pass Subscription
- **Backend:**
  - Extend `User` (`bmsPass: { isActive, planCode, planName, startedAt, expiresAt, convenienceWaiversRemaining, monthlyPerksUsed }`).
  - Add `GET /api/bookings/pass` & `POST /api/bookings/pass/purchase` (`SUPERSTAR_MONTHLY` ₹299 / 30d / 4 fee waivers, `SUPERSTAR_QUARTERLY` ₹799 / 90d / 12 fee waivers).
  - Integrate `calculateOrderTotals` & `createCheckoutOrder` to automatically set `convenienceFee = 0` (waived by Superstar Pass) and decrement waiver quota atomically upon `verifyPaymentAndConfirmBooking`.
- **Frontend:**
  - Add BMS Superstar Pass card/purchase drawer in `MyBookingsPage.jsx` and live `"Superstar Pass: ₹0 Convenience Fee"` badge in `CheckoutPage.jsx`.

### Phase 45: Group Split-Pay & Individual Friend Seat M-Tickets
- **Backend:**
  - Create `SplitSession` (`server/src/features/bookings/splitSession.model.js`): `splitCode`, `organizerId`, `showId`, `expiresAt`, `status` (`'open' | 'completed' | 'expired'`), `participants: [{ label, seatId, amount, paid, paidBy, paidAt }]`.
  - Endpoints: `POST /api/bookings/split/initiate`, `GET /api/bookings/split/:splitCode`, `POST /api/bookings/split/:splitCode/pay`, plus `GET /api/bookings/:bookingCode/friend-pass/:seatId` (token/seat-scoped read-only pass).
- **Frontend:**
  - `"Split Bill with Friends"` toggle in `CheckoutPage.jsx` + public/auth friendly `/split/:splitCode` & `/friend-pass/:bookingCode/:seatId` view pages.

### Phase 46: Itemized GST Tax Invoice & 2-Factor Login Security Alerts
- **Frontend & Tax Math (`client/src/shared/utils/taxInvoice.js` & `TicketPage.jsx`):**
  - Itemized **GST Tax Invoice (SAC `999654`)** modal/printable PDF view breaking down Base Fare, Convenience Fee (`CGST 9% + SGST 9%`), F&B GST (`5%`), Promo/Gift Card/Wallet splits, and Payment/Refund reference IDs.
- **Backend & Frontend Auth Security:**
  - Extend `User` (`twoFactorEnabled: Boolean` default `false`, `loginOtpHash`, `loginOtpExpiresAt`) + `sendLoginAlertEmail` / `sendLogin2faOtpEmail`.
  - Add `POST /api/auth/2fa/toggle` & `POST /api/auth/login/verify-2fa` integrated cleanly into `SecurityModal.jsx` and `AuthModal.jsx`.

### Phase 47: Customer Experience Regression Tests (`node:test`)
- Automated unit + Express HTTP tests for occupancy threshold helpers, reschedule `>= 2h` & fare-diff math, BMS Superstar `0%` fee waiver math, Split-Pay tally logic, GST invoice calculations, and 2FA OTP / RBAC guards.

### Phase 48: Final Full Verification & Documentation Sync
- Run `npm --prefix server test`, `node --check`, and `npm --prefix client run build`, then sync `docs/ARCHITECTURE.md` & `docs/PROGRESS.md`.
