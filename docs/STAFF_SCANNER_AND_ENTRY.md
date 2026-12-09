# Feature Expansion Plan: Staff Role, QR Ticket Scanner, Entry Window & Missed-Show Tracking

> **Goal:** Add secure one-time QR ticket validation, strict entry time-window enforcement, automatic Missed-Show tracking, a dedicated read-only Staff Scanner portal, and Admin daily scan oversight—delivered step-by-step across **Phases 11–14** and tracked in [PROGRESS.md](./PROGRESS.md).

---

## 1. Role Access Matrix (`user` · `staff` · `admin`)

| Capability | `user` (Customer) | `staff` (Gate Staff) | `admin` (Platform Owner) |
| :--- | :---: | :---: | :---: |
| Self-register via `/api/auth/register` | Yes | **No** (Admin creates) | Invite code only |
| Browse & book tickets (`/api/bookings/lock`, checkout) | Yes | **Blocked (`403`)** | **Blocked (`403`)** |
| Cancel own booking before `show.startTime` | Yes | No | No |
| Scan & validate QR tickets (`POST /api/staff/scan`) | No | **Yes** | **Yes** |
| View own daily scanned ticket count & log | No | **Yes** | **Yes** |
| View next 7 days booked ticket counts (day-wise, read-only) | No | **Yes** | **Yes** |
| Create/Edit/Archive Events, Venues, Shows & Revenue Analytics | No | **No (`403`)** | **Yes** |
| Create/Deactivate Staff accounts & view Staff Daily Scan Report | No | **No (`403`)** | **Yes** |

---

## 2. Ticket Scanning & Time-Window Rules

Given a show with `showStart = new Date(show.startTime)` and `durationMs = (event.durationMinutes || 120) * 60 * 1000`:

1. **Entry Window:**
   - **Window Opens (`scanOpenAt`):** `showStart - 30 minutes`
   - **Window Closes (`halfTimeAt`):** `showStart + (durationMs / 2)` *(show half-time)*
2. **Validation Outcomes (`POST /api/staff/scan`):**
   - **Cancelled (`paymentStatus === 'refunded'`):** Rejected (`INVALID_CANCELLED`) — *"Ticket was cancelled and refunded."*
   - **Already Scanned (`entryStatus === 'checked_in'`):** Rejected (`ALREADY_SCANNED`) — *"Invalid: Ticket already scanned at `<time>` by `<scannerName>`."* (Atomic `Booking.findOneAndUpdate` ensures two simultaneous scans cannot both succeed.)
   - **Before Window (`now < scanOpenAt`):** Rejected (`TOO_EARLY`) — *"Entry not open yet. Scanning opens 30 minutes before showtime (`<scanOpenAt>`)."*
   - **After Half-Time (`now > halfTimeAt`):** Automatically transitions `entryStatus` to `'missed'` and rejects (`MISSED_SHOW`) — *"Entry closed after show half-time. Ticket marked as Missed Show."*
   - **Valid Window (`scanOpenAt <= now <= halfTimeAt` and `entryStatus === 'pending'`):** Atomically updates `entryStatus = 'checked_in'`, `scannedAt = now`, `scannedBy = req.user.id` and returns **`VALID_ENTRY`** with seat numbers, customer name, event, and screen details.
3. **Automatic Missed-Show Transition:**
   - A periodic background sweep (inside `lockCleanup.js` or `missedShowSync.js`) + lazy check on booking reads transitions any `paid` booking whose `entryStatus === 'pending'` and `now > halfTimeAt` to `entryStatus = 'missed'`.
   - **`Missed Show`** status is visible to the **User** (`MyBookingsPage`, `TicketPage`), **Staff** (scanner / scan status), and **Admin** (`BookingsTable`).

---

## 3. Schema & API Additions (Backward Compatible)

### 3.1 `User` Schema Additions (`server/src/features/auth/auth.model.js`)
- `role`: `enum: ['user', 'admin', 'staff']`, default `'user'`
- `isActive`: `Boolean`, default `true` (Admin can deactivate a staff account; `verifyJWT` and `login` reject deactivated accounts)
- `createdBy`: `ObjectId` (ref `'User'`, default `null`)

### 3.2 `Booking` Schema Additions (`server/src/features/bookings/booking.model.js`)
- `entryStatus`: `enum: ['pending', 'checked_in', 'missed']`, default `'pending'`, indexed
- `scannedAt`: `Date`, default `null`
- `scannedBy`: `ObjectId` (ref `'User'`, default `null`, indexed)

### 3.3 New Endpoints
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/admin/staff` | Admin | Create a new Staff account (`name`, `email`, `password`) |
| `GET` | `/api/admin/staff` | Admin | List all Staff accounts with active status |
| `PATCH` | `/api/admin/staff/:id/status` | Admin | Enable or disable a Staff account |
| `GET` | `/api/admin/staff-scans?date=YYYY-MM-DD` | Admin | Daily scan counts per Staff/Admin + total checked-in & missed summary |
| `POST` | `/api/staff/scan` | Staff / Admin | Atomic QR/bookingCode validation enforcing 30-min & half-time window |
| `GET` | `/api/staff/my-scans?date=YYYY-MM-DD` | Staff / Admin | Logged-in staff/admin personal daily scan count & recent scan history |
| `GET` | `/api/staff/upcoming-7days` | Staff / Admin | Next 7 days shows grouped by date with booked ticket counts (read-only, no revenue) |

---

## 4. Step-by-Step Delivery Phases
- **Phase 11:** Staff role (`User`), `Booking` entry fields, Admin Staff CRUD endpoints, Missed-Show sync job & lazy transition.
- **Phase 12:** QR Ticket Scanner API (`POST /api/staff/scan`), 30-min/half-time window validation, `my-scans`, `upcoming-7days`, and Admin daily staff scan report API.
- **Phase 13:** Staff Portal Frontend (`/staff`), camera + manual QR scanner (`html5-qrcode`), personal scan counter, and 7-day booked ticket schedule.
- **Phase 14:** Admin Staff Management & Daily Scan Report UI, Admin integrated scanner, Missed/Checked-In badges across User & Admin views, final verification, and docs sync.
