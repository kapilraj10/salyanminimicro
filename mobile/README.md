# Salyan Mini Micro — Mobile app

React Native customer app (Expo SDK 58, Expo Router, TypeScript). It talks to the same backend API as the website.

## Screens

| Tab / screen      | What it does                                                                  |
| ----------------- | ----------------------------------------------------------------------------- |
| **Book** (home)   | Pick From / To (places from `/routes/places`), date (Today / Tomorrow / picker), popular routes |
| Available trips   | `/trips/search` results with seats left, fare, ETA; previous / next day        |
| Choose seats      | Live seat map (Socket.IO `seats:updated`), up to 6 seats, passenger details, confirm |
| Ticket            | Large QR code + ticket code, trip details, call driver, cancel before departure |
| **My tickets**    | Upcoming vs past/cancelled bookings, pull to refresh                           |
| **Account**       | Profile, log out, call the counter, cancellation policy (from `/settings`)     |
| Log in / Register | Modal screens; token is stored in the device keychain (expo-secure-store)      |

All times are shown in Nepal time (UTC+05:45), the same as the website.

## Run it

```bash
cd mobile
npm install
npx expo start            # then press a (Android) / i (iOS), or scan the QR with Expo Go
```

The app uses the production backend **https://apisalyanminimicro.sampannatech.online/api** by default
(live seat updates connect to the same host). No `.env` is needed.

To use a local backend while developing, copy `.env.example` to `.env` and set `EXPO_PUBLIC_API_URL`
(`http://10.0.2.2:5000/api` for the Android emulator, `http://<your LAN IP>:5000/api` for a real phone),
then restart `npx expo start`.

## Build an APK / store build

```bash
npx eas-cli@latest build --platform android --profile preview   # installable APK
npx eas-cli@latest build --platform android                     # Play Store bundle
```

Builds use the production backend unless `EXPO_PUBLIC_API_URL` is set.
App id: `np.com.salyanminimicro.app` (in `app.json`).

## Code layout

```
src/app/            Expo Router screens ((tabs)/, search, book/[id], ticket/[id], login, register)
src/components/     ui kit, SeatMap, TripCard, PlacePicker
src/lib/            api client + types, Nepal-time formatting, booking status
src/store/auth.ts   session (zustand + secure store)
src/theme.ts        brand colours (same as the website)
```

Checks: `npx tsc --noEmit`, `npx eslint src`, `npx expo-doctor`.
