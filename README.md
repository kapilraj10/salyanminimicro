# Salyan Mini Micro — Online Ticket Booking

```
salyanminimicro/
├── frontend/   Next.js 16 app (customer site + admin panel)  → http://localhost:3000
├── mobile/     React Native (Expo) customer app — see mobile/README.md
└── backend/    Express 5 + Prisma 7 + PostgreSQL API         → http://localhost:5000/api
```

## Run it

```bash
# 1. Backend
cd backend
cp .env.example .env          # then set DATABASE_URL and a long JWT_SECRET
npm install
npx prisma migrate dev        # creates tables
npm run db:seed               # admin account + sample routes and vehicles
npm run dev

# 2. Frontend (new terminal)
cd frontend
npm install
npm run dev                   # reads NEXT_PUBLIC_API_URL from .env.local
```

Seeded admin login: phone `9800000000`, password `admin12345` (change `ADMIN_PHONE` / `ADMIN_PASSWORD` in `backend/.env` before seeding in production).

## Deploy to a server (PM2)

Production runs both apps with **PM2** behind **Nginx**. Full step-by-step guide:
**[DEPLOYMENT.md](DEPLOYMENT.md)**. In short, on the server:

```bash
cp backend/.env.example backend/.env                                  # fill in production values
cp frontend/.env.production.example frontend/.env.production.local    # set your domain
./deploy.sh                                                           # install, migrate, build, pm2 start/reload
pm2 startup systemd && pm2 save                                       # start on boot
```

| File | Purpose |
| --- | --- |
| `ecosystem.config.js` | PM2 apps: `salyan-api` (port 5000) and `salyan-web` (port 3000) |
| `deploy.sh` | One-command build + deploy / update |
| `deploy/nginx.conf` | Nginx reverse proxy for the site, `/api` and live seat updates |

## What works

| Who      | Page           | What they can do                                                     |
| -------- | -------------- | -------------------------------------------------------------------- |
| Customer | `/register`    | Create an account (name, mobile, optional email, password)           |
| Customer | `/login`       | Log in with mobile number or email                                   |
| Anyone   | `/` → `/search`| Search trips by from / to / date; routes and places come from the DB |
| Customer | `/book?trip=…` | Live seat map (Socket.IO), pick up to 6 seats, confirm booking       |
| Customer | `/my-tickets`  | See bookings with QR ticket code, cancel before departure            |
| Admin    | `/admin/*`     | Dashboard, Bookings, Trips, Routes, Vehicles, Passengers, Staff & Users, Counters, Payments, Reports, Gallery, Settings |
| Anyone   | `/`            | Hero banner, vehicle photos and Gallery come from Admin → Images     |

## API

All responses are `{ success, data }` or `{ success: false, message, errors? }`.
Auth: `Authorization: Bearer <token>` from `/auth/login` or `/auth/register`.

