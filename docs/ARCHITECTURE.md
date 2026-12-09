# BookMyShow Clone — System Architecture & Technical Specification

> **Stack:** Pure JavaScript (ES Modules / CommonJS, NO TypeScript) · MERN (`MongoDB`, `Express`, `React`, `Node.js`) · `Socket.io` + `@socket.io/redis-adapter` · `ioredis` · `Nginx` · `Vite` + `Tailwind CSS` + `TanStack Query`  
> **Deployment Targets:** Local Docker Compose (`2 Node instances + Redis + Nginx`) & Render.com (`render.yaml` Blueprint + Free `REDIS_URL`)

---

## 1. Monorepo Folder Structure (Feature-Based)

Both `client/src/features/` and `server/src/features/` are organized by **domain feature** (`auth`, `events`, `bookings`, `admin`) rather than technical file type.

```text
BookMyShow/
├── docs/
│   ├── ARCHITECTURE.md                  # System architecture & contracts
│   └── PROGRESS.md                      # Phase-by-phase build tracker
├── nginx/
│   └── nginx.conf                       # Load balancer (ip_hash + WS upgrade headers)
├── client/                              # React + Vite + Tailwind CSS SPA
│   ├── index.html
│   ├── package.json
│   ├── vite.config.js
│   ├── tailwind.config.js
│   ├── postcss.config.js
│   └── src/
│       ├── main.jsx                     # App bootstrap (QueryClientProvider, Router)
│       ├── App.jsx                      # Top-level route definitions
│       ├── index.css                    # Tailwind directives + BookMyShow CSS tokens
│       ├── app/
│       │   ├── apiClient.js             # Axios/fetch wrapper (withCredentials: true)
│       │   ├── socketClient.js          # Singleton Socket.io-client connector
│       │   └── queryKeys.js             # Centralized TanStack Query keys
│       ├── shared/
│       │   ├── components/
│       │   │   ├── Navbar.jsx           # Sticky #1F2533 header, city picker, search, auth trigger
│       │   │   ├── Footer.jsx
│       │   │   ├── ProtectedRoute.jsx   # Auth & role guard
│       │   │   └── Toast.jsx
│       │   └── utils/
│       │       ├── formatters.js        # Currency (INR), dates, durations
│       │       └── constants.js         # Cities, languages, genres, seat status enums
│       └── features/
│           ├── auth/
│           │   ├── api/authApi.js
│           │   ├── context/AuthContext.jsx
│           │   └── components/
│           │       ├── AuthModal.jsx    # Clean BookMyShow-style Login/Register modal
│           │       └── ProfileMenu.jsx
│           ├── events/
│           │   ├── api/eventsApi.js
│           │   ├── hooks/useEvents.js
│           │   ├── pages/
│           │   │   ├── HomePage.jsx     # City hero carousel, genre carousels, filters
│           │   │   └── EventDetailsPage.jsx # Banner, cast/meta, venue & showtime selector
│           │   └── components/
│           │       ├── EventCard.jsx    # 2:3 aspect-ratio poster, rating badge, tags
│           │       ├── EventCarousel.jsx
│           │       └── EventFilters.jsx # Language, genre, format, city filters
│           ├── bookings/
│           │   ├── api/bookingsApi.js
│           │   ├── hooks/
│           │   │   ├── useSeatSocket.js # Real-time Socket.io seat updates
│           │   │   └── useLockTimer.js  # 5-minute countdown timer
│           │   ├── pages/
│           │   │   ├── SeatSelectionPage.jsx # Theater seat map + sticky checkout bar
│           │   │   ├── CheckoutPage.jsx      # Summary, Razorpay test checkout
│           │   │   └── TicketPage.jsx        # Booking confirmation & QR code ticket
│           │   │   └── MyBookingsPage.jsx    # User booking history
│           │   └── components/
│           │       ├── TheaterScreen.jsx     # Curved SVG "All eyes this way please"
│           │       ├── SeatGrid.jsx          # Row-wise grid (A, B, C...) with aisles
│           │       ├── SeatItem.jsx          # Tooltip + 4 visual states
│           │       ├── SeatLegend.jsx        # Available, Selected, Locked, Booked
│           │       └── CancelBookingModal.jsx # Pre-showtime cancellation & refund preview
│           └── admin/
│               ├── api/adminApi.js
│               ├── pages/
│               │   └── AdminDashboardPage.jsx
│               └── components/
│                   ├── EventFormModal.jsx    # Create/Edit events & venues
│                   ├── SeatLayoutBuilder.jsx # Configure rows, aisles, tiers, pricing
│                   ├── ShowSeatInspectorModal.jsx # Live booked/locked/available seat grid
│                   ├── StaffManagementPanel.jsx # Create/toggle staff & daily scan report
│                   ├── BookingsTable.jsx     # Live bookings & lifecycle filter
│                   └── RevenueStats.jsx      # Monthly realized, cancellable & refund KPIs
│           └── staff/
│               ├── api/staffApi.js
│               ├── pages/
│               │   └── StaffDashboardPage.jsx # Gate scanner, my scans, 7-day schedule
│               └── components/
│                   └── QrTicketScanner.jsx   # Camera + image + manual QR validation
├── server/                              # Node.js + Express + Socket.io API
│   ├── Dockerfile
│   ├── package.json
│   └── src/
│       ├── index.js                     # HTTP + Socket.io server entry & graceful shutdown
│       ├── app.js                       # Express middlewares, CORS, cookies, routes
│       ├── config/
│       │   ├── env.js                   # Validated environment variables
│       │   ├── db.js                    # MongoDB Mongoose connection
│       │   └── redis.js                 # ioredis primary, pub, sub clients (TLS-ready)
│       ├── middlewares/
│       │   ├── errorHandler.js          # Centralized JSON error formatter
│       │   ├── validateRequest.js       # Input validation helper
│       │   └── rateLimiter.js           # Redis-backed sliding/fixed window limiter
│       ├── jobs/
│       │   └── lockCleanup.js           # Periodic sweep releasing expired seat locks
│       └── features/
│           ├── auth/
│           │   ├── auth.model.js        # User schema (bcrypt password hashing)
│           │   ├── auth.controller.js
│           │   ├── auth.service.js
│           │   ├── auth.middleware.js   # verifyJWT (HttpOnly cookie) & requireRole
│           │   └── auth.routes.js
│           ├── events/
│           │   ├── event.model.js       # Event metadata
│           │   ├── venue.model.js       # Venue & auditorium layout templates
│           │   ├── show.model.js        # Showtime + embedded seat inventory array
│           │   ├── events.controller.js
│           │   ├── events.service.js    # Redis cache-aside reads
│           │   └── events.routes.js
│           ├── bookings/
│           │   ├── booking.model.js     # Confirmed/Pending bookings + QR payload
│           │   ├── entryWindow.js       # 30-min pre-show & half-time window + missed sync
│           │   ├── bookings.controller.js
│           │   ├── bookings.service.js  # Atomic findOneAndUpdate seat locking + Razorpay
│           │   ├── bookings.socket.js   # Socket.io room handlers & Redis broadcasts
│           │   └── bookings.routes.js
│           ├── staff/
│           │   ├── staff.controller.js
│           │   ├── staff.service.js     # Atomic QR validation, my-scans, 7-day schedule
│           │   └── staff.routes.js
│           └── admin/
│               ├── admin.controller.js
│               ├── admin.service.js     # Event/Show CRUD, analytics, Redis invalidation
│               └── admin.routes.js
├── docker-compose.yml                   # 2 Node servers + 1 Redis + 1 Nginx LB
├── render.yaml                          # Render Blueprint (Static Site + Web Service)
└── README.md
```

