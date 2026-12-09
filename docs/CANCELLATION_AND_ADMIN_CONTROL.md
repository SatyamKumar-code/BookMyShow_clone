# Feature Expansion Plan: Ticket Cancellation, Refunds, Past Show History & Admin Control Analytics

> **Goal:** Extend the BookMyShow Clone safely without breaking any existing Phase 0–6 functionality, delivered step-by-step across **Phases 7–10** and tracked in [PROGRESS.md](./PROGRESS.md).

---

## 1. Business Rules & Non-Breaking Guarantees

### 1.1 Ticket Cancellation & Original-Payment Refund Rules
1. **Eligibility Window (Show-Time Guard):**
   - A user can cancel a confirmed (`paymentStatus: 'paid'`) booking **only before the show starts** (`new Date(show.startTime) > new Date()`).
   - Once the show's `startTime` has started or passed (`show.startTime <= now`), cancellation is **blocked** (`400 Bad Request` on backend; `"Show Completed"` badge on frontend) and the booking moves automatically into **Past Show History**.
2. **Cancellation Charge & Refund Calculation:**
   - **Cancellation Fee:** `20%` of ticket `subtotal` (rounded to nearest INR) + non-refundable `convenienceFee`.
   - **Refund Amount:** `Math.max(0, subtotal - cancellationFee)` (transparently displayed in the UI confirmation modal before the user cancels).
   - *(Example: 2 seats × ₹300 = ₹600 subtotal + ₹48 convenience fee = ₹648 paid. Cancellation fee = ₹120 (20% of ₹600). Net Refund = ₹480 back to original payment method; Admin retains ₹120 cancellation charge + ₹48 fee.)*
3. **Refund to Original Payment Method:**
   - During Checkout, the user's selected payment method (`upi`, `card`, `netbanking`, `wallet`) is persisted on `Booking` (`paymentMethod`, `paymentMethodLabel`).
   - **Live Razorpay Mode:** Calls `razorpay.payments.refund(booking.razorpayPaymentId, { amount: refundAmount * 100, notes: { bookingCode, reason } })` — Razorpay automatically credits the original source (UPI ID, card, or bank account).
   - **Test Sandbox Mode:** Records `refundStatus: 'processed'`, `razorpayRefundId: 'rfnd_sim_...'`, and credits back to the recorded `paymentMethodLabel`.
4. **Real-Time Seat Release:**
   - Cancelling a booking atomically resets its seats on the `Show` document (`status: 'available'`, `lockedBy: null`, `lockExpiresAt: null`) and broadcasts `seat:unlocked` via Socket.io + Redis Adapter so any viewer on the seat map sees those seats become available immediately.

### 1.2 Booking History Separation (`MyBookingsPage`)
`GET /api/bookings/my` and `MyBookingsPage` cleanly separate a user's bookings into three tabs:
- **Upcoming Shows:** `paymentStatus === 'paid' && show.startTime > now` → Displays QR Ticket link + `"Cancel & Refund"` button.
- **Past Show History:** `paymentStatus === 'paid' && show.startTime <= now` → Read-only watched/completed history (`"Show Completed"` badge, no cancel option).
- **Cancelled & Refunded:** `paymentStatus === 'refunded'` → Displays cancellation timestamp, fee deducted, net refund amount, refund reference ID, and original payment method.

### 1.3 Admin Control-Only Enforcement & Seat Inspector
- **No Booking for Admins:**
  - Backend: `POST /api/bookings/lock`, `POST /api/bookings/create-order`, and `POST /api/bookings/verify-payment` reject `req.user.role === 'admin'` with `403 Forbidden`.
  - Frontend: Hide `"My Bookings"` in `Navbar`/`ProfileMenu` for admins, and replace the customer checkout bar on `SeatSelectionPage` with an **Admin Read-Only Seat Inspector** banner.
