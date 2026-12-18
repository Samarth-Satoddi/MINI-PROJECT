# Project Viva Questions & Answers — Local Services Marketplace

32 technical viva questions grounded directly in the final codebase architecture, schemas, concurrency logic, security model, and frontend implementation.

---

### 1. What problem does Local Services Marketplace solve compared to static local directories?
Static directories show unverified listings and rely on manual phone calls, creating double-booking conflicts and unauthenticated reviews. This application provides admin-verified service providers, atomic database slot locking, upfront estimated cost calculation, customer/provider booking notifications, and verified completion-only reviews.

### 2. Why did you choose React 19, Vite, Express 5, and MongoDB/Mongoose?
React 19 + Vite enables fast builds and route-based code splitting (`React.lazy` + `Suspense`), React Router handles SPA routing across public and protected portals, Express 5 handles modular REST routing with clean middleware error handling, and MongoDB/Mongoose models structured embedded availability slots alongside transactional/atomic updates and compound indexes.

### 3. Explain the backend modular folder architecture after refactoring `backend/server.js`.
`backend/` is separated into `config/` (DB connection, env validation, constants), `models/` (7 Mongoose collections), `middleware/` (JWT auth, role & admin checks, CORS, rate limiters, input sanitization, error handler), `services/` (booking transactions, notifications, admin logs, provider helpers), `controllers/` (HTTP orchestration), `routes/` (Express 5 routers), `utils/` (IST timezone helpers, validators, recommendations, booking helpers), `scripts/` (`createAdmin.js`), and `tests/` (`comprehensive.test.js`).

### 4. How does your booking engine prevent two customers from booking the exact same time slot simultaneously?
`createBookingTransactional` in `backend/services/bookingService.js` executes an atomic `Provider.findOneAndUpdate` filter requiring both `availability: { $elemMatch: { date, startTime, endTime, isAvailable: true } }` and `activeSlotLocks: { $not: { $elemMatch: { date, startTime: { $lt: endTime }, endTime: { $gt: startTime } } } }`. Because MongoDB serializes single-document write locks, the first request flips `isAvailable: false` and pushes a lock while concurrent duplicate/overlapping requests receive `null` (`409 Conflict`).

### 5. What happens on standalone MongoDB vs replica-set MongoDB Atlas?
`supportsTransactions()` in `backend/config/db.js` runs the `hello`/`isMaster` command to check for `setName` or `msg === "isdbgrid"`. Multi-document Mongoose sessions run on replica sets (Atlas), whereas standalone local `mongod` executes the atomic `Provider.findOneAndUpdate` reservation paired with deterministic compensation rollback (`releaseProviderSlot`) if subsequent booking creation fails.

### 6. How do you handle duplicate clicks or network retries during booking creation?
`ProviderForm.jsx` generates a per-slot UUID via `crypto.randomUUID()` and sends it in the `x-idempotency-key` header (plus request body). `Booking` enforces a unique sparse/partial compound index on `{ customer, idempotencyKey }`, returning the original `200 OK` booking instead of creating duplicate appointments or throwing spurious conflicts.

### 7. Why is `Asia/Kolkata` explicitly implemented on both backend and frontend?
Relying on host UTC midnight causes wrong "today" checks on Vercel servers running in UTC. `backend/utils/timezone.js` and `src/utils/formatters.js` both use `Intl.DateTimeFormat(..., { timeZone: "Asia/Kolkata" })` so past-date validation, default recurring slot generation, and booking receipts match local IST boundaries consistently.

### 8. What guarantees that a provider cannot delete a slot already booked by a customer?
When saving availability (`PUT /api/providers/me` or `PUT /api/providers/:id/availability`), `validateAvailabilityAgainstActiveBookings()` in `backend/services/providerService.js` queries `Booking` for `pending` and `confirmed` appointments, rejecting with `409 Conflict` if any actively booked slot is missing and forcing `isAvailable: false` on booked slots.

### 9. Explain the valid booking status transitions implemented in `bookingController.js` and `bookingService.js`.
Supported states are `pending`, `confirmed`, `completed`, `cancelled`, and `rejected`.
- `pending -> confirmed | rejected | cancelled`
- `confirmed -> completed | cancelled`
- `completed`, `cancelled`, and `rejected` are terminal states. Customers can only transition to `cancelled`; transitioning to `cancelled` or `rejected` automatically calls `releaseProviderSlot()`.

### 10. How does rescheduling work safely if the new target slot becomes unavailable?
`rescheduleBookingFlow` acquires and locks the new slot FIRST (checking that the slot actually exists in `provider.availability`, is open, and has no overlapping `activeSlotLocks` or active `Booking`), updates and saves the booking record, and ONLY releases the old slot afterward. If locking or saving fails, it rolls back the tentative new lock and leaves the original booking unchanged.