---

## 2. MongoDB Schemas

### 2.1 `User` (`server/src/features/auth/auth.model.js`)
| Field | Type | Notes |
| :--- | :--- | :--- |
| `name` | `String` (required, trimmed) | Full name |
| `email` | `String` (required, unique, lowercase) | Indexed |
| `passwordHash` | `String` (required, `select: false`) | Bcrypt hash (cost 10) |
| `role` | `String` (`'user'` \| `'admin'` \| `'staff'`, default `'user'`) | RBAC enforcement |
| `isActive` | `Boolean` (default `true`) | Admin can deactivate Staff accounts |
| `createdBy` | `ObjectId` (ref `'User'`, default `null`) | Admin who provisioned Staff |
| `assignedVenueId` | `ObjectId` (ref `'Venue'`, default `null`) | Assigned Mall / Theater / Venue for Gate Staff |
| `gateLabel` | `String` (default `'Main Gate'`) | Entry gate / lobby label for Gate Staff |
| `preferredCity` | `String` (default `'Mumbai'`) | Synced with navbar city |
| `timestamps` | `createdAt`, `updatedAt` | Mongoose automatic |

### 2.2 `Event` (`server/src/features/events/event.model.js`)
| Field | Type | Notes |
| :--- | :--- | :--- |
| `title` | `String` (required, text-indexed) | Movie or live event title |
| `slug` | `String` (unique) | URL-friendly identifier |
| `description` | `String` (required) | Synopsis |
| `category` | `String` (`'Movie'` \| `'Concert'` \| `'Comedy'` \| `'Sports'`) | Primary filter |
| `genres` | `[String]` | e.g., `['Action', 'Sci-Fi']` |
| `languages` | `[String]` | e.g., `['Hindi', 'English']` |
| `formats` | `[String]` | e.g., `['2D', 'IMAX 3D']` |
| `durationMinutes` | `Number` | e.g., `148` |
| `releaseDate` | `Date` | Used for sorting |
| `rating` | `Number` (0–10, default `8.5`) | Displayed on 2:3 card badge |
| `votesCount` | `Number` (default `0`) | e.g., `12.4K votes` |
| `posterUrl` | `String` (required) | 2:3 portrait poster |
| `bannerUrl` | `String` | Wide hero/details backdrop |
| `cities` | `[String]` (indexed) | Cities hosting active shows |
| `isFeatured` | `Boolean` (default `false`) | Hero carousel flag |
| `isActive` | `Boolean` (default `true`) | Soft delete / archive |

