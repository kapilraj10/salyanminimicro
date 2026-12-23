# Vehicle documents and driver reminders

Implemented in the existing Express, Prisma/PostgreSQL, Next.js and Expo applications. Tested locally with synthetic accounts and documents. No production migration, deployment, credential change or external push send took place.

## Screens

| Area | Screenshots |
| --- | --- |
| Admin website | [Register](admin.png) · [Renewal form](renew.png) · [Revision history](revisions.png) |
| Reminders | [Schedule](schedule.png) · [Bulk message](bulk.png) · [Delivery history](history.png) |
| Driver Expo web preview | [Assigned vehicles and inbox](driver.png) · [Document details](detail.png) |

Open **Operations → Vehicle documents** at `/admin/documents`. Use an existing DRIVER account or create one under Staff & Users. Click the driver name or Assign driver on a vehicle row. This assignment covers both documents and controls private access. It leaves the vehicle's historical free-text ticket contact fields alone. Existing names and phone numbers do not establish secure account ownership and have not been auto-linked.

Each vehicle has one slot per document kind. Add a record or edit its fields. Use Renew for a completed renewal, with its actual completion date and later expiry. Editing without a file retains the current attachment. A renewal without a new file leaves the prior file in history only. The register includes inactive vehicles, which are excluded from automatic scheduling. Select one or more document rows to message drivers. A driver with multiple selected documents receives a separate message for each.

A driver can use the home screen shortcut or **Account → My Vehicle Documents**. The app reads the assigned vehicle list and inbox, refreshes every 30 seconds while open, and links notifications to the document. Tapping a notification records a read when the matching document and notification are accessible. The admin can distinguish in-app status from each device's push state.

## Migration and configuration

[20261223090000_vehicle_renewals](../../backend/prisma/migrations/20261223090000_vehicle_renewals/migration.sql) adds DocumentKind and nine tables. DriverAssignment, VehicleDocument, RenewalFile and DocumentRevision store the register. RenewalPolicy, RenewalNotice, PushDevice and PushDelivery store scheduling and delivery state. RenewalAudit records administrator actions. No existing passenger, booking, vehicle, trip or payment row is rewritten. Private JPEG, PNG or PDF files up to 5 MiB are kept in PostgreSQL and served only after authorization. Include this data in database backup and access policies.

For a future release, install the locked dependencies, run `npm run build` and `npm run db:deploy` in backend before starting the updated API. The migration was applied only to disposable local databases. The web build uses the existing API URL and authentication configuration.

| Setting | Use |
| --- | --- |
| DATABASE_URL, JWT_SECRET, DRIVE_API_KEY | Existing backend requirements. The drive key remains required by the application. Private renewal files do not use the public drive. |
| EXPO_ACCESS_TOKEN | Optional server-only token when Expo enhanced push security is enabled. |
| NEXT_PUBLIC_API_URL, EXPO_PUBLIC_API_URL | Existing web and mobile API bases, including /api. Use a reachable HTTPS backend for device testing. |
| GOOGLE_SERVICES_JSON | Android build-time file path for the Firebase client configuration matching the existing package. Supply as an EAS file variable. Do not commit credentials. |
| Existing Expo project ID | Read from the app configuration. Configure FCM v1 and APNs credentials in the corresponding Expo project. |