### 11. How do you enforce that providers cannot create conflicting availability slots?
`validateAvailabilitySlots()` in `backend/utils/validation.js` groups slots by `date`, verifies `startTime < endTime`, and rejects any pair matching `existing.startTime < slot.endTime && existing.endTime > slot.startTime` with `400 Bad Request`.

### 12. How is recurring weekly availability generated cleanly?
`POST /api/providers/me/recurring-availability` accepts weekday numbers (`0–6`), time ranges, and `weeksAhead` (clamped 1–8), expands non-overlapping upcoming IST dates via `expandRecurringAvailability()`, skips past slots or dates conflicting with existing slots, and saves the updated schedule.

### 13. How does your explainable recommendation system rank providers?
`scoreProvider()` in `backend/utils/recommendations.js` computes a deterministic score using weighted criteria: city/locality string match (`+30`), matching category (`+25`), open future slots (`up to +20`), customer ratings (`up to +25`), and affordable pricing (`up to +10`), returning readable `recommendationReasons[]`. It is explicitly rule-based, never represented as machine learning.

### 14. How do you verify that new providers cannot appear publicly until approved?
Registration creates providers with `verified: false` and `verificationStatus: "pending"`. All public search (`GET /api/providers`), detail (`GET /api/providers/:id`), and availability (`GET /api/providers/:id/availability`) endpoints filter on `{ verified: true, verificationStatus: "approved" }` unless the requester is the authenticated provider owner or an authenticated administrator.

### 15. How did you modernize administrator authentication while preserving backward compatibility?
Administrators can now sign in with individual `role: "admin"` accounts (`POST /api/admin/login`, provisioned by `backend/scripts/createAdmin.js`) receiving standard JWTs. `requireAdmin` in `backend/middleware/auth.js` verifies valid admin JWTs cleanly and retains optional timing-safe (`crypto.timingSafeEqual`) `x-admin-key` validation as a safe migration path, logging `actorEmail` and `authMethod` into `AdminLog`.

### 16. How do you prevent NoSQL injection and regex denial/injection on Express 5 routes?
`sanitizeInputs` in `backend/middleware/security.js` runs before every route and recursively inspects `req.body`, `req.query`, and `req.params` (`hasMongoOperator`) for `$`-prefixed keys or dotted operators, returning `400`. All dynamic search expressions escape regex metacharacters using `escapeRegExp()`.

### 17. How do you defend against CSV formula injection in Admin report exports?
`exportProvidersCsv` and `exportBookingsCsv` pass every exported cell through `sanitizeCsvCell()`, which prefixes strings beginning with `=`, `+`, `-`, `@`, tab, or carriage return with `'` before RFC-4180 CSV quoting.

### 18. How is resource ownership (IDOR prevention) enforced across collections?
- Customer/Provider bookings list filters strictly by `customer: req.user.userId` or owned `provider._id`.
- Booking updates/status/deletions verify `booking.customer` or owned provider ID (`403 Forbidden` otherwise).
- Notification mark-read and delete check `notification.recipientUserId === req.user.userId`.
- Provider profile & availability updates verify `provider.userId === req.user.userId`.

### 19. Explain the rules enforced on Ratings and Reviews.
A review requires an authenticated `customer` (`403` otherwise), a valid `bookingId` pointing to that customer's **completed** booking (`400`), rating `1–5`, and at most **one** review per booking enforced by both application query and MongoDB unique index (`409 Conflict`). Rating aggregations recompute average score and 1–5 star distribution automatically while excluding admin-hidden (`isHidden: true`) reviews.

### 20. Can customers edit reviews, providers reply, and admins moderate inappropriate content?
Yes: authors can edit via `PUT /api/reviews/:id`, owned providers can publish responses via `PUT /api/reviews/:id/reply`, authenticated users can flag abuse via `POST /api/reviews/:id/report`, and admins can `hide`, `unhide`, `dismiss_report`, or `delete` reviews via `PATCH /api/admin/reviews/:id/moderate`.

### 21. Why does estimated earnings carry a disclaimer in Provider Analytics?
Because this academic MVP marketplace does not process real online payment transactions or bank settlements, `GET /api/providers/me/analytics` computes estimated value by summing `estimatedCost` (or hourly rate fallback) across `completed` bookings and explicitly returns `earningsDisclaimer` noting estimates vs actual payments.