### 2.3 `Venue` (`server/src/features/events/venue.model.js`)
| Field | Type | Notes |
| :--- | :--- | :--- |
| `name` | `String` (required) | e.g., `PVR ICON: Phoenix Palladium` |
| `city` | `String` (required, indexed) | e.g., `Mumbai`, `Bengaluru` |
| `address` | `String` | Street & locality |
| `screenName` | `String` | e.g., `Audi 1 (IMAX)` |
| `layoutConfig` | `Object` | Template: `rows`, `cols`, `aisles: [Number]`, `tiers: [{ name, rows, price }]` |

### 2.4 `Show` (`server/src/features/events/show.model.js`)
Each `Show` represents a specific screening/performance of an `Event` at a `Venue` and holds the seat inventory subdocuments so **atomic multi-seat updates** happen within a single MongoDB document (`findOneAndUpdate`).

| Field | Type | Notes |
| :--- | :--- | :--- |
| `eventId` | `ObjectId` (ref `'Event'`, indexed) | Parent event |
| `venueId` | `ObjectId` (ref `'Venue'`, indexed) | Host venue |
| `city` | `String` (indexed) | Denormalized for fast city queries |
| `startTime` | `Date` (required, indexed) | Show start timestamp |
| `format` | `String` | e.g., `'IMAX 2D'` |
| `language` | `String` | e.g., `'English'` |
| `seats` | `[SeatSubSchema]` | Embedded seat array (see below) |

**`SeatSubSchema`:**
| Field | Type | Notes |
| :--- | :--- | :--- |
| `seatId` | `String` (required) | e.g., `'A1'`, `'C12'` |
| `row` | `String` | e.g., `'A'` |
| `number` | `Number` | Column number |
| `isAisleAfter` | `Boolean` | UI gap rendering flag |
| `tier` | `String` | e.g., `'Recliner'`, `'Executive'`, `'Normal'` |
| `price` | `Number` (required) | Price in INR |
| `status` | `String` (`'available'` \| `'locked'` \| `'booked'`, default `'available'`) | Seat state |
| `lockedBy` | `ObjectId` (ref `'User'`, default `null`) | Lock owner |
| `lockExpiresAt` | `Date` (default `null`) | `now + 5 minutes` |