| Method | Path                       | Access          |
| ------ | -------------------------- | --------------- |
| POST   | `/auth/register`           | public          |
| POST   | `/auth/login`              | public          |
| GET    | `/auth/me`                 | logged in       |
| GET    | `/routes`, `/routes/places`| public          |
| GET    | `/routes/all`              | admin, counter  |
| POST/PATCH/DELETE | `/routes[/:id]` | admin           |
| GET    | `/vehicles/public`         | public          |
| GET    | `/vehicles`                | admin, counter  |
| POST/PATCH/DELETE | `/vehicles[/:id]` | admin        |
| GET    | `/trips/search?from&to&date` | public        |
| GET    | `/trips/:id` (with booked seats) | public    |
| GET    | `/trips?date=`             | admin, counter  |
| GET    | `/trips/assigned` (seat maps of a driver's own trips) | driver |
| PUT    | `/trips/:id/seats` (`seatNumbers`, `status`: `AVAILABLE`, `RESERVED`, `PACKED`, `UNAVAILABLE`) | admin |
| POST/PATCH | `/trips[/:id]`         | admin           |
| POST   | `/bookings`                | logged in       |
| GET    | `/bookings/me`             | logged in       |
| GET    | `/bookings?tripId=`        | admin, counter  |
| POST   | `/bookings/:id/cancel`     | owner or staff  |
| GET    | `/tickets/:code`           | public          |
| GET/POST/PATCH | `/users[/:id]`     | admin           |
| GET    | `/bookings?q&date&routeId&status&paymentStatus&page&pageSize` | admin, counter (paginated `{items,total,page,pageSize}`) |
| GET    | `/bookings/:id`            | owner or staff  |
| POST   | `/bookings/:id/payment` (`status`, `method`, `reference`) | admin, counter |
| GET    | `/admin/stats`, `/admin/activity`, `/admin/reports?from&to` | admin |
| GET/POST/PATCH/DELETE | `/counters[/:id]` (`GET /counters` is public) | admin |
| GET    | `/settings`                | public          |
| PUT    | `/settings/:section` (`company`, `contact`, `policies`, `preferences`) | admin |
| GET    | `/images?placement=`       | public (active only) |
| GET    | `/images/all`              | admin           |
| POST/PATCH (multipart `file`) / DELETE | `/images[/:id]` | admin |

### Images

Admin uploads go to the backend, which forwards them to the drive API (`DRIVE_API_URL`, `DRIVE_API_KEY`
in `backend/.env` — the key is never sent to the browser). The database keeps the drive media id and
public URL. Replacing or deleting an image also deletes the old file from the drive.
Placements: `HERO` (first active image is the home banner), `VEHICLE` (title = name, caption =
comma-separated features), `GALLERY`, `OTHER`.

Double booking is prevented by a unique `(tripId, seatNumber)` constraint in the database, so two people
clicking the same seat at once cannot both get it. Dates/times are treated as Nepal time (UTC+05:45).

### Seat layouts

Admins configure seats under Vehicles → Edit → Seat configuration. Each save that changes the layout adds an
immutable version (`SeatLayout`), and every trip points at the version it is sold with. Saving moves upcoming
trips to the new version, except trips where a booked, reserved or packed seat would disappear, be blocked or be
relabelled: those keep their old layout and are listed after saving. `seatCapacity` is calculated from the layout
and excludes the driver, the conductor and blocked seats. Bookings store the permanent seat number; labels only
change what people read. Vehicles without a stored layout use a preset based on their capacity.

`frontend/src/lib/seats.ts` and `mobile/src/lib/seats.ts` must stay identical (`node tests/seats.mjs` checks this).
`backend/tests/seat-layouts.cjs` runs against an empty, migrated database whose name ends in `_seat_test`.

### Payments (cash and Khalti)

Passengers choose Cash or Khalti after picking seats. Code: `backend/src/modules/payments/`.

- **Khalti:** `POST /payments/khalti/initiate` holds the seats, prices the trip from the database and returns Khalti's
  `payment_url`. The passenger pays on khalti.com (the app uses the phone's browser). Only a server-side lookup can mark a
  booking as paid. The address Khalti returns to is never trusted.
- **Worker:** every 30 seconds the API checks unfinished payments, frees expired seats and looks for late payments. All state is
  in the database, so a restart is safe. Anything unclear is flagged under Admin > Payments.
- **Cash:** confirmed as `UNPAID` until an admin or counter staff member records the money. Unpaid passenger bookings can expire
  after a set number of minutes (off by default).
- **Settings:** `KHALTI_*` in `backend/.env`, or Admin > Settings > Payment gateway (super admins only). Keys saved there are
  encrypted with `PAYMENT_ENCRYPTION_KEY`. Sandbox and production each have their own key.
- **Super admin:** the migration gives this to the oldest active admin. They can grant it to others in Staff & Users.
- **App link:** the return page opens `salyanminimicro://payment/<booking id>`.

| Method | Path | Who |
| --- | --- | --- |
| GET | `/payments/options` | public |
| POST | `/payments/khalti/initiate` | logged in |
| POST | `/payments/khalti/return` (`pidx`) | public, no personal details returned |
| POST | `/payments/bookings/:id/check` | owner or staff |
| GET | `/payments`, `/payments/bookings/:id/history` | admin |
| POST | `/payments/:id/verify`, `/payments/:id/refund`, `/payments/:id/resolve`, `/payments/reconcile` | admin |
| GET, PUT | `/payments/settings` (`POST /payments/settings/test`) | super admin |

`backend/tests/payments.cjs` uses a fake Khalti and an empty, migrated database whose name ends in `_payment_test`.

## Admin panel

`/admin` has its own layout (collapsible sidebar, header with search, notifications, language switch)
and does not use the public navbar/footer. Code lives in `frontend/src/components/admin/`
(`shell/`, `ui/` shared kit, one folder per module) and `frontend/src/lib/admin/` (typed API hooks,
formatters, bilingual dictionary). Booking status "Completed" is derived: a confirmed booking whose trip
has departed. Staff record cash; Khalti payments are verified with Khalti.

## Not built yet

SMS/email, direct (ESC/POS) thermal printing: tickets print through the browser. The public website does not yet read the Settings
(company profile, policies) or Counters data that admins can now edit.
