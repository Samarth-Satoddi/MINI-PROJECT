# Bug Fixes Log — Local Services Marketplace

This document records bugs identified across backend, database, security, booking concurrency, and frontend layers together with their root causes and implemented fixes.

## 1. Rescheduling Allowed Unscheduled Time Slots
- **Location:** `backend/services/bookingService.js` (`rescheduleBookingFlow`)
- **Symptom:** A reschedule request targeting a time outside `provider.availability` (e.g., `19:00–21:00` when no such open slot existed) fell into an `else` branch that created an entry in `activeSlotLocks` without checking the provider's schedule and returned `200 OK`.
- **Root Cause:** `rescheduleBookingFlow` branched on `if (matchedNewSlot) { ... } else { ... }` instead of rejecting unscheduled slots.
- **Fix:** Removed the unscheduled `else` fallback so both initial booking (`createBookingTransactional`) and rescheduling require a matching `isAvailable: true` entry in `provider.availability` alongside the `$lt / $gt` overlap guard, returning `409 Conflict` when unavailable.

## 2. Provider Registration & Profile Update Conflicting Slot Validation
- **Location:** `backend/utils/validation.js` (`validateAvailabilitySlots`), `backend/controllers/authController.js`, `backend/controllers/providerController.js`
- **Symptom:** Providers could supply overlapping date/time windows on the same day or remove availability windows that were already tied to active (`pending` or `confirmed`) bookings.
- **Root Cause:** Availability updates previously accepted overlapping ranges and replaced `availability` arrays unconditionally.
- **Fix:** Added overlap detection (`existing.startTime < slot.endTime && existing.endTime > slot.startTime`) in `validateAvailabilitySlots` and added `validateAvailabilityAgainstActiveBookings()` to block saving an availability array that drops any slot with an active `pending` or `confirmed` booking (`409 Conflict`), while keeping booked slots locked (`isAvailable: false`).

## 3. Standalone MongoDB vs Replica-Set Transaction Compatibility
- **Location:** `backend/config/db.js` (`supportsTransactions`), `backend/services/bookingService.js`
- **Symptom:** Calling Mongoose multi-document `session.withTransaction()` throws on local standalone `mongod` instances where replica sets are not initialized.
- **Root Cause:** MongoDB multi-document transactions require a replica set or `mongos` topology.
- **Fix:** Added cached topology detection via `supportsTransactions()` (`hello`/`isMaster`) so replica-set Atlas deployments execute full multi-document sessions while local standalone MongoDB runs safely through atomic single-document `Provider.findOneAndUpdate` (`availability.$.isAvailable` + `activeSlotLocks`) with deterministic compensation rollback.

## 4. Booking Concurrency & Duplicate Double-Click Submissions
- **Location:** `backend/models/Booking.js`, `backend/services/bookingService.js`, `src/components/ProviderForm.jsx`
- **Symptom:** Rapid double clicks or two simultaneous customer requests could attempt duplicate bookings.
- **Root Cause:** Lack of request idempotency keys and concurrent overlap protection at the exact millisecond of submission.
- **Fix:** Added unique partial `idempotencyKey` indexing on `Booking` (`customer + idempotencyKey`) with `x-idempotency-key` support from `ProviderForm`, paired with atomic `Provider.findOneAndUpdate` slot locking.

## 5. Missing Rejection Reasons & Status Audit Trail
- **Location:** `backend/models/Booking.js`, `backend/models/Provider.js`, `backend/controllers/adminController.js`
- **Symptom:** Declined bookings and rejected/suspended providers lacked structured reason fields and status transition history.
- **Root Cause:** Status endpoints persisted only the string status without transition logs or reason strings.
- **Fix:** Added `statusHistory`, `cancellationReason`, `cancelledByRole`, `rejectionReason`, and `suspendedReason`, normalized `rejected` into booking lifecycle (`pending -> rejected` releases slot) and provider moderation (`pending/approved/rejected/suspended`).

## 6. CSV Formula Injection Risk in Admin Exports
- **Location:** `backend/utils/validation.js` (`sanitizeCsvCell`), `backend/controllers/adminController.js`
- **Symptom:** User-controlled fields starting with `=`, `+`, `-`, or `@` could execute spreadsheet formulas when opened in Excel or LibreOffice.
- **Fix:** Prefix dangerous leading characters cleanly with `'` and escape quotes in `sanitizeCsvCell()` across both `exportProvidersCsv` and `exportBookingsCsv`.

## 7. React 19 Cascading Render & Effect Lint Violations
- **Location:** `src/components/Navbar.jsx`, `src/components/ProviderForm.jsx`, `src/context/AuthContext.jsx`, `src/pages/HomePage.jsx`, `ServicesPage.jsx`, `ProviderDetailsPage.jsx`, `BookingsPage.jsx`, `CustomerProfilePage.jsx`, `ProviderDashboard.jsx`, `AdminPage.jsx`
- **Symptom:** ESLint `react-hooks/set-state-in-effect` and `react-hooks/preserve-manual-memoization` flagged synchronous `setState` before `await` inside effects and non-matching React Compiler dependencies.
- **Fix:** Refactored effects to run async fetches directly inside cleanup-guarded `.then()` / `async` IIFEs without synchronous `setState`, eliminated unnecessary reset effects via derived state, and normalized property dependencies (`userCity`).

## 8. Customer Notifications Visibility & Notification Deletion Isolation
- **Location:** `backend/routes/notificationRoutes.js`, `backend/controllers/notificationController.js`, `backend/services/notificationService.js`, `src/pages/BookingsPage.jsx`
- **Symptom:** Customers did not receive in-app notifications when bookings were confirmed, completed, declined, or cancelled.
- **Fix:** Opened `/api/notifications` cleanly to all authenticated users (`customer` & `provider`) strictly scoped by `recipientUserId: req.user.userId`, and added customer notification events for booking confirmation, completion, rejection, and cancellation.

## 9. Unreferenced Boilerplate & Legacy Naming Cleanup
- **Location:** `public/icons.svg`, `public/favicon.svg`, `src/components/`, `src/pages/`
- **Symptom:** Default Vite purple lightning favicon and starter `icons.svg` sprite remained alongside legacy filenames (`EventCard`, `EventSection`, `EventForm`, `EventsPage`, `EventDetailsPage`).
- **Fix:** Replaced `public/favicon.svg` with branded house-and-service SVG, removed unused `public/icons.svg`, refactored legacy names into `ProviderCard`, `ProviderSection`, `ProviderForm`, `ServicesPage`, and `ProviderDetailsPage`, and updated all routes safely.