> **Atomic 5-Minute Seat Locking Guarantee:**
> Locking seats `[seatIds]` executes a single `Show.findOneAndUpdate` with `arrayFilters`:
> - Filter condition ensures every requested seat is EITHER `status: 'available'` OR (`status: 'locked'` AND `lockExpiresAt < now`) OR (`status: 'locked'` AND `lockedBy: currentUserId`).
> - Update sets `status: 'locked'`, `lockedBy: userId`, `lockExpiresAt: now + 5 * 60 * 1000`.
> - Because MongoDB document writes are atomic, two concurrent requests for the same seat **cannot** both succeed. If any requested seat is already locked (unexpired by another user) or booked, `findOneAndUpdate` returns `null` and the server returns `409 Conflict`.

### 2.5 `Booking` (`server/src/features/bookings/booking.model.js`)
| Field | Type | Notes |
| :--- | :--- | :--- |
| `bookingCode` | `String` (unique) | e.g., `BMS-2026-8F4A2C` |
| `userId` | `ObjectId` (ref `'User'`, indexed) | Ticket holder |
| `showId` | `ObjectId` (ref `'Show'`, indexed) | Associated showtime |
| `eventId` | `ObjectId` (ref `'Event'`) | Snapshot reference |
| `venueId` | `ObjectId` (ref `'Venue'`) | Snapshot reference |
| `seats` | `[{ seatId, tier, price }]` | Booked seats |
| `subtotal` | `Number` | Sum of seat prices |
| `convenienceFee` | `Number` | Platform fee |
| `totalAmount` | `Number` | Final payable amount |
| `paymentStatus` | `String` (`'pending'` \| `'paid'` \| `'failed'` \| `'refunded'`) | Payment lifecycle |
| `razorpayOrderId` | `String` | Razorpay test order ID |
| `razorpayPaymentId` | `String` | Razorpay payment ID |
| `qrCodeDataUrl` | `String` | Base64 PNG generated via `qrcode` |
| `paymentMethod` | `String` (`'upi'` \| `'card'` \| `'netbanking'` \| `'wallet'` \| `'razorpay'`) | Original payment rail |
| `paymentMethodLabel` | `String` | Human-readable source label for refund receipts |
| `cancellationFee` | `Number` | 20% ticket cancellation charge retained |
| `refundAmount` | `Number` | Net INR refunded to original payment method |
| `refundStatus` | `String` (`'none'` \| `'processed'` \| `'failed'`) | Refund lifecycle status |
| `razorpayRefundId` | `String` | Razorpay or simulated refund ID |
| `cancelledAt` | `Date` | Cancellation timestamp |
| `cancellationReason` | `String` | Optional user reason |
| `entryStatus` | `String` (`'pending'` \| `'checked_in'` \| `'missed'`) | Gate scan & missed-show lifecycle |
| `scannedAt` | `Date` | First valid QR scan timestamp |
| `scannedBy` | `ObjectId` (ref `'User'`) | Staff/Admin who validated entry |
| `scannedGateLabel` | `String` | Gate label captured at scan time |
| `scannedVenueName` | `String` | Venue name captured at scan time |
| `timestamps` | `createdAt`, `updatedAt` | Mongoose automatic |

---

## 3. Redis Strategy (`ioredis` + `@socket.io/redis-adapter`)

All Redis connections derive from a single `REDIS_URL` environment variable (`redis://redis:6379` locally in Docker, or `rediss://...` on Upstash / Render Key Value in production with automatic TLS detection when `rediss://` is used).

1. **Socket.io Redis Adapter (`pubClient` + `subClient`):**
   - `io.adapter(createAdapter(pubClient, subClient))` connects all Node.js instances behind Nginx.
   - When a user connected to `server-1` locks or books seat `C4`, `server-1` broadcasts `seat:locked` / `seat:booked` to the `show:<showId>` room. Redis Pub/Sub immediately delivers that broadcast to users connected to `server-2`.
2. **High-Traffic API Caching (`GET /api/events` & `GET /api/events/:id`):**
   - Cache key pattern: `events:list:<city>:<category>:<language>:<genre>:<search>` and `events:detail:<eventId>`.
   - **TTL:** `300` seconds (5 minutes) for event lists; `600` seconds for event details.
   - **Cache Invalidation:** Whenever an Admin creates, updates, or deletes an `Event`, `Venue`, or `Show`, `admin.service.js` scans and deletes `events:*` keys from Redis so stale data is never served.
