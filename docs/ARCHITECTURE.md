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
│       │       ├── calendarPass.js      # RFC-compliant .ics calendar pass generator
│       │       ├── taxInvoice.js        # Itemized GST Tax Invoice (SAC 999654) calculator
│       │       ├── formatters.js        # Currency (INR), dates, durations
│       │       └── constants.js         # Cities, languages, genres, amenities, censor ratings
│       └── features/
│           ├── auth/
│           │   ├── api/authApi.js
│           │   ├── context/AuthContext.jsx
│           │   └── components/
│           │       ├── AuthModal.jsx    # Clean BookMyShow-style Login/Register modal
│           │       ├── ProfileMenu.jsx
│           │       └── SecurityModal.jsx # Change Password & Sign Out All Devices
│       │   ├── events/
│       │   │   ├── api/eventsApi.js
│       │   │   ├── hooks/useEvents.js
│       │   │   ├── pages/
│       │   │   │   ├── HomePage.jsx     # City hero carousel, genre carousels, filters
│       │   │   │   └── EventDetailsPage.jsx # Banner, reviews, waitlist & venue showtime pills
│       │   │   └── components/
│       │   │       ├── EventCard.jsx    # 2:3 aspect-ratio poster, rating badge, tags
│       │   │       ├── EventCarousel.jsx
│       │   │       ├── EventFilters.jsx # Language, genre, format, city filters
│       │   │       ├── EventReviewsSection.jsx # Verified attendee 1–10 ratings
│       │   │       └── TrailerModal.jsx # Privacy-safe YouTube trailer modal
│       │   ├── bookings/
│       │   │   ├── api/bookingsApi.js
│       │   │   ├── utils/
│       │   │   │   └── seatPicker.js    # Contiguous best-seat selector (aisle-aware)
│       │   │   ├── hooks/
│       │   │   │   ├── useSeatSocket.js # Real-time Socket.io seat updates
│       │   │   │   └── useLockTimer.js  # 5-minute countdown timer
│       │   │   ├── pages/
│       │   │   │   ├── SeatSelectionPage.jsx # Theater seat map + waitlist + sticky checkout bar
│       │   │   │   ├── CheckoutPage.jsx      # Promos, Gift Cards, Superstar Pass, Split-Pay, Razorpay
│       │   │   │   ├── TicketPage.jsx        # M-Ticket QR, .ics, GST Invoice, Reschedule & Friend Share
│       │   │   │   ├── SplitPayPage.jsx      # Shareable Group Split-Pay live participant page
│       │   │   │   ├── FriendPassPage.jsx    # Token-verified individual seat QR pass
│       │   │   │   └── MyBookingsPage.jsx    # Booking history, Wallet, Gift Cards & Superstar Pass
│       │   │   └── components/
│       │       │   ├── TheaterScreen.jsx     # Curved SVG "All eyes this way please"
│       │       │   ├── SeatGrid.jsx          # Row-wise grid (A, B, C...) with aisles
│       │       │   ├── SeatItem.jsx          # Tooltip + 5 visual states (incl. blocked hold)
│       │       │   ├── SeatLegend.jsx        # Available, Selected, Locked, Booked, Blocked
│       │       │   ├── SeatCountModal.jsx    # "How Many Seats?" quick picker
│       │       │   ├── GiftCardsPanel.jsx    # Purchase ₹250–₹10,000 E-Vouchers & view balances
│       │       │   ├── SuperstarPassPanel.jsx # Monthly/Quarterly 0% fee pass membership
│       │       │   ├── RescheduleModal.jsx   # >=2h pre-showtime show/seat exchange modal
│       │       │   ├── CancelBookingModal.jsx # Pre-showtime cancellation & refund preview
│       │       │   ├── CorporateBulkModal.jsx # B2B corporate bulk seat inquiry modal
│       │       │   ├── TransferTicketModal.jsx # P2P ticket ownership transfer modal
│       │       │   ├── ConcessionOrderModal.jsx # Post-booking F&B pickup/seat delivery modal
│       │       │   └── SupportTicketsPanel.jsx # Customer support ticket submission & tracking
│       │   └── admin/
│       │       ├── api/adminApi.js
│       │       ├── pages/
│       │       │   └── AdminDashboardPage.jsx
│       │       └── components/
│       │           ├── AdminAnalyticsCharts.jsx # Daily revenue, top events, F&B attach rate
│       │           ├── AuditLogPanel.jsx     # Filterable Admin security audit trail
│       │           ├── EventFormModal.jsx    # Create/Edit events & venues
│       │           ├── SeatLayoutBuilder.jsx # Configure rows, aisles, tiers, pricing
│       │           ├── ShowSeatInspectorModal.jsx # Live seat grid & click-to-block VIP holds
│       │           ├── PromosAndSnacksPanel.jsx # Manage promo codes & F&B combo items
│       │           ├── StaffManagementPanel.jsx # Create/transfer staff & daily scan report
│       │           ├── SystemHealthPanel.jsx # Live DB/Redis ping, cache hit rate & jobs monitor
│       │           ├── SupportDeskPanel.jsx  # Admin support desk triage & ticket resolution
│       │           ├── CorporateRequestsPanel.jsx # B2B corporate inquiry review & quotation desk
│       │           ├── BookingsTable.jsx     # Live bookings, lifecycle filters & CSV export
│       │           └── RevenueStats.jsx      # Monthly realized, cancellable & refund KPIs
│       │   └── staff/
│       │       ├── api/staffApi.js
│       │       ├── pages/
│       │       │   └── StaffDashboardPage.jsx # Gate scanner, my scans, 7-day schedule
│       │       └── components/
│       │           └── QrTicketScanner.jsx   # Camera/image QR, partial group check-in & chimes
│       │       └── utils/
│       │           └── offlineGateStore.js   # IndexedDB/localStorage offline manifest & sync queue
│       │   └── notifications/
│       │       └── components/
│       │           └── NotificationBell.jsx  # Unread badge & persistent alerts dropdown
├── server/                              # Node.js + Express + Socket.io API
│   ├── Dockerfile
│   ├── package.json
│   ├── tests/                           # node:test automated unit & integration suites
│   └── src/
│       ├── index.js                     # HTTP + Socket.io server entry & graceful shutdown
│       ├── app.js                       # Express middlewares, CORS, cookies, routes
│       ├── services/
│       │   └── email.service.js         # Nodemailer M-ticket, reminder, gift card, refund & OTP emails
│       ├── config/
│       │   ├── env.js                   # Validated environment variables
│       │   ├── db.js                    # MongoDB Mongoose connection
│       │   ├── metrics.js               # In-process cache hit rate & background worker metrics
│       │   └── redis.js                 # ioredis primary, pub, sub clients (TLS-ready)
│       ├── middlewares/
│       │   ├── errorHandler.js          # Centralized JSON error formatter
│       │   ├── idempotency.js           # Redis/memory X-Idempotency-Key response cache & deduplicator
│       │   └── rateLimiter.js           # Redis-backed sliding/fixed window limiter
│       ├── jobs/
│       │   ├── lockCleanup.js           # Periodic sweep releasing expired seat locks & missed-show sync
│       │   └── reminderJob.js           # 2-hour pre-show email + in-app reminder scheduler
│       └── features/
│           ├── auth/
│           │   ├── auth.model.js        # User schema (bcrypt password hashing)
│           │   ├── auth.controller.js
│           │   ├── auth.service.js
│           │   ├── auth.middleware.js   # verifyJWT (HttpOnly cookie) & requireRole
│           │   └── auth.routes.js
│           ├── events/
│           │   ├── event.model.js       # Event metadata + trailerUrl
│           │   ├── venue.model.js       # Venue & auditorium layout templates
│           │   ├── show.model.js        # Showtime + embedded seat inventory + dynamic pricing flags
│           │   ├── pricingEngine.js     # Early-bird, high-demand surge & weekend pricing rules
│           │   ├── review.model.js      # Verified attendee reviews
│           │   ├── waitlist.model.js    # Sold-out show "Notify Me" subscribers
│           │   ├── events.controller.js
│           │   ├── events.service.js    # Redis cache-aside reads, reviews & waitlist alerts
│           │   └── events.routes.js
│           ├── bookings/
│           │   ├── booking.model.js     # Confirmed/Pending bookings + HMAC QR + Reschedule + Pass/Gift splits
│           │   ├── giftCard.model.js    # Partial-balance BMS E-Vouchers + HMAC PIN hash
│           │   ├── giftCards.service.js # Gift Card issuance, PIN verification & validation
│           │   ├── pass.service.js      # BMS Superstar Monthly/Quarterly Pass plans & waivers
│           │   ├── splitSession.model.js # Group Split-Pay participant share ledger
│           │   ├── splitPay.service.js  # Split-Pay seat allocation & Friend Pass HMAC tokens
│           │   ├── corporateRequest.model.js # B2B corporate bulk inquiry ledger
│           │   ├── corporate.service.js # B2B corporate bulk workflow & quote service
│           │   ├── concessionOrder.model.js # Post-booking F&B concession orders & pickup PINs
│           │   ├── concessions.service.js # Concession catalog validation & staff kitchen queue
│           │   ├── gaZones.js           # General Admission standing zone capacity & pricing engine
│           │   ├── walletTransaction.model.js # Instant BMS Wallet credit/debit ledger
│           │   ├── promoCode.model.js   # Percentage/Flat promo codes
│           │   ├── snackItem.model.js   # Multiplex F&B catalog
│           │   ├── qrSecurity.js        # HMAC SHA-256 QR signing & tamper verification
│           │   ├── entryWindow.js       # 30-min pre-show & half-time window + missed sync
│           │   ├── bookings.controller.js
│           │   ├── bookings.service.js  # Atomic findOneAndUpdate seat locking + Razorpay + webhook
│           │   ├── bookings.socket.js   # Socket.io room handlers & Redis broadcasts
│           │   └── bookings.routes.js
│           ├── staff/
│           │   ├── staff.controller.js
│           │   ├── staff.service.js     # Atomic QR validation, my-scans, 7-day schedule
│           │   └── staff.routes.js
│           ├── notifications/
│           │   ├── notification.model.js # Persistent in-app alert ledger
│           │   └── notifications.routes.js
│           ├── support/
│           │   ├── supportTicket.model.js # Customer support issue ledger
│           │   ├── support.service.js   # Ticket creation, SLA triage & email resolution
│           │   ├── support.controller.js
│           │   └── support.routes.js
│           └── admin/
│               ├── auditLog.model.js    # Security audit trail for sensitive admin mutations
│               ├── admin.controller.js
│               ├── admin.service.js     # Event/Bulk Show CRUD, conflict guard, charts, CSV export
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
| `walletBalance` | `Number` (default `0`, min `0`) | Instant BMS Wallet balance |
| `tokenVersion` | `Number` (default `0`) | Incremented on password change/reset & Sign Out All Devices |
| `twoFactorEnabled` | `Boolean` (default `false`) | Optional Email 6-digit OTP verification on login |
| `loginOtpHash` | `String` (`select: false`) | SHA-256 hash of 6-digit 2FA login OTP |
| `loginOtpExpiresAt` | `Date` (`select: false`) | 10-minute 2FA login OTP expiration |
| `bmsPass` | `Object` | Superstar Pass `{ isActive, planCode, expiresAt, convenienceWaiversRemaining, monthlyPerksUsed }` |
| `resetOtpHash` | `String` (`select: false`) | SHA-256 hash of 6-digit password reset OTP |
| `resetOtpExpiresAt` | `Date` (`select: false`) | 10-minute reset OTP expiration |
| `referralCode` | `String` (unique, sparse) | User's unique invite code (e.g. `BMSAARA9F2A`) |
| `referredBy` | `ObjectId` (ref `'User'`, default `null`) | Inviting friend reference |
| `referralRewarded` | `Boolean` (default `false`) | Ensures ₹100 bonus fires once on 1st booking |
| `loyaltyPoints` | `Number` (default `0`) | 1 pt / ₹20 spent |
| `loyaltyTier` | `String` (`'Silver'` \| `'Gold'` \| `'Platinum'`) | Auto-promoted tier badge |
| `favoriteVenues` | `[ObjectId -> Venue]` | Followed venues receiving new-show alerts |
| `favoriteGenres` | `[String]` | Learned/preferred genres for recommendations |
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
| `censorRating` | `String` (`'U'` \| `'UA'` \| `'UA 13+'` \| `'UA 16+'` \| `'A'` \| `'S'`) | Censor board certificate badge |
| `castCrew` | `[{ name, role }]` | Cast & crew showcase credits |
| `releaseDate` | `Date` | Used for sorting |
| `releaseStatus` | `String` (`'now_showing'` \| `'coming_soon'`) | Enables pre-release Coming Soon waitlist alerts |
| `releaseSubscribersCount` | `Number` (default `0`) | Count of fans waiting for bookings to open |
| `releaseSubscribers` | `[ObjectId]` (`select: false`) | Customers alerted when bookings open |
| `rating` | `Number` (0–10, default `8.5`) | Displayed on 2:3 card badge |
| `votesCount` | `Number` (default `0`) | e.g., `12.4K votes` |
| `posterUrl` | `String` (required) | 2:3 portrait poster |
| `bannerUrl` | `String` | Wide hero/details backdrop |
| `trailerUrl` | `String` | Optional YouTube trailer link |
| `interestedCount` | `Number` (default `0`) | Public watchlist / Interested counter |
| `interestedUsers` | `[ObjectId]` (`select: false`) | Authenticated user watchlist IDs |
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
| `amenities` | `[String]` | e.g., `['Dolby Atmos', 'Wheelchair Accessible', 'Food Court']` |
| `seatingMode` | `String` (`'seated'` \| `'general_admission'`) | Multiplex auditorium grid vs standing concert/arena zones |
| `zones` | `[{ zoneId, name, price, capacity }]` | Standing capacity zone templates for GA venues |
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
| `isCancelled` | `Boolean` (default `false`) | Emergency show cancellation flag |
| `cancelReason` | `String` | Admin cancellation note |
| `cancelledAt` | `Date` | Timestamp of venue cancellation |
| `seatingMode` | `String` (`'seated'` \| `'general_admission'`) | Show inventory mode inherited from venue |
| `zones` | `[{ zoneId, name, price, totalCapacity, bookedCount }]` | Live capacity buckets for GA concerts & sports |
| `gaLocks` | `[{ userId, zoneId, quantity, lockExpiresAt }]` | 5-minute active capacity holds in GA mode |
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
| `status` | `String` (`'available'` \| `'locked'` \| `'booked'` \| `'blocked'`, default `'available'`) | Seat state (`blocked` = VIP/Maintenance hold) |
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
| `seatingMode` | `String` (`'seated'` \| `'general_admission'`) | Booking ticket mode |
| `gaItems` | `[{ zoneId, name, quantity, unitPrice }]` | Booked GA standing zone breakdown |
| `totalHeadcount` | `Number` | Total attendees across seats or GA zones |
| `promoCode` | `String` | Applied uppercase promo code |
| `discountAmount` | `Number` | Promo discount deducted before convenience fee |
| `snacks` | `[{ snackId, name, price, quantity }]` | Pre-ordered F&B combos |
| `snacksTotal` | `Number` | Sum of pre-ordered snacks |
| `subtotal` | `Number` | Sum of seat prices |
| `convenienceFee` | `Number` | Platform fee (`0` when waived via BMS Superstar Pass) |
| `passFeeWaived` | `Boolean` | Whether BMS Superstar Pass waived the convenience fee |
| `passFeeSaved` | `Number` | INR saved via Superstar Pass waiver |
| `totalAmount` | `Number` | Final payable amount |
| `walletAmountUsed` | `Number` | Instant BMS Wallet credit applied at checkout |
| `giftCardCode` | `String` | Applied BMS Gift Card code (uppercase) |
| `giftCardAmountUsed` | `Number` | Gift Card balance applied at checkout (restored on cancel) |
| `customerGstin` | `String` | Optional 15-char B2B GSTIN printed on GST Tax Invoice |
| `companyName` | `String` | Optional corporate entity name for B2B Tax Invoice |
| `paymentStatus` | `String` (`'pending'` \| `'paid'` \| `'failed'` \| `'refunded'`) | Payment lifecycle |
| `razorpayOrderId` | `String` | Razorpay test order ID |
| `razorpayPaymentId` | `String` | Razorpay payment ID |
| `qrCodeDataUrl` | `String` | Base64 PNG generated via `qrcode` |
| `qrSignature` | `String` | HMAC SHA-256 signature binding bookingCode, seats & showTime |
| `qrNonce` | `String` | Rotated cryptographic salt invalidating pre-transfer QR screenshots |
| `transferredFromUserId` / `transferredAt` | `ObjectId` / `Date` | Audit trail for P2P ticket ownership transfers |
| `resaleStatus` / `resalePrice` | `String` / `Number` | Official zero-markup sold-out resale state (`'none'` \| `'listed'` \| `'sold'`) |
| `paymentMethod` | `String` (`'upi'` \| `'card'` \| `'netbanking'` \| `'wallet'` \| `'razorpay'` \| `'gift_card'`) | Original payment rail |
| `paymentMethodLabel` | `String` | Human-readable source label for refund receipts |
| `cancellationFee` | `Number` | 20% ticket cancellation charge retained |
| `refundAmount` | `Number` | Net INR refunded to original payment method |
| `refundStatus` | `String` (`'none'` \| `'processed'` \| `'failed'`) | Refund lifecycle status |
| `razorpayRefundId` | `String` | Razorpay or simulated refund ID |
| `cancelledAt` | `Date` | Cancellation timestamp |
| `cancellationReason` | `String` | Optional user/venue reason |
| `entryStatus` | `String` (`'pending'` \| `'partially_checked_in'` \| `'checked_in'` \| `'missed'`) | Gate scan & missed-show lifecycle |
| `checkedInSeats` | `[String]` | Seat IDs already scanned in (supports partial group entry) |
| `reminderSent` | `Boolean` (default `false`, indexed) | Guards duplicate 2-hour pre-show reminder dispatches |
| `scannedAt` | `Date` | First valid QR scan timestamp |
| `scannedBy` | `ObjectId` (ref `'User'`) | Staff/Admin who validated entry |
| `scannedGateLabel` | `String` | Gate label captured at scan time |
| `scannedVenueName` | `String` | Venue name captured at scan time |
| `rescheduledCount` | `Number` (default `0`) | Count of `>=2h` pre-showtime reschedules |
| `rescheduledFrom` | `Object` | Previous `{ showId, showStartTime, venueName, seats, totalAmount }` snapshot |
| `timestamps` | `createdAt`, `updatedAt` | Mongoose automatic |