Use a fresh signed native build containing the notification plugin and grant notification permission. See [Expo notifications](https://docs.expo.dev/versions/v58.0.0/sdk/notifications/) and [push setup](https://docs.expo.dev/push-notifications/push-notifications-setup/). Test each platform in foreground, background and cold start, verifying the correct document and read timestamp. Only the mounted UI and simulated provider path were tested here. An Expo ticket or successful provider receipt does not establish handset delivery.

## Schedule and delivery

- Store civil dates as PostgreSQL DATE. Enter AD dates and view AD and Nepali BS together. The date converter falls back to AD when outside its supported range.
- Calculate expiry against the current Asia/Kathmandu calendar day. A document is due through its expiry day and expired the next day. The largest configured lead time defines the amber window. The separate next-renewal date is informational.
- The API worker runs on startup and every 60 seconds. Lead days default to 30, 15, 7, 3, 1 and 0. The first overdue reminder is the next day, then every N days, default 1. Change the policy and message templates under Schedule. Supported substitutions are `{plate}`, `{kind}`, `{expiry}` and `{status}`.
- A restart or new assignment catches up to the latest applicable milestone only. Persistent unique keys cover the document, driver, cycle and milestone or manual request ID. Row locks serialize vehicle changes. Changing expiry or driver supersedes previous notices and cancels pending pushes. Already submitted external pushes cannot be recalled.
- The in-app notice is stored even without registered devices. The worker claims up to 100 due device jobs per run with 60-second leases. Failed sends retry with exponential delay up to five send attempts. Submitted messages poll receipts after 15 minutes, up to 24 checks. Unregistered devices are deactivated. PROVIDER_ACCEPTED describes provider acceptance, UNKNOWN a missing receipt. A lost provider acknowledgement or process failure between external acceptance and database commit can still cause a repeated physical push. See [Expo receipt semantics](https://docs.expo.dev/push-notifications/sending-notifications/).
- Device logout deregistration is best effort when offline. Avoid sensitive data in manual notification text because alerts can appear on a lock screen.

## New API

All paths below start with `/api/renewals`. Existing endpoints retain their contracts. A current active account matching the authenticated role is required. Drivers are restricted by current vehicle assignment.

| Method and path | Role | Purpose |
| --- | --- | --- |
| GET / | Admin, driver | Vehicles, assignments, documents, status and remaining days. Admin also gets drivers and policy. |
| PUT /vehicles/:id/driver | Admin | Assign driverId or null to unassign. |
| POST /documents | Admin | JSON or multipart. vehicleId, kind (BILL_BOOK or ROAD_PERMIT), number, issued, expiry, optional lastRenewed, nextRenewal, remarks, version (0 on creation), action (CREATE, EDIT, RENEW), optional file. Stale versions return 409. |
| GET /documents/:id/history | Admin, driver | Versioned snapshots and file references. |
| GET /files/:id | Admin, driver | Private attachment download. |
| PUT /policy | Admin | offsets, repeatDays, title and message. |
| POST /reminders | Admin | documentIds (up to 100), requestId, title, message and optional expectedDrivers map. Reuse the same requestId on retry. |
| GET /notifications | Admin, driver | Delivery timeline or personal inbox. |
| POST /notifications/:id/read | Driver | Mark own accessible notice read. |
| POST /devices | Driver | Register or disable an Expo token with token and active. |
| GET /audit | Admin | Latest 200 renewal audit entries. |

## Verification

- Applied the migration to a populated disposable PostgreSQL database and separately ran migrations from empty. Backend TypeScript build and Next production build passed. Changed admin code and mobile lint passed. Mobile type checking and Expo production JS exports for Android, iOS and web passed. No signed APK, AAB or IPA was built.
- Run `node tests/renewal-dates.mjs` and `node tests/seats.mjs` from the root on Node 24. BS/AD display checks passed in Kathmandu, Auckland and Los Angeles. Seat configuration parity and passenger ID checks passed for capacities 1–60.
- [Backend integration tests](../../backend/tests/renewals.cjs) require a fresh migrated loopback PostgreSQL database whose name ends in `_renewal_test`, NODE_ENV=test and the normal backend settings. Run `npm run build` followed by `node tests/renewals.cjs` from backend. The test refuses populated user tables and creates its own fixtures. Push calls are stubbed.
- Passed role enforcement, attachment isolation, both document kinds, expiry detection, Kathmandu midnight rollover, concurrent schedulers, new-process recovery, simulated retry and receipts, stale push cancellation, manual batch idempotency, driver reassignment, read tracking, revoked account and audit checks.
- Browser tests passed for dashboard controls including record editing, photo upload, renewal, history, bulk messaging, driver details and read confirmation. The screenshots use local fixtures. No actual Android or iOS notification delivery was verified.
- Post-migration browser checks passed for 11, 13, 15, 16, 18 and 25 seats on Next and Expo web, including the permanently disabled red driver, passenger counts, selection, responsive width, booking updates and cancellation. Eight concurrent requests yielded one successful booking and seven conflicts. Seats 1 and 2 were sold for the expected two fares. Existing test bookings survived migration. No production passenger data was used.
- The handwritten vehicle diagrams are still unavailable. Physical cab passenger IDs, horizontal geometry and rear benches cannot be certified. The [previous seat report](../seat-review/README.md) lists the retained configurations. No seat or booking code changes were required for renewals.

## Files changed for this feature

- Backend: `backend/.env.example`, `backend/prisma/schema.prisma`, the migration above, `backend/src/routes/index.ts`, `backend/src/server.ts`, `backend/src/modules/renewals/renewals.routes.ts`, `backend/src/modules/renewals/scheduler.ts`, `backend/tests/renewals.cjs`.
- Website: `frontend/src/app/admin/documents/page.tsx`, `frontend/src/app/admin/documents/Documents.tsx`, `frontend/src/components/admin/shell/nav.ts`, `frontend/src/lib/admin/i18n.ts`, `frontend/src/lib/renewals.ts`.
- Mobile: `mobile/.gitignore`, `mobile/app.config.js`, `mobile/app.json`, `mobile/package.json`, `mobile/package-lock.json`, `mobile/src/app/_layout.tsx`, `mobile/src/app/(tabs)/index.tsx`, `mobile/src/app/(tabs)/account.tsx`, `mobile/src/app/documents.tsx`, `mobile/src/components/DriverAlerts.tsx`, `mobile/src/lib/renewals.ts`.
- Verification: `tests/renewal-dates.mjs`, this report and the eight screenshots above.