3. **Seat-Lock TTL Backup & Rate Limiting:**
   - **TTL Shadow Keys:** On seat lock, Redis stores `seatlock:<showId>:<seatId> -> userId` with `EX 300` as a fast lookup/rate-shield and backup indicator alongside MongoDB's authoritative `lockExpiresAt` + periodic cleanup job.
   - **Booking Rate Limiter:** Redis `INCR` + `EXPIRE` sliding/fixed-window middleware protects `/api/bookings/lock`, `/api/bookings/checkout`, and `/api/auth/*` (e.g., max 20 lock attempts per minute per IP/user) across all Node instances.

---

## 4. REST API Endpoints

### Auth (`/api/auth`)
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/register` | Public | Register user, issue `HttpOnly` JWT cookie |
| `POST` | `/api/auth/login` | Public | Authenticate credentials, issue `HttpOnly` JWT cookie |
| `POST` | `/api/auth/logout` | Authenticated | Clear `HttpOnly` JWT cookie |
| `GET` | `/api/auth/me` | Authenticated | Return current authenticated user profile |
| `PATCH` | `/api/auth/city` | Authenticated | Update user's preferred city |

### Events & Shows (`/api/events`)
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/events` | Public (Cached) | List active events filtered by `city`, `category`, `genre`, `language`, `search` |
| `GET` | `/api/events/:id` | Public (Cached) | Get full event details |
| `GET` | `/api/events/:id/shows` | Public | Get grouped venues & showtimes for an event in a given `city` and `date` |
| `GET` | `/api/events/shows/:showId/seats` | Public | Get live seat map (lazily auto-expiring stale locks > 5 min) |

### Bookings (`/api/bookings`)
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/bookings/lock` | Customer (`!admin`, Rate-Limited) | Atomically lock up to 6 seats for 5 minutes; broadcast via Socket.io |
| `POST` | `/api/bookings/unlock` | Customer (`!admin`) | Release user's own locked seats early; broadcast via Socket.io |
| `POST` | `/api/bookings/create-order` | Customer (`!admin`) | Validate active locks & create Razorpay test order (or simulated test order fallback) |
| `POST` | `/api/bookings/verify-payment` | Customer (`!admin`) | Verify payment signature, record payment method, mark seats `booked`, generate QR ticket |
| `POST` | `/api/bookings/:bookingCode/cancel` | Customer (`!admin`, Rate-Limited) | Cancel before `show.startTime`, deduct 20% fee, refund original source, release seats |
| `GET` | `/api/bookings/my` | Customer (`!admin`) | List bookings grouped by lifecycle (`upcoming`, `past`, `cancelled`) |
| `GET` | `/api/bookings/:bookingCode` | User / Admin | Fetch single ticket detail (owner or admin only) |

### Admin (`/api/admin`)
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/admin/events` | Admin | Create event + invalidate Redis `events:*` cache |
| `PUT` | `/api/admin/events/:id` | Admin | Update event + invalidate Redis cache |
| `DELETE` | `/api/admin/events/:id` | Admin | Soft-delete event + invalidate Redis cache |
| `GET` | `/api/admin/venues` | Admin | List venues & saved layout templates |
| `POST` | `/api/admin/venues` | Admin | Create venue with custom seat grid & pricing tiers |
| `GET` | `/api/admin/shows` | Admin | List shows with booked seat counts and `bookedSeatIds` |
| `GET` | `/api/admin/shows/:showId/seats` | Admin | Inspect live show seat grid & booked customer/booking map |
| `POST` | `/api/admin/shows` | Admin | Schedule showtime from venue layout + invalidate event cache |
| `GET` | `/api/admin/bookings?month=YYYY-MM` | Admin | Live bookings + monthly Realized, Cancellable, and Cancelled/Refunded analytics |
| `GET` | `/api/admin/staff` | Admin | List Gate Staff accounts (supports `?venueId=...`) |
| `POST` | `/api/admin/staff` | Admin | Create Gate Staff account bound to `assignedVenueId` |
| `PATCH` | `/api/admin/staff/:id` | Admin | Edit Staff name, transfer `assignedVenueId`, update `gateLabel` & status |
| `PATCH` | `/api/admin/staff/:id/password` | Admin | Reset Gate Staff password |
| `PATCH` | `/api/admin/staff/:id/status` | Admin | Activate or deactivate Staff account |
| `GET` | `/api/admin/staff-scans?date=YYYY-MM-DD` | Admin | Daily per-Staff/Admin scan report & missed-show counts (supports `?venueId=...`) |