### 2.6 `GiftCard` (`server/src/features/bookings/giftCard.model.js`)
| Field | Type | Notes |
| :--- | :--- | :--- |
| `code` | `String` (unique, uppercase) | e.g., `BMSGIFT-A1B2-C3D4` |
| `pinHash` | `String` | Constant-time HMAC SHA-256 hash of 4-digit PIN |
| `initialAmount` | `Number` (`250–10000`) | Issued voucher face value in INR |
| `balanceRemaining` | `Number` (min `0`) | Supports partial multi-booking redemption & cancellation restoration |
| `purchasedBy` | `ObjectId` (ref `'User'`) | Buyer account |
| `recipientEmail` | `String` (lowercase, indexed) | Optional recipient email for notification & auto-listing |
| `recipientName` | `String` | Optional recipient display name |
| `message` | `String` (max `200`) | Gift note |
| `expiresAt` | `Date` (indexed) | 1-year validity timestamp |
| `isActive` | `Boolean` (default `true`) | Voucher enablement flag |

### 2.7 `SplitSession` (`server/src/features/bookings/splitSession.model.js`)
| Field | Type | Notes |
| :--- | :--- | :--- |
| `splitCode` | `String` (unique, uppercase) | e.g., `SPLIT-A1B2C3D4` |
| `organizerId` | `ObjectId` (ref `'User'`) | Member who initiated Split-Pay from locked seats |
| `showId` | `ObjectId` (ref `'Show'`) | Target showtime (lock window extended to 15 min) |
| `participants` | `[{ seatId, tier, label, amount, paid, paidBy, paidByName, paidAt }]` | Atomic per-seat participant shares |
| `totalAmount` | `Number` | Sum of seat fares + convenience fee |
| `status` | `String` (`'open'` \| `'completed'` \| `'expired'`) | Group payment lifecycle |
| `bookingCode` | `String` | Generated `Booking.bookingCode` once all shares settle |