### 22. How is Dark Mode implemented without FOUC (flash of unstyled content)?
`index.html` declares `<meta name="color-scheme" content="light dark" />` and runs an inline synchronous `<script>` before first paint reading `localStorage.getItem("lsm-theme")` (or OS `prefers-color-scheme`) to set `data-theme` and `colorScheme` on `<html>`. `ThemeContext.jsx` syncs live toggles across React components cleanly.

### 23. Why did you choose native `<dialog>` for `ConfirmDialog.jsx`?
Opening `<dialog ref={...}>` with `.showModal()` uses browser top-layer stacking, built-in Escape handling (`onCancel`), backdrop styling (`::backdrop`), focus containment, and `overscroll-behavior: contain` without extra modal libraries or redundant ARIA role overrides.

### 24. How did route-based code splitting improve Vite production bundle efficiency?
Converting top-level route imports in `src/App.jsx` to `React.lazy(() => import(...))` inside `<Suspense>` separated heavy workspaces (`AdminPage`, `ProviderDashboard`, `ProviderDetailsPage`, `BookingsPage`) into on-demand chunks, reducing initial entry JS from `98.25 kB` gzip down to `87.43 kB` gzip.

### 25. How do search requests in `ServicesPage.jsx` stay fast and race-free while typing?
Search and location inputs pass through `useDebounce(..., 280)` and pass an `AbortController.signal` to `fetch()`, aborting any superseded in-flight request inside the `useEffect` cleanup so slow earlier responses never overwrite newer results.

### 26. How do you ensure password resets cannot leak registered emails or stay valid forever?
`POST /api/auth/forgot-password` stores a SHA-256 hash (`resetTokenHash`) paired with a 15-minute `resetTokenExpiresAt`, returning the identical generic confirmation message whether the email exists or not (`devResetToken` preview is returned strictly outside `production`/`VERCEL`).

### 27. How does MongoDB connection caching work for Vercel serverless functions?
`backend/config/db.js` stores both `cachedConnection` and an in-flight `cachedPromise` at module scope and inspects `mongoose.connection.readyState === 1`, while Express middleware ensures `connectDB()` runs before routing (`ensureDatabaseConnection`). This prevents exhausting Atlas connections across warm lambdas.

### 28. Why did you verify client profile image uploads strictly on both frontend and backend?
Accepting arbitrary image strings opens XSS (`javascript:` URIs) or document bloat (`>16MB` Mongo limit). Both `ProviderDashboard.jsx` and `validateProfileImage()` in `backend/utils/validation.js` accept only `http(s)://` URLs (`<= 1000` chars) or base64 data URIs strictly matching `image/(png|jpeg|jpg|webp)` up to 300 KB.

### 29. How do SPA deep links like `/provider/123` survive browser refresh on Vercel?
Root `vercel.json` defines `"rewrites": [{ "source": "/(.*)", "destination": "/index.html" }]`, ensuring Vercel serves the built Vite SPA shell cleanly rather than a static 404 before React Router resolves the route.

### 30. What database indexes did you configure and why?
- `User`: unique `email` index, `{ role, isActive }`.
- `Provider`: `{ verificationStatus, verified, category, location }`, `{ verificationStatus, verified, hourlyRate }`, `{ userId }`.
- `Booking`: unique partial `{ customer, idempotencyKey }`, `{ provider, date, status, startTime, endTime }`, `{ customer, createdAt }`.
- `Review`: unique `{ booking }`, `{ provider, isHidden, createdAt }`, `{ reported, createdAt }`.
- `Notification`: `{ recipientUserId, isRead, createdAt }`.
- `AdminLog`: `{ createdAt }`.

### 31. How are automated tests kept isolated from production MongoDB Atlas data?
`testFullSuite.js`, `testFeatures.js`, and `backend/tests/comprehensive.test.js` default `MONGODB_URI` to `mongodb://127.0.0.1:27017/localservices_test` BEFORE calling `dotenv.config()`, explicitly throw an error if a `mongodb+srv://` Atlas URI is supplied without `ALLOW_ATLAS_TESTS`, and clean up all test-created documents in `finally`.

### 32. What frontend and end-to-end tests verify UI quality?
Vitest + React Testing Library unit/component suites (`src/tests/*.test.{js,jsx}`) test currency/IST/estimation formatters, `ProviderCard`, `StarRating`, `ConfirmDialog`, `SimpleBarChart`, `ThemeProvider`, `ProtectedRoute`, `HelpFaqPage`, and `NotFoundPage`. Playwright (`e2e/marketplace.spec.js`) runs Chromium end-to-end across desktop (`1280x800`) and mobile (`360px`) viewports covering theme persistence, registration, admin approval, search, slot reservation, completion, reviews, and zero console/page errors.
