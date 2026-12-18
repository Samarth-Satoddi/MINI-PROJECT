# README — Local Services Marketplace

A full-stack MERN marketplace connecting households with admin-verified electricians, plumbers, cleaners, carpenters, AC technicians, tutors, and local professionals featuring concurrency-safe IST scheduling, transparent estimated pricing, completion-verified reviews, and role-based customer/provider/administrator portals.

## Problem Statement
Local repair and home service discovery frequently suffers from unverified listings, manual phone-call scheduling, double-booked time slots, unclear service pricing, and unmoderated feedback. Local Services Marketplace solves these through mandatory administrator provider verification, atomic slot locking with `Asia/Kolkata` timezone validation, idempotent appointment requests, and completion-gated customer reviews.

## Key Features
- **Customers:** Search with debounced keywords, category, city/area, price range (`min`/`max`), minimum rating, and open IST date filters; rule-based explainable recommendations; saved favourites & recently viewed history; upfront service cost estimate; atomic booking + rescheduling + cancellation with slot release; downloadable `.txt` booking receipt; completion-only star ratings & editable reviews; profile & password management (`forgot-password` / `reset-password` / `change-password`); notification centre.
- **Service Providers:** Onboarding registration (`pending` until admin approval); profile photo upload/URL validation; service-specific pricing; single & weekly recurring IST availability scheduler protected against deleting booked slots; accept/decline/complete bookings; review replies; performance analytics with monthly charts and clearly disclaimed estimated earnings.
- **Administrators:** Individual email/password admin accounts (`role: "admin"`) plus safe legacy `x-admin-key` migration fallback; provider approve/reject/suspend/reactivate with recorded reasons; customer activation/deactivation; booking monitoring; review moderation & category management; sanitized CSV exports; full `AdminLog` audit trail.
- **UI & Accessibility:** Persistent Light/Dark theme switcher with anti-FOUC initialization, accessible native `<dialog>` confirmations, responsive mobile navigation (tested at 360px & 1280px), skeleton loaders, 404 page, and FAQ accordion.

## Technology Stack
- **Frontend:** React 19, Vite 8, React Router 8, CSS Custom Properties (Light & Dark themes), Vitest + React Testing Library, Playwright
- **Backend:** Node.js, Express 5, Mongoose 9, JSON Web Tokens (`jsonwebtoken`), `bcryptjs`
- **Database:** MongoDB / MongoDB Atlas
- **Hosting / Deployment:** Vercel (`vercel.json` SPA rewrites for frontend + serverless `@vercel/node` for backend)

## Architecture & Folder Structure
```text
├── backend/
│   ├── config/          # constants, cached serverless DB connectDB & supportsTransactions, env check
│   ├── controllers/     # auth, provider, booking, review, notification, category, admin handlers
│   ├── middleware/      # JWT & dual admin auth, CORS allowlist, input sanitization, rate limiters
│   ├── models/          # User, Provider, Booking, Review, Notification, Category, AdminLog
│   ├── routes/          # Express 5 route definitions
│   ├── services/        # booking transactions & slot locks, notifications, provider helpers, admin logs
│   ├── utils/           # Asia/Kolkata timezone helpers, validation/CSV guards, rule recommendations
│   ├── scripts/         # createAdmin.js account provisioning CLI
│   ├── tests/           # comprehensive.test.js (30-scenario backend suite)
│   ├── app.js           # Express application wiring (exported for Vercel serverless & tests)
│   └── server.js        # Local HTTP listener & serverless module export
├── src/
│   ├── components/      # ProviderCard, ProviderSection, ProviderForm, ConfirmDialog, StarRating, SimpleBarChart, Navbar, Footer, Hero, Icons, ProtectedRoute
│   ├── config/          # api.js (VITE_API_URL + auth expiry listener), categories.js
│   ├── context/         # AuthContext, ThemeContext
│   ├── hooks/           # useDebounce, useDocumentTitle, useRecentlyViewed
│   ├── layouts/         # MainLayout (skip link, navbar, outlet, footer)
│   ├── pages/           # HomePage, ServicesPage, ProviderDetailsPage, BookingsPage, CustomerProfilePage, ProviderDashboard, AdminPage, ForgotPasswordPage, HelpFaqPage, AboutPage, Auth & 404 pages
│   ├── services/        # apiClient.js (AbortController-aware fetch helper)
│   ├── tests/           # Vitest unit & RTL component/page test suites
│   └── utils/           # IST & INR formatters, estimation calculator, receipt generator
└── e2e/                 # Playwright end-to-end browser verification specs
```

## Database Collections & Indexes
- **`User`**: `name`, `email` (unique), `passwordHash`, `role` (`customer|provider|admin`), `phone`, `city`, `isActive`, `favouriteProviders[]`, password reset hash/expiry.
- **`Provider`**: `name`, `category`, `location`, `hourlyRate`, `services[]`, `servicePrices[]`, `profileImage`, `verified`, `verificationStatus`, `rejectionReason`, `suspendedReason`, `userId`, `availability[]`, `recurringAvailability[]`, `activeSlotLocks[]`.
- **`Booking`**: `bookingRef` (unique `LSM-YYYYMMDD-XXXXXX`), `provider`, `customer`, `service`, `estimatedCost`, `date`, `startTime`, `endTime`, `status` (`pending|confirmed|completed|cancelled|rejected`), `cancellationReason`, `statusHistory[]`, `idempotencyKey`.
- **`Review`**: `provider`, `booking` (unique), `customer`, `reviewerName`, `rating` (1–5), `comment`, `providerReply`, `reported`, `isHidden`.
- **`Notification`**, **`Category`**, and **`AdminLog`** supporting unread counts, dynamic categories, and audit logging.

## Installation & Running Locally
```powershell
# 1. Install frontend & backend dependencies
npm install
npm --prefix backend install

# 2. Configure environment files
copy .env.example .env
copy backend\.env.example backend\.env

# 3. Create an administrator account (after setting backend/.env MONGODB_URI)
$env:ADMIN_EMAIL="admin@localservices.com"
$env:ADMIN_PASSWORD="StrongAdminPassword123!"
npm --prefix backend run create-admin

# 4. Run backend & frontend
npm --prefix backend start
npm run dev
```

## Testing Instructions
All test suites default safely to `mongodb://127.0.0.1:27017/localservices_test` and refuse production Atlas URIs:
```powershell
npm run lint                      # ESLint static & React hooks checks
npm run build                     # Production Vite bundle check
npm test                          # Vitest + React Testing Library unit & UI tests
npm --prefix backend test         # 30-scenario backend integration test suite
npx playwright test               # Chromium end-to-end browser verification
```

## Deployment & Extended Documentation
- [API Documentation](API_DOCUMENTATION.md)
- [Deployment Guide](DEPLOYMENT_GUIDE.md)
- [Project Audit](PROJECT_AUDIT.md)
- [Bug Fixes Log](BUG_FIXES.md)
- [New Features Summary](NEW_FEATURES.md)
- [Automated Test Results](TEST_RESULTS.md)
- [Changelog](CHANGELOG.md)
- [Project Viva Questions & Answers](VIVA_QUESTIONS.md)

## Future Scope
- Payment gateway webhook settlement & automated digital invoices
- Email/SMS delivery adapters (Nodemailer / Twilio) for password resets & booking reminders
- Live WebSocket / Server-Sent Events booking updates
