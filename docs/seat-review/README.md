# Seat booking review

The drawings were unavailable. These are the previous software positions, **pending physical verification**. Each line runs from front to rear. A slash separates rows, a vertical bar marks the aisle and a dash marks an empty slot. The driver stays at front right, outside the numbered seats. The API sells seats 1 through seatCapacity. The handwritten capacity convention, cab passengers, rear bench, aisle and possible 13 label remain unverified.

| Passenger seats | Software positions | Website | Expo web |
|---|---|---|---|
|11|1 ∣ 2 3 / 4 ∣ 5 6 / 7 ∣ 8 9 / 10 ∣ 11 –|[Image](web-11.png)|[Image](mobile-11.png)|
|13|1 ∣ 2 3 / 4 ∣ 5 6 / 7 ∣ 8 9 / 10 ∣ 11 12 / 13 ∣ – –|[Image](web-13.png)|[Image](mobile-13.png)|
|15|1 ∣ 2 3 / 4 ∣ 5 6 / 7 ∣ 8 9 / 10 ∣ 11 12 / 13 ∣ 14 15|[Image](web-15.png)|[Image](mobile-15.png)|
|16|1 2 ∣ 3 4 / 5 6 ∣ 7 8 / 9 10 ∣ 11 12 / 13 14 ∣ 15 16|[Image](web-16.png)|[Image](mobile-16.png)|
|18|1 2 ∣ 3 4 / 5 6 ∣ 7 8 / 9 10 ∣ 11 12 / 13 14 ∣ 15 16 / 17 18 ∣ – –|[Image](web-18.png)|[Image](mobile-18.png)|
|25|1 2 ∣ 3 4 / 5 6 ∣ 7 8 / 9 10 ∣ 11 12 / 13 14 ∣ 15 16 / 17 18 ∣ 19 20 / 21 22 ∣ 23 24 / 25 – ∣ – –|[Image](web-25.png)|[Image](mobile-25.png)|

[Admin booking](admin.png) · [Counter website](counter.png) · [Counter Expo web](counter-mobile.png)

Admin users can open Book seats from a scheduled trip's action menu. Counter staff use the standard search and booking screens. The admin shell remains admin-only. The existing API returns booked seats. Reserved and blocked are display options only and have no new database states. Selecting a seat is local and does not hold it.

## Verification

- Run `node tests/seats.mjs` with Node 24 to check both independently packaged configurations, IDs, row widths for capacities 1–60 and status priority.
- Tested with a disposable PostgreSQL 18 database using the project migrations. Per requested capacity, eight simultaneous identical requests yielded one HTTP 201 and seven HTTP 409 responses. Verified fare, ticket retrieval, rollback of an overlapping booking, cancellation and rebooking.
- Tested all six capacities in Chrome against the Next production server and Expo web export. Checked counts, booked exclusion, computed green/red/blue colors, selection and deselection, live booking and release, and seat width and right edge at 320px. Screenshots show synthetic local trips.
- Created an admin booking and opened the print view. Submitted counter bookings on both clients and checked fares. Production data, historical tickets, physical printers and payment gateways were not exercised.
- Backend and Next builds, type checks, Expo Android/iOS/web production exports and mobile lint passed. Changed web components passed lint with one existing React Hook Form watch warning. No native runtime tests or signed app builds.

## Driver correction

Both clients draw one disabled red driver seat with a wheel and label. It has no passenger ID and no selection handler. Only numbered seats contribute to passenger counts and fares. The optional front seats use the same renderer as the other passengers. Their numbers have not been assigned because the reference drawings are missing. Existing passenger rows remain in use.

## Files changed for this correction

- frontend/src/lib/seats.ts
- frontend/src/components/shared/SeatMap.tsx
- frontend/src/components/shared/SeatMap.css
- frontend/src/components/admin/vehicles/SeatLayout.tsx
- frontend/src/lib/i18n/translations.ts
- mobile/src/lib/seats.ts
- mobile/src/components/SeatMap.tsx
- tests/seats.mjs
- docs/seat-review/README.md and the linked screenshots