- **Admin Live Seat Inspector (`ShowSeatInspectorModal`):**
  - Every scheduled show in `AdminDashboardPage` gets an `"Inspect Seats"` button opening a live Socket.io-connected auditorium grid showing **exact booked seat IDs** (`Booked: A1, A2, C8`), locked seats, available seats, and live occupancy %.

### 1.4 Admin Monthly Revenue & Cancellation Analytics
`GET /api/admin/bookings?month=YYYY-MM` (defaults to the current month) computes four distinct monthly metrics using the booking's `showId.startTime` and `createdAt`:
1. **Realized Revenue (Show Completed — Non-Cancellable):**
   - `paymentStatus === 'paid'` created in the selected month where `show.startTime <= now`.
   - User **cannot cancel** these anymore; revenue is locked in. Displays INR total, ticket count, and booking count.
2. **Active Bookings (Upcoming — Still Cancellable):**
   - `paymentStatus === 'paid'` created in the selected month where `show.startTime > now`.
   - User **can still cancel** before show start. Displays INR total, ticket count, and booking count.
3. **Cancelled & Refunded (This Month):**
   - `paymentStatus === 'refunded'` cancelled/booked in the selected month.
   - Displays **total cancelled tickets**, **total refund amount issued**, and **total cancellation charges retained**.
4. **Total Net Monthly Earnings:**
   - `Realized Revenue + Active Bookings Revenue + Cancellation Charges Retained + Non-Refundable Fees` (clearly itemized alongside Realized vs Cancellable so admins never confuse pending/cancellable revenue with locked-in revenue).

---

## 2. Schema & API Additions (Backward Compatible)

### 2.1 `Booking` Schema Additions (`server/src/features/bookings/booking.model.js`)
| Field | Type | Default | Purpose |
| :--- | :--- | :--- | :--- |
| `paymentMethod` | `String` (`'upi' \| 'card' \| 'netbanking' \| 'wallet' \| 'razorpay'`) | `'upi'` | Original payment rail |
| `paymentMethodLabel` | `String` | `'UPI'` | Human-readable label shown on refund receipt |
| `cancellationFee` | `Number` | `0` | Cancellation charge retained by platform |
| `refundAmount` | `Number` | `0` | Net INR refunded to original payment method |
| `refundStatus` | `String` (`'none' \| 'processed' \| 'failed'`) | `'none'` | Refund lifecycle state |
| `razorpayRefundId` | `String` | `''` | Razorpay or simulated refund ID |
| `cancelledAt` | `Date` | `null` | Cancellation timestamp |
| `cancellationReason` | `String` | `''` | Optional user reason |

*(All new fields have safe defaults so existing MongoDB `Booking` documents continue working without migration.)*

### 2.2 New & Updated Endpoints
| Method | Endpoint | Access | Change |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/bookings/:bookingCode/cancel` | User (`!admin`) | Cancel before `show.startTime`, charge fee, refund original method, release seats & emit `seat:unlocked` |
| `GET` | `/api/bookings/my` | User | Return `paid` + `refunded` bookings with computed `lifecycleStatus` (`upcoming` \| `past` \| `cancelled`) |
| `POST` | `/api/bookings/lock`, `create-order`, `verify-payment` | User (`!admin`) | Reject `admin` role with `403` |
| `GET` | `/api/admin/bookings?month=YYYY-MM` | Admin | Return monthly `realized`, `cancellable`, `cancelled`, and `netRevenue` breakdown + filterable ledger |

---

## 3. Step-by-Step Delivery Phases
- **Phase 7:** Ticket Cancellation, Refund Engine, Original Payment Tracking & Booking History Tabs (`Upcoming` / `Past Show History` / `Cancelled`).
- **Phase 8:** Admin Control-Only Guards (block Admin booking) + Admin Live Seat Inspector (`ShowSeatInspectorModal` with booked seat list).
- **Phase 9:** Admin Monthly Revenue Breakdown (Realized Non-Cancellable vs Active Cancellable vs Cancelled/Refunded) + Month & Status Filters.
- **Phase 10:** End-to-End Regression Verification & `ARCHITECTURE.md` / `PROGRESS.md` sync.
