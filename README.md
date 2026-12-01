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
npm run db:seed               # admin account + sample routes and buses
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

## Admin panel

`/admin` has its own layout (collapsible sidebar, header with search, notifications, language switch)
and does not use the public navbar/footer. Code lives in `frontend/src/components/admin/`
(`shell/`, `ui/` shared kit, one folder per module) and `frontend/src/lib/admin/` (typed API hooks,
formatters, bilingual dictionary). Booking status "Completed" is derived: a confirmed booking whose trip
has departed. Payments are recorded manually by staff (e.g. cash at the counter) until a gateway is added.

## Not built yet

Online payment gateways (eSewa/Khalti/Fonepay — bookings are confirmed immediately and staff record
payments manually), SMS/email, PDF tickets. The public website does not yet read the Settings
(company profile, policies) or Counters data that admins can now edit.
