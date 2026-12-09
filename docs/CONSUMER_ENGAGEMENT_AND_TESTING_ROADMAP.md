# Consumer Engagement, Wallet Top-Up & HTTP Integration Roadmap (Phases 32–36)

> **Scope:** Adding Password Reset OTP + BMS Wallet Top-Up, Refer & Earn (`₹100`) + Loyalty Tiers (`Silver` / `Gold` / `Platinum`), In-App Notification Bell + Event Watchlist ("Interested 👍"), and Express HTTP Integration / RBAC Tests — cleanly integrated on top of **Phases 0–31**.

---

## 1. Phase Breakdown

### Phase 32: BMS Wallet Top-Up & Forgot/Reset Password OTP Flow (Backend + Frontend)
- **Schemas:**
  - `User`: `resetOtpHash` (`String`), `resetOtpExpiresAt` (`Date`).
  - `WalletTransaction.source`: add `'topup'`.
- **APIs:**
  - `POST /api/auth/forgot-password`: generates 6-digit OTP (`crypto.randomInt`), stores SHA-256 hash + 10-min expiry, dispatches email via `email.service.js`.
  - `POST /api/auth/reset-password`: verifies OTP + email & updates hashed password safely.
  - `POST /api/bookings/wallet/topup`: atomic ₹100–₹10,000 Wallet Top-Up + `WalletTransaction` log (`source: 'topup'`).
- **UI:** Forgot/Reset Password OTP view in `AuthModal.jsx`, and **"+ Add Money"** Wallet Top-Up card inside `MyBookingsPage.jsx`.

### Phase 33: Refer & Earn (`₹100` Wallet Credit) & Loyalty Tier System (Backend + Frontend)
- **Schemas (`User`, `WalletTransaction`):**
  - `User`: `referralCode` (unique uppercase, auto-generated), `referredBy` (`ObjectId`), `referralRewarded` (`Boolean`), `loyaltyPoints` (`Number`), `loyaltyTier` (`'Silver' | 'Gold' | 'Platinum'`).
  - `WalletTransaction.source`: add `'referral_bonus'`.
- **Logic:**
  - Optional `referralCode` accepted on `POST /api/auth/register`.
  - On first confirmed paid booking (`verifyPaymentAndConfirmBooking`), atomically credit `₹100` to both referrer and new user (guarded by `referralRewarded: false -> true`) and award loyalty points (`1 pt per ₹20 spent`) updating tier (`Silver < 500 <= Gold < 1500 <= Platinum`).
- **UI:** Optional Referral Code field in `AuthModal.jsx` Sign Up + **Refer & Earn / Loyalty Tier** card inside `MyBookingsPage.jsx`.

### Phase 34: In-App Notification Bell & "Interested 👍" Event Watchlist (Backend + Frontend)
- **Schemas:**
  - `Notification` (`userId`, `type`, `title`, `message`, `link`, `isRead`, `createdAt`).
  - `Event`: `interestedCount` (`Number`), `interestedUsers` (`[ObjectId]`).
- **APIs:**
  - `GET /api/notifications`, `PATCH /api/notifications/:id/read`, `PATCH /api/notifications/read-all`.
  - `POST /api/events/:id/interested` (authenticated customer toggle updating `interestedUsers` & `interestedCount`).
  - Automatic notification persistence on booking confirmation, cancellation/refund, waitlist seat opening, and referral rewards.
- **UI:** Unread count Bell dropdown in `Navbar.jsx` + **"Interested 👍"** toggle & count on `EventDetailsPage.jsx` and `EventCard.jsx`.

### Phase 35: Express HTTP Integration & RBAC Test Suite
- Add zero-socket Express request-injection test suite in `server/tests/httpIntegration.test.js` verifying:
  - Unauthenticated `401` rejections on `/api/bookings/my`, `/api/admin/events`, `/api/staff/scan`, `/api/notifications`.
  - Role isolation `403` guards (Customer blocked from `/api/admin/*` and `/api/staff/*`; Admin & Staff blocked from `/api/bookings/lock`).
  - `/api/health` contract & `404` / error-handler JSON envelope.
  - Pure unit checks for Wallet Top-Up validation, OTP verification logic, Loyalty Tier calculation, and Referral reward math.

### Phase 36: End-to-End Verification & Final Docs Sync
- Run `npm --prefix server test`, `node --check`, and `npm --prefix client run build`.
- Sync `docs/ARCHITECTURE.md` & `docs/PROGRESS.md` marking **Phases 0–36 Complete**.
