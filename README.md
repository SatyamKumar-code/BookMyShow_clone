# BookMyShow Clone — Real-Time Seat & Event Booking Engine

A production-grade, pure JavaScript (**NO TypeScript**) MERN Monorepo implementing real-time theater seat locking, cross-instance Socket.io synchronization via Redis Pub/Sub, Redis-cached event discovery, Nginx sticky load balancing, Razorpay/test checkout, and QR code ticket passes.

---

## Architecture & Highlights

- **Pure JavaScript Feature-Based Monorepo:**
  - `client/` — React 18, Vite, Tailwind CSS, TanStack Query, React Router v7, `socket.io-client`
  - `server/` — Node.js (ESM), Express, Mongoose, Socket.io, `@socket.io/redis-adapter`, `ioredis`, JWT (`HttpOnly` cookies), Razorpay, `qrcode`
  - `nginx/` — Nginx Load Balancer with `ip_hash` sticky sessions and WebSocket `Upgrade` headers across 2 Node instances
  - `docs/` — [ARCHITECTURE.md](./docs/ARCHITECTURE.md) & [PROGRESS.md](./docs/PROGRESS.md)
- **Concurrency & Real-Time Guarantees:**
  - **Atomic 5-Minute Seat Locking:** Single-document MongoDB `Show.findOneAndUpdate` (`$all` + `$elemMatch` + `arrayFilters`) guarantees no two users can lock the same seat concurrently (`409 Conflict` on race).
  - **Cross-Instance Sync:** `@socket.io/redis-adapter` synchronizes `seat:locked`, `seat:unlocked`, and `seat:booked` events across multiple Node instances behind Nginx.
  - **Redis Caching & Rate Limiting:** Cache-aside `GET /api/events` & `GET /api/events/:id` (`X-Cache: HIT | MISS`), automatic `SCAN` + `DEL` (`events:*`) invalidation on Admin edits, and Redis fixed-window rate limiting on `/api/auth/*` and `/api/bookings/*`.
- **BookMyShow Design System:** Brand Crimson (`#F84464`), Deep Slate (`#1F2533`), Clean Canvas (`#F5F5F5`), Available/Selected Green (`#1EA83C`), Curved SVG Theater Screen, `2:3` poster carousels, and 4-state seat legend.

---

## Quick Start (Local Development)

### 1. Configure Environment Variables
Copy `.env.example` to `.env` in the repository root and set your credentials:

```bash
cp .env.example .env
```

Required variables in `.env`:
- `MONGO_URI` — Local MongoDB or MongoDB Atlas standard `mongodb://` / `mongodb+srv://` URI
- `REDIS_URL` — `redis://127.0.0.1:6379` (local) or `rediss://...` (Upstash / Render Key Value)
- `JWT_SECRET` — Strong random secret string
- `CLIENT_URL` — `http://localhost:5173`
- `ADMIN_INVITE_CODE` — Optional secret code for registering Admin accounts via the Auth Modal

### 2. Install Dependencies

```bash
npm run install:all
```

### 3. Seed Demo Data (Optional but Recommended)

```bash
npm --prefix server run seed
```

Creates:
- **Admin:** `admin@bookmyshow.local` / `Admin@123`
- **User:** `user@bookmyshow.local` / `User@123`
- **3 Venues** (`Mumbai`, `Bengaluru`, `Delhi-NCR`), **6 Events**, and upcoming showtimes.

### 4. Run Server & Client

```bash
# Terminal 1 — Backend API + Socket.io (port 5000)
npm run dev:server

# Terminal 2 — Frontend Vite Dev Server (port 5173)
npm run dev:client
```

---

## Multi-Instance Load Balancing Test (Docker + Nginx)

To test **2 Node.js instances (`server-1`, `server-2`) + Redis + Nginx (`ip_hash` + WebSockets)** locally:

```bash
docker compose up --build
```

- Nginx listens on `http://localhost:8080` and distributes `/api/*` and `/socket.io/*` across `server-1` and `server-2`.
- Verify active instance ID via `GET http://localhost:8080/api/health`.
- Update `VITE_API_URL=http://localhost:8080` and `VITE_SOCKET_URL=http://localhost:8080` when testing the frontend through Nginx.

---

## Deploying to Render.com (Free Tier Blueprint)

This repository includes [render.yaml](./render.yaml) to deploy:
1. **`bookmyshow-server`** — Node.js Web Service (`rootDir: server`, health check `/api/health`)
2. **`bookmyshow-client`** — Static Site (`rootDir: client`, SPA rewrite `/* -> /index.html`)

### Setup Steps
1. Create a free MongoDB database on **MongoDB Atlas** and a free Redis instance on **Upstash Redis** or **Render Key Value** (copy the `rediss://...` / `redis://...` URL).
2. In Render Dashboard, choose **New → Blueprint** and connect this repository.
3. Fill in the `sync: false` environment variables:
   - **Backend (`bookmyshow-server`):**
     - `MONGO_URI`
     - `REDIS_URL`
     - `CLIENT_URL` (e.g., `https://bookmyshow-client.onrender.com`)
     - `ADMIN_INVITE_CODE`
     - `RAZORPAY_KEY_ID` & `RAZORPAY_KEY_SECRET` *(optional — omit to use built-in Test Sandbox Checkout)*
   - **Frontend (`bookmyshow-client`):**
     - `VITE_API_URL` (e.g., `https://bookmyshow-server.onrender.com`)
     - `VITE_SOCKET_URL` (e.g., `https://bookmyshow-server.onrender.com`)
     - `VITE_RAZORPAY_KEY_ID` *(optional)*

---

## Project Structure

```text
BookMyShow/
├── client/src/features/
│   ├── auth/       # AuthModal, ProfileMenu, AuthContext
│   ├── events/     # HomePage, EventDetailsPage, 2:3 EventCard, Carousels, Filters
│   ├── bookings/   # SeatSelectionPage (SVG screen + live Socket.io), CheckoutPage, TicketPage (QR), MyBookingsPage
│   └── admin/      # AdminDashboardPage, EventFormModal, SeatLayoutBuilder, RevenueStats, BookingsTable
├── server/src/features/
│   ├── auth/       # User model, HttpOnly JWT cookies, verifyJWT & requireRole
│   ├── events/     # Event, Venue, Show models, Redis-cached endpoints
│   ├── bookings/   # Atomic findOneAndUpdate locking, Socket.io + Redis Adapter, Razorpay/QR
│   └── admin/      # Admin CRUD, seat grid scheduling, revenue analytics, Redis cache purge
├── nginx/nginx.conf
├── docker-compose.yml
└── render.yaml
```