### 2.8 `CorporateRequest`
| Field | Type | Notes |
| :--- | :--- | :--- |
| `userId` | `ObjectId -> User` | Requesting customer |
| `eventId` | `ObjectId -> Event` | Target event for bulk group inquiry |
| `companyName` / `gstin` | `String` | Corporate entity & optional 15-char GSTIN |
| `seatCount` / `preferredTier` | `Number` / `String` | Requested seat volume & category |
| `status` | `String` (`'pending'` \| `'quoted'` \| `'approved'` \| `'rejected'`) | Admin review status |
| `quotedTotal` / `adminNotes` | `Number` / `String` | Admin quote & response details |

### 2.9 `SupportTicket`
| Field | Type | Notes |
| :--- | :--- | :--- |
| `ticketCode` | `String` (Unique) | e.g., `SUP-...` |
| `userId` | `ObjectId -> User` | Customer who raised the issue |
| `bookingCode` | `String` | Optional linked booking code |
| `category` | `String` (`'payment'` \| `'refund'` \| `'qr_entry'` \| `'reschedule'` \| `'other'`) | Issue domain |
| `subject` / `message` | `String` | Customer description |
| `status` | `String` (`'open'` \| `'in_progress'` \| `'resolved'` \| `'closed'`) | Triage lifecycle |
| `adminResolution` / `resolvedAt` | `String` / `Date` | Resolution note & completion timestamp |

