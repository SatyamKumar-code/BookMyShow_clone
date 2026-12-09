# Feature Expansion Plan: Venue-Scoped Staff Access, Venue Transfer & Gate Audit Trail

> **Goal:** Scope every Gate Staff account to a specific City & Mall/Theater/Venue (`assignedVenueId` + `gateLabel`), enforce strict venue isolation on both 7-day data visibility and QR ticket scanning, and give Admins full lifecycle management (reassign venue, update gate, reset password, filter scan reports by venue)—delivered across **Phases 15–17** and tracked in [PROGRESS.md](./PROGRESS.md).

---

## 1. Access & Security Rules

### 1.1 Staff Creation & Venue Binding (`POST /api/admin/staff`)
- Creating a Staff account **requires** a valid `assignedVenueId` referencing an existing `Venue` (`name`, `city`, `screenName`, `address`), plus an optional `gateLabel` (e.g., `"Main Gate"`, `"Audi 1 Entry"`, `"VIP Lobby"`).
- `verifyJWT` (`auth.middleware.js`) and `loginUser` / `getUserById` (`auth.service.js`) populate `assignedVenueId` (`_id`, `name`, `city`, `screenName`, `address`) onto `req.user.assignedVenue` so **any venue reassignment by Admin takes effect immediately** on the Staff member's very next API request.

### 1.2 Strict Venue Isolation for Staff
1. **7-Day Booked Schedule (`GET /api/staff/upcoming-7days`):**
   - When `req.user.role === 'staff'`: strictly filters `Show.find({ venueId: req.user.assignedVenueId, startTime: ... })`. Staff **cannot** see shows or booked counts from any other mall, theater, or city.
   - If a Staff user somehow has no `assignedVenueId`, returns an empty schedule with `assignedVenue: null` (never leaks other venues).
   - When `req.user.role === 'admin'`: sees all venues (with optional `?venueId=...` filter).
2. **QR Ticket Validation (`POST /api/staff/scan`):**
   - When `req.user.role === 'staff'`: verifies `booking.venueId._id.toString() === req.user.assignedVenueId`.
   - If the ticket belongs to a different venue/mall/theater, rejects the scan with:
     - `valid: false`
     - `code: 'WRONG_VENUE'`
     - `message: "Wrong Venue: This ticket is for '<ticketVenue>' (<ticketCity>), but your gate access is assigned to '<staffVenue>'."`
   - When `req.user.role === 'admin'`: unrestricted across all venues.
3. **Gate Audit Trail on Scan:**
   - Every valid check-in records `scannedGateLabel` and `scannedVenueName` on `Booking` alongside `scannedAt` and `scannedBy` so even if a Staff member is transferred to another theater later, historical scan logs preserve the exact venue & gate where entry happened.

### 1.3 Production-Ready Admin Staff Management
- **Edit / Transfer Staff (`PATCH /api/admin/staff/:id`):** Reassign `assignedVenueId` (move staff to another Mall/Theater/City), update `gateLabel`, `name`, and `isActive`.
- **Reset Staff Password (`PATCH /api/admin/staff/:id/password`):** Allows Admin to reset forgotten gate-staff passwords cleanly (`minLength: 6`).
- **Venue Filter (`GET /api/admin/staff` & `GET /api/admin/staff-scans?date=YYYY-MM-DD&venueId=...`):** Filter both the Staff Directory and Daily Scan Report by City/Venue.

---

## 2. Schema & API Additions (Backward Compatible)

### 2.1 `User` Schema Additions (`server/src/features/auth/auth.model.js`)
- `assignedVenueId`: `ObjectId` (ref `'Venue'`, default `null`, indexed)
- `gateLabel`: `String` (trimmed, default `'Main Gate'`)

### 2.2 `Booking` Schema Additions (`server/src/features/bookings/booking.model.js`)
- `scannedGateLabel`: `String` (default `''`)
- `scannedVenueName`: `String` (default `''`)

### 2.3 New & Updated Endpoints
| Method | Endpoint | Access | Change |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/admin/staff` | Admin | Requires `assignedVenueId` (+ optional `gateLabel`) |
| `GET` | `/api/admin/staff` | Admin | Populates `assignedVenue`; supports `?venueId=...` |
| `PATCH` | `/api/admin/staff/:id` | Admin | Edit `name`, `assignedVenueId`, `gateLabel`, `isActive` |
| `PATCH` | `/api/admin/staff/:id/password` | Admin | Reset Staff password |
| `GET` | `/api/admin/staff-scans` | Admin | Includes `assignedVenue` per scanner; supports `?venueId=...` |
| `POST` | `/api/staff/scan` | Staff / Admin | Enforces `WRONG_VENUE` guard for `staff`; records `scannedGateLabel` |
| `GET` | `/api/staff/upcoming-7days` | Staff / Admin | Strictly filtered to `assignedVenueId` for `staff`; returns `assignedVenue` |

---

## 3. Step-by-Step Delivery Phases
- **Phase 15:** Venue-scoped `User` & `Booking` schema updates, populated `assignedVenue` on auth, Admin Staff creation with venue binding, and Staff Edit/Transfer & Password Reset APIs.
- **Phase 16:** Strict Staff venue isolation (`WRONG_VENUE` QR scan guard + venue-filtered `upcoming-7days` & `my-scans` + `staff-scans` venue filter).
- **Phase 17:** Admin Staff Creation/Transfer/Password-Reset UI + Venue-aware Staff Portal (`StaffDashboardPage` + `QrTicketScanner` `WRONG_VENUE` alert) + verification & docs sync.
