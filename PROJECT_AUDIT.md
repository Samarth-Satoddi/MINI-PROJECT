# Project Audit Report — Local Services Marketplace

**Repository:** `https://github.com/Samarth-Satoddi/MINI-PROJECT`
**Stack:** React 19 + Vite 8 + React Router 8 | Node.js + Express 5 + Mongoose 9 | MongoDB Atlas | JWT + bcryptjs | Vercel

---

## Audit & Remediation Summary Table

| # | Severity | Area | Finding / Issue | Resolution & Status |
|---|---|---|---|---|
| 1 | Critical | Security & Deployment | Production serverless DB failures / uncached Mongoose connection | Fixed via cached `connectDB()` in `backend/config/db.js`, middleware `ensureDatabaseConnection`, and Atlas URI / `0.0.0.0/0` allowlist docs. **Resolved** |
| 2 | Critical | Security | JWT fallback secret risk if env omitted in production | Enforced non-production-only fallback in `backend/config/env.js` (exits on production without `JWT_SECRET`). **Resolved** |
| 3 | Critical | Booking Integrity | Concurrent / duplicate / overlapping slot reservation races | Atomic `Provider.findOneAndUpdate` locking `availability.$.isAvailable` + `activeSlotLocks` overlap check + idempotency key unique index (`bookingService.js`). **Resolved** |
| 4 | High | Booking Integrity | `rescheduleBookingFlow` allowed moving into unscheduled times outside `provider.availability` | Removed fallback unscheduled branch; rescheduling now requires an available slot in `provider.availability` and preserves original booking on `409`. **Resolved** |
| 5 | High | Authorization | Shared `x-admin-key` lacked individual admin accountability and audit trail | Added `role: "admin"` user login (`POST /api/admin/login`, `scripts/createAdmin.js`) and `AdminLog` collection while keeping timing-safe migration key support. **Resolved** |
| 6 | High | Booking Integrity | Providers could overwrite availability and drop slots tied to active bookings | Added `validateAvailabilityAgainstActiveBookings()` blocking deletion of `pending`/`confirmed` booked slots (`409 Conflict`). **Resolved** |
| 7 | High | Security | NoSQL operator injection, ReDoS / unescaped search regex, and IDOR vectors | Added recursive `sanitizeInputs`, `escapeRegExp`, strict ownership guards on bookings/providers/notifications/reviews. **Resolved** |
| 8 | High | Exports / Admin | CSV reports could expose spreadsheet formula injection (`=`, `+`, `-`, `@`) | Added `sanitizeCsvCell()` prefixing formula characters on CSV export endpoints. **Resolved** |
| 9 | Medium | Frontend Auth | `handleAuthResponseStatus(res.status)` expected a `Response` object instead of status code | Updated `src/config/api.js` to accept either `Response` or HTTP numeric code cleanly. **Resolved** |
| 10 | Medium | Frontend React 19 | ESLint `react-hooks/set-state-in-effect` and compiler memoization warnings | Refactored effects across dashboard, profile, search, navbar, and booking form cleanly (0 ESLint errors). **Resolved** |
| 11 | Medium | Architecture & Naming | Monolithic 1,549-line `backend/server.js` and legacy `Event*` frontend file names | Modularized `backend/` into 8 structured layers; renamed `Event*` modules to `Provider*`/`ServicesPage`; deleted unused `public/icons.svg` & updated `public/favicon.svg`. **Resolved** |
| 12 | Low | UI Contrast & Cards | Unstyled `.auth-card-wide` and dark `.footer h3/h4` headings against green background | Added responsive framed `.auth-card` styles, crisp `#ffffff` footer headings, and full Light/Dark theme support. **Resolved** |

---

## Remaining External / Manual Steps Notice
- Production Vercel environment variables (`MONGODB_URI`, `JWT_SECRET`, `ADMIN_API_KEY`, `FRONTEND_URL` on backend; `VITE_API_URL` on frontend) and GitHub push / Vercel redeploy require explicit approval before running.
- Run `npm --prefix backend run create-admin` pointing to your production Atlas database when you want to log in with an individual admin email/password in production.