### 2.10 `ConcessionOrder` (`server/src/features/bookings/concessionOrder.model.js`)
| Field | Type | Notes |
| :--- | :--- | :--- |
| `orderCode` | `String` (Unique) | e.g., `FNB-2026-...` |
| `bookingId` / `bookingCode` | `ObjectId` / `String` | Linked confirmed booking |
| `showId` / `venueId` / `userId` | `ObjectId` | Venue-scoped kitchen prep & customer owner |
| `items` / `totalAmount` | `[Object]` / `Number` | Authoritative DB-priced snack items |
| `deliveryMode` / `seatLabel` | `String` | `'counter_pickup'` \| `'in_seat'` |
| `pickupPin` | `String` | 4-digit express handover PIN |
| `status` | `String` (`'preparing'` \| `'ready'` \| `'delivered'` \| `'cancelled'`) | Live kitchen queue state |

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
| `POST` | `/api/auth/register` | Public | Register user (supports optional `referralCode`), issue `HttpOnly` JWT cookie |
| `POST` | `/api/auth/login` | Public | Authenticate credentials, issue JWT cookie (or `requiresTwoFactor` OTP challenge) |
| `POST` | `/api/auth/login/verify-2fa` | Public (Rate-Limited) | Verify 6-digit login OTP & issue `HttpOnly` JWT cookie + security alert email |
| `POST` | `/api/auth/2fa/toggle` | Authenticated | Enable or disable optional Email 2-Factor Verification |
| `POST` | `/api/auth/forgot-password` | Public (Rate-Limited) | Generate 6-digit SHA-256 hashed OTP & email reset code |
| `POST` | `/api/auth/reset-password` | Public (Rate-Limited) | Verify 6-digit email OTP, update password & increment `tokenVersion` |
| `POST` | `/api/auth/change-password` | Authenticated | Verify current password, set new password & revoke old sessions (`tokenVersion++`) |
| `POST` | `/api/auth/logout-all` | Authenticated | Increment `tokenVersion` to invalidate all active devices & clear cookie |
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
| `GET` | `/api/events/:id/reviews` | Public | Fetch verified attendee reviews + user eligibility status |
| `POST` | `/api/events/:id/reviews` | Customer (`checked_in` / `partially_checked_in`) | Submit or update verified attendee rating & review |
| `GET` | `/api/events/:id/interested` | Customer (`!admin/staff`) | Check user's Interested watchlist state & count |
| `POST` | `/api/events/:id/interested` | Customer (`!admin/staff`) | Toggle Interested 👍 watchlist & invalidate event cache |
| `GET` | `/api/events/:id/notify-release` | Customer (`!admin/staff`) | Check subscription state for Coming Soon booking-open alerts |
| `POST` | `/api/events/:id/notify-release` | Customer (`!admin/staff`) | Toggle pre-release Coming Soon booking-open alert |
| `POST` | `/api/events/shows/:showId/waitlist` | Customer (`!admin/staff`) | Join sold-out show waitlist for automated seat-opening email alerts |
| `GET` | `/api/events/recommended` | Customer (`!admin/staff`) | Personalized recommendations scored via followed venues, genres & booking history |
| `POST` | `/api/events/venues/:venueId/follow` | Customer (`!admin/staff`) | Toggle venue follow for new-show alerts & recommendation weighting |