### Staff & QR Entry (`/api/staff`)
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/staff/scan` | Staff / Admin | Atomic QR validation enforcing `WRONG_VENUE` guard + `[startTime - 30m, startTime + duration/2]` |
| `GET` | `/api/staff/my-scans?date=YYYY-MM-DD` | Staff / Admin | Personal daily scan count & verified entry log (venue-scoped for Staff) |
| `GET` | `/api/staff/upcoming-7days` | Staff / Admin | Read-only next 7 days booked seat counts (strictly `assignedVenueId` for Staff) |

### System Health (`/api/health`)
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Public | Returns `{ status: 'ok', instanceId, mongo, redis }` for Nginx/Render checks |

---

## 5. Socket.io Real-Time Event Contract

Clients connect to the origin (`/socket.io`) with `withCredentials: true` so the `HttpOnly` JWT cookie is available during handshake authentication when needed.

| Direction | Event Name | Payload | Purpose |
| :--- | :--- | :--- | :--- |
| Client → Server | `show:join` | `{ showId }` | Join room `show:<showId>` for live seat updates |
| Client → Server | `show:leave` | `{ showId }` | Leave room `show:<showId>` on unmount |
| Server → Room | `seat:locked` | `{ showId, seatIds, lockedBy, lockExpiresAt }` | Turn seats amber/yellow pulse for other users |
| Server → Room | `seat:unlocked` | `{ showId, seatIds }` | Return seats to available (outlined green) |
| Server → Room | `seat:booked` | `{ showId, seatIds }` | Permanently disable seats (booked grey) |

---

## 6. Nginx Load Balancer Setup (`nginx/nginx.conf`)

For local multi-instance testing (`docker-compose.yml`), Nginx routes traffic on port `80` across **two Node.js backend containers** (`server-1:5000`, `server-2:5000`):

```nginx
upstream backend_nodes {
    ip_hash;                    # Sticky sessions for Socket.io long-polling handshake
    server server-1:5000;
    server server-2:5000;
}
```

- **Why `ip_hash`?** Socket.io begins with an HTTP long-polling handshake before upgrading to WebSocket; `ip_hash` ensures follow-up polling requests from the same client hit the same Node instance.
- **WebSocket Upgrade Headers:** `/socket.io/` and `/api/` proxy blocks set:
  - `proxy_http_version 1.1;`
  - `proxy_set_header Upgrade $http_upgrade;`
  - `proxy_set_header Connection "upgrade";`
  - `proxy_set_header Host $host;`
  - `proxy_set_header X-Real-IP $remote_addr;`
  - `proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;`

---

## 7. BookMyShow-Inspired UI/UX Design System

| Token | Hex | Usage |
| :--- | :--- | :--- |
| Brand Crimson | `#F84464` | Primary CTAs (`Book Tickets`, `Pay Now`), active badges, brand accents |
| Deep Slate Header | `#1F2533` | Sticky top navigation bar & footer |
| Clean Canvas | `#F5F5F5` | Page background |
| Crisp Card Surface | `#FFFFFF` | Event cards, venue rows, checkout summary cards |
| Dark Text | `#333333` | Primary headings & seat labels |
| Muted Text | `#666666` | Subtitles, metadata, timestamps |
| Available / Selected Green | `#1EA83C` | Outlined green (available seat), filled green (selected seat) |
| Locked Amber | `#F59E0B` | Subtle pulse indicating seat held by another user |
| Booked Grey | `#E5E7EB` | Disabled filled grey seat |

**Key UI Patterns:**
- `2:3` poster cards with bottom dark rating strip (`★ 8.9/10 · 18.2K Votes`) and clean genre/language pills.
- Curved SVG theater screen (`"All eyes this way please"`) anchored above tier-grouped seat rows (`A, B, C...`) with horizontal aisle gaps and hover tooltips (`Seat C8 · ₹320`).
- Sticky bottom checkout bar summarizing selected seat IDs and total price.
