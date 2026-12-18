# Changelog — Local Services Marketplace

All notable improvements and bug fixes implemented across the 17-phase audit and feature enhancement release.

## [2.0.0] — Modular Audit, Security Hardening, Feature Expansion & Redesign

### Architecture & Structure
- Refactored monolithic `backend/server.js` into layered modules under `backend/` (`config/`, `controllers/`, `middleware/`, `models/`, `routes/`, `services/`, `utils/`, `scripts/`, `tests/`).
- Organized frontend into `src/` layers (`components/`, `config/`, `context/`, `hooks/`, `layouts/`, `pages/`, `services/`, `tests/`, `utils/`) and renamed legacy `Event*` modules to `ProviderCard`, `ProviderSection`, `ProviderForm`, `ServicesPage`, and `ProviderDetailsPage`.
- Added `React.lazy()` and `Suspense` route-based code splitting in `src/App.jsx`.

### Security & Authentication
- Introduced individual administrator accounts (`role: "admin"`, `POST /api/admin/login`, `backend/scripts/createAdmin.js`) with migration compatibility for `x-admin-key`.
- Added `AdminLog` audit trail tracking admin verification approvals, rejections, suspensions, category updates, customer status changes, review moderation, and CSV exports.
- Added customer profile editing, password changes, expiring forgot/reset password tokens, active-account status enforcement, NoSQL payload sanitization, timing-safe key comparisons, and CSV formula sanitization.

### Booking Concurrency & Domain Integrity
- Added unique `bookingRef` (`LSM-YYYYMMDD-XXXXXX`), upfront `estimatedCost`, cancellation reasons, `rejected` booking state, transition history (`statusHistory`), and `idempotencyKey` deduplication.
- Fixed rescheduling to strictly enforce available scheduled provider slots alongside atomic `activeSlotLocks` overlap checks.
- Prevented providers from removing or overwriting slots tied to active `pending`/`confirmed` appointments and from saving conflicting availability slots.

### Features & UI/UX
- Added persistent Dark Mode (`ThemeContext.jsx`), accessible native `<dialog>` confirmations (`ConfirmDialog.jsx`), custom SVG favicon & icon library (`Icons.jsx`), hero quick search, advanced filtering & pagination, rule-based explainable recommendations, favourite providers, recently viewed history, downloadable receipts, recurring weekly availability, monthly analytics charts, customer notification centre, FAQ page, OpenStreetMap city preview, and 404 handling.

### Testing & Documentation
- Added comprehensive 30-check backend integration suite (`backend/tests/comprehensive.test.js`), Vitest + React Testing Library component/utility tests (`src/tests/`), and Playwright end-to-end tests (`e2e/`).
- Added comprehensive project documentation (`README.md`, `PROJECT_AUDIT.md`, `BUG_FIXES.md`, `NEW_FEATURES.md`, `API_DOCUMENTATION.md`, `TEST_RESULTS.md`, `DEPLOYMENT_GUIDE.md`, `VIVA_QUESTIONS.md`).