### Notifications (`/api/notifications`)
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/notifications` | Authenticated | Fetch last 20 persistent alerts & unread count |
| `PATCH` | `/api/notifications/read-all` | Authenticated | Mark all user notifications read |
| `PATCH` | `/api/notifications/:id/read` | Authenticated | Mark a single notification read |

### Bookings (`/api/bookings`)
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/bookings/webhook/razorpay` | Razorpay S2S (`X-Razorpay-Signature`) | Constant-time HMAC SHA-256 verified idempotent `payment.captured` recovery |
| `POST` | `/api/bookings/lock` | Customer (`!admin`, Rate-Limited) | Atomically lock up to 6 seats (`10` concurrent active cap across shows) for 5m |
| `POST` | `/api/bookings/lock-zones` | Customer (`!admin`, Rate-Limited) | Atomically lock up to 6 General Admission standing passes for 5 minutes |
| `POST` | `/api/bookings/unlock` | Customer (`!admin`) | Release user's own locked seats early; broadcast via Socket.io |
| `GET` | `/api/bookings/snacks` | Customer (`!admin`) | List active F&B combos & snacks catalog |
| `GET` | `/api/bookings/wallet` | Customer (`!admin`) | Fetch BMS Wallet balance, loyalty tier/points, referral code & ledger |
| `POST` | `/api/bookings/wallet/topup` | Customer (`!admin`, Rate-Limited) | Add ₹100–₹10,000 instant credit to BMS Wallet & log transaction |
| `GET` | `/api/bookings/gift-cards/my` | Customer (`!admin`) | List Gift Cards purchased by or emailed to the user |
| `POST` | `/api/bookings/gift-cards/purchase` | Customer (`!admin`, Rate-Limited) | Purchase a ₹250–₹10,000 E-Gift Card with 4-digit PIN |
| `POST` | `/api/bookings/gift-cards/validate` | Customer (`!admin`, Rate-Limited) | Verify Gift Card code + 4-digit PIN and compute redeemable balance |
| `POST` | `/api/bookings/validate-promo` | Customer (`!admin`) | Validate promo code against seat subtotal |
| `POST` | `/api/bookings/create-order` | Customer (`!admin`) | Validate locks, dynamic prices, promo, Gift Card, F&B & Wallet split; create order |
| `POST` | `/api/bookings/verify-payment` | Customer (`!admin`) | Verify payment signature, debit Gift Card & Wallet atomically, mark seats `booked` & sign QR |
| `GET` | `/api/bookings/pass` | Customer (`!admin`) | Fetch BMS Superstar Pass membership status & available plans |
| `POST` | `/api/bookings/pass/purchase` | Customer (`!admin`, Rate-Limited) | Activate/extend Monthly or Quarterly Superstar Pass |
| `POST` | `/api/bookings/split/initiate` | Customer (`!admin`, Rate-Limited) | Lock seats for 15m & create a Group Split-Pay session |
| `GET` | `/api/bookings/split/:splitCode` | Invite-Scoped | View Split-Pay group shares & countdown status |
| `POST` | `/api/bookings/split/:splitCode/pay` | Customer (`!admin`, Rate-Limited) | Pay an individual seat share (auto-confirms booking when complete) |
| `GET` | `/api/bookings/:bookingCode/friend-pass/:seatId` | HMAC Token / Owner | View read-only individual Friend Seat M-Ticket pass |
| `POST` | `/api/bookings/:bookingCode/cancel` | Customer (`!admin`, Rate-Limited) | Cancel before `show.startTime` (restoring Gift Card balance + 20% fee original OR 0% fee Wallet) |
| `POST` | `/api/bookings/:bookingCode/reschedule` | Customer (`!admin`, Rate-Limited) | Swap showtime/seats (`>=2h` before show) with atomic waitlist alert & fare diff settlement |
| `POST` | `/api/bookings/:bookingCode/transfer` | Customer (`!admin`, Rate-Limited) | P2P ticket ownership transfer rotating `qrNonce` (`>=2h` cutoff) |
| `POST` | `/api/bookings/:bookingCode/resale/list` | Customer (`!admin`, Rate-Limited) | List sold-out booking at 100% face value & notify waitlist |
| `POST` | `/api/bookings/:bookingCode/resale/cancel` | Customer (`!admin`, Rate-Limited) | Delist booking from official face-value resale |
| `GET` | `/api/bookings/shows/:showId/resale` | Public | List active face-value resale tickets on a sold-out show |
| `POST` | `/api/bookings/shows/:showId/resale/claim` | Customer (`!admin`, Rate-Limited) | Atomically claim resale ticket (100% seller Wallet payout + rotated buyer QR) |
| `GET` | `/api/bookings/:bookingCode/concessions` | User / Admin | List post-booking concession orders & 4-digit pickup PINs |
| `POST` | `/api/bookings/:bookingCode/concessions` | Customer (`!admin`, Rate-Limited) | Place post-booking F&B counter pickup or in-seat order |
| `GET` | `/api/bookings/corporate-request/my` | Customer (`!admin`) | List authenticated user's B2B corporate bulk inquiries |
| `POST` | `/api/bookings/corporate-request` | Customer (`!admin`, Rate-Limited) | Submit corporate bulk seat & GSTIN quotation request |
| `GET` | `/api/bookings/my` | Customer (`!admin`) | List bookings grouped by lifecycle (`upcoming`, `past`, `cancelled`) |
| `GET` | `/api/bookings/:bookingCode` | User / Admin | Fetch single ticket detail (owner or admin only) |

