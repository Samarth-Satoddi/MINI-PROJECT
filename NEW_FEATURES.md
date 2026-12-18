# New Features Summary — Local Services Marketplace

## Customer Features
- **Advanced Search & Filtering (`ServicesPage.jsx`):** Debounced keyword search (`useDebounce`), location filter, category filter, minimum/maximum hourly rate filter, minimum star rating (`3+`, `4+`), IST open-date filter, saved-favourites filter toggle, and Clear All Filters reset.
- **Explainable Rule-Based Recommendations (`backend/utils/recommendations.js`):** Transparently scores providers using category relevance, city/area match, open slot count, customer rating, and price competitiveness — returning human-readable match reasons shown on cards (e.g., *"Top customer rating"*, *"Slots ready to book"*). Not claimed as machine learning.
- **Favourite Providers & Recently Viewed History:** Bookmark providers on cards/profiles (`PUT /api/auth/favourites/:providerId`), manage bookmarks under Customer Profile, and jump back via `localStorage`-persisted Recently Viewed history (`useRecentlyViewed`).
- **Cost Estimation & Downloadable Receipts (`src/utils/formatters.js`):** Calculates indicative booking cost from fixed `servicePrices` or proportional hourly rate before submission (clearly labelled as an estimate) and exports clean `.txt` receipts (`LSM-YYYYMMDD-XXXXXX`).
- **Booking Status Timeline & Rescheduling (`BookingsPage.jsx`):** Displays step progress (`Pending -> Confirmed -> Completed` or `Cancelled`/`Rejected` with reason), live IST slot rescheduling with failure preservation, and confirmation dialogs for cancellations.
- **Customer Profile, Password Change & Reset (`CustomerProfilePage.jsx`, `ForgotPasswordPage.jsx`):** Edit name/phone/city, change password (`PUT /api/auth/change-password`), and request expiring 15-minute password reset tokens (`POST /api/auth/forgot-password` & `/reset-password`).
- **OpenStreetMap City Discovery & Interactive FAQ (`ServicesPage.jsx`, `HelpFaqPage.jsx`):** Collapsible free OpenStreetMap area preview per searched city and searchable FAQ accordion (`All`, `Bookings`, `Pricing`, `Providers`, `Reviews`, `Security`).

## Service Provider Features
- **Profile Image Upload & Service Pricing (`ProviderDashboard.jsx`):** Supports validated image file upload (PNG/JPEG/WEBP `<= 280 KB` client / `<= 300 KB` server) or HTTP(S) image URL alongside flat service-specific rates (`servicePrices`).
- **Recurring Weekly Availability & Calendar View (`POST /api/providers/me/recurring-availability`):** Generate open IST slots across selected weekdays for 2, 4, or 8 weeks without overriding active bookings, displayed in a grouped date calendar.
- **Provider Performance Analytics (`GET /api/providers/me/analytics`):** Monthly booking trend bar charts (`SimpleBarChart`), completion rate %, average rating, and **Estimated Earnings** from completed jobs with explicit disclaimer distinguishing estimates from actual payment settlements.
- **Review Replies & Notification Alerts (`PUT /api/reviews/:id/reply`, `/api/notifications`):** Respond publicly to customer reviews and track live unread booking/verification alerts.

## Administrator Features
- **Individual Admin Account Login (`POST /api/admin/login`):** JWT-backed `role: "admin"` authentication provisioned via `backend/scripts/createAdmin.js`, while retaining legacy `x-admin-key` verification as an explicit migration option.
- **Platform Analytics & CSV Exports (`AdminPage.jsx`):** Overview telemetry, monthly booking bar charts, one-click sanitized CSV downloads for providers (`providers-report.csv`) and bookings (`bookings-report.csv`).
- **Provider, Customer, Booking, Review & Category Management:** Search/filter/paginate applications, approve/reject/suspend with reasons (`ConfirmDialog`), deactivate/reactivate customer accounts, moderate reported reviews (`hide`/`unhide`/`dismiss_report`/`delete`), manage active categories, and inspect the `AdminLog` audit trail.

## UI/UX, Accessibility & Performance
- **Dark Mode with Persistent Preference (`ThemeContext.jsx`, `index.html`):** Light/Dark theme switch synced to `localStorage` and OS `prefers-color-scheme` with anti-FOUC inline script and `<meta name="color-scheme" content="light dark">`.
- **Native `<dialog>` Confirmations (`ConfirmDialog.jsx`) & Route Code Splitting (`App.jsx`):** Keyboard/Escape-accessible confirmation modals, skip-to-content link, 404 page, per-page document titles, request cancellation (`AbortController`), and `React.lazy()` code-split bundles.