### Support (`/api/support`)
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/support/my` | Customer (`!admin/staff`) | List authenticated user's support tickets |
| `POST` | `/api/support` | Customer (`!admin/staff`) | Create support ticket linked optionally to `bookingCode` |

### Admin (`/api/admin`)
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/admin/events` | Admin | Create event + invalidate Redis `events:*` cache |
| `PUT` | `/api/admin/events/:id` | Admin | Update event + invalidate Redis cache |
| `DELETE` | `/api/admin/events/:id` | Admin | Soft-delete event + invalidate Redis cache |
| `GET` | `/api/admin/venues` | Admin | List venues & saved layout templates |
| `POST` | `/api/admin/venues` | Admin | Create venue with custom seat grid & pricing tiers |
| `GET` | `/api/admin/shows` | Admin | List shows with booked/blocked seat counts and `bookedSeatIds` |
| `GET` | `/api/admin/shows/:showId/seats` | Admin | Inspect live show seat grid & booked customer/booking map |
| `POST` | `/api/admin/shows/bulk` | Admin | Bulk-schedule recurring showtimes across date ranges with 20m screen conflict guard |
| `POST` | `/api/admin/shows` | Admin | Schedule single showtime with screen conflict guard & optional dynamic pricing |
| `POST` | `/api/admin/shows/:showId/cancel` | Admin | Emergency show cancel: 100% full refund to all paid bookings + emails + release seats |
| `PATCH` | `/api/admin/shows/:showId/seats/block` | Admin | Toggle `'available'` <-> `'blocked'` VIP/Maintenance seats + `seat:blocked` Socket broadcast |
| `GET` | `/api/admin/bookings?month=YYYY-MM` | Admin | Live bookings + monthly analytics + box office chart series |
| `GET` | `/api/admin/bookings/export?month=YYYY-MM` | Admin | Download itemized CSV monthly revenue ledger with 18% GST (CGST/SGST) split |
| `GET` | `/api/admin/audit-logs` | Admin | Filterable security audit trail of Admin actions |
| `POST` | `/api/admin/cache/purge` | Admin | Manually invalidate Redis `events:*` cache keys & log action |
| `GET` | `/api/admin/system-health` | Admin | Live MongoDB/Redis ping latency, cache hit rate, Socket.io counts & worker heartbeats |
| `GET` | `/api/admin/promos` | Admin | List promo codes |
| `POST` | `/api/admin/promos` | Admin | Create promo code |
| `PATCH` | `/api/admin/promos/:id` | Admin | Update / toggle promo code |
| `GET` | `/api/admin/snacks` | Admin | List F&B catalog |
| `POST` | `/api/admin/snacks` | Admin | Create F&B item |
| `PATCH` | `/api/admin/snacks/:id` | Admin | Update / toggle F&B item |
| `GET` | `/api/admin/staff` | Admin | List Gate Staff accounts (supports `?venueId=...`) |
| `POST` | `/api/admin/staff` | Admin | Create Gate Staff account bound to `assignedVenueId` |
| `PATCH` | `/api/admin/staff/:id` | Admin | Edit Staff name, transfer `assignedVenueId`, update `gateLabel` & status |
| `PATCH` | `/api/admin/staff/:id/password` | Admin | Reset Gate Staff password |
| `PATCH` | `/api/admin/staff/:id/status` | Admin | Activate or deactivate Staff account |
| `GET` | `/api/admin/staff-scans?date=YYYY-MM-DD` | Admin | Daily per-Staff/Admin scan report & missed-show counts (supports `?venueId=...`) |
| `GET` | `/api/admin/support` | Admin | List all customer support tickets (supports `?status=...`) |
| `PATCH` | `/api/admin/support/:id/resolve` | Admin | Update support ticket status/resolution & send email notice |
| `GET` | `/api/admin/corporate-requests` | Admin | List corporate bulk requests (supports `?status=...`) |
| `PATCH` | `/api/admin/corporate-requests/:id` | Admin | Update corporate quote status, quoted total & admin notes |

### Staff & QR Entry (`/api/staff`)
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/staff/scan` | Staff / Admin | Atomic QR validation enforcing `WRONG_VENUE` guard + `[startTime - 30m, startTime + duration/2]` |
| `GET` | `/api/staff/manifest/:showId` | Staff / Admin | Download HMAC-signed offline gate QR manifest for a venue-authorized show |
| `POST` | `/api/staff/sync-offline` | Staff / Admin | Batch-sync offline gate scans with idempotent duplicate detection |
| `GET` | `/api/staff/my-scans?date=YYYY-MM-DD` | Staff / Admin | Personal daily scan count & verified entry log (venue-scoped for Staff) |
| `GET` | `/api/staff/upcoming-7days` | Staff / Admin | Read-only next 7 days booked seat counts (strictly `assignedVenueId` for Staff) |
| `GET` | `/api/staff/concessions` | Staff / Admin | Venue-scoped kitchen prep queue of post-booking F&B concession orders |
| `PATCH` | `/api/staff/concessions/:id/status` | Staff / Admin | Transition concession order (`preparing` -> `ready` -> `delivered`) & alert customer |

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
| Server → Room | `seat:blocked` | `{ showId, seatIds }` | Disable seats under Admin VIP/Maintenance Hold |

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
