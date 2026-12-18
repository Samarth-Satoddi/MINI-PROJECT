# API Documentation — Local Services Marketplace

Base URL (local): `http://localhost:5000`
Default Booking & Schedule Timezone: `Asia/Kolkata` (IST)

## Authentication Header Formats
- **User / Provider / Admin Account JWT:** `Authorization: Bearer <token>`
- **Legacy Admin Migration Key:** `x-admin-key: <ADMIN_API_KEY>`

---

## 1. Auth & Account Endpoints (`/api/auth`)

| Method | Endpoint | Access | Description |
|---|---|---|---|
| `POST` | `/api/auth/register` | Public | Register a `customer` or `provider` (`provider` starts `pending` verification). Returns `{ token, user, provider }`. |
| `POST` | `/api/auth/login` | Public | Authenticate active account and return JWT (`{ token, user, provider }`). Rejects inactive accounts (`403`). |
| `POST` | `/api/auth/forgot-password` | Public | Generate expiring (15-min) reset token hash cleanly without email enumeration (`devResetToken` shown only outside production). |
| `POST` | `/api/auth/reset-password` | Public | Verify valid unexpired token and update hashed password. |
| `GET` | `/api/auth/me` | Auth | Fetch current user profile (and linked provider profile if `role === "provider"`). |
| `PUT` | `/api/auth/profile` | Auth | Update `name`, `phone`, and `city`. |
| `PUT` | `/api/auth/change-password` | Auth | Verify `currentPassword` and set `newPassword`. |
| `GET` | `/api/auth/favourites` | Auth | List verified providers saved in user's `favouriteProviders`. |
| `PUT` | `/api/auth/favourites/:providerId` | Auth | Toggle bookmark for a verified provider; returns `{ isFavourite, favouriteProviders }`. |

---

## 2. Categories Endpoints (`/api/categories`)

| Method | Endpoint | Access | Description |
|---|---|---|---|
| `GET` | `/api/categories` | Public | List active service categories (seeding default categories automatically if empty). |

---

## 3. Providers Endpoints (`/api/providers`)

| Method | Endpoint | Access | Description |
|---|---|---|---|
| `GET` | `/api/providers` | Public | Query approved providers (`category`, `location`, `search`, `minPrice`, `maxPrice`, `minRating`, `availableDate`, `city`, `sort`, `paginated=true`, `page`, `limit`). |
| `GET` | `/api/providers/:id` | Public* | Get single approved provider with ratings breakdown & open slot summary (*owners/admin can inspect pending profiles). |
| `GET` | `/api/providers/:id/availability` | Public* | List availability slots for an approved provider. |
| `GET` | `/api/providers/me` | Provider | Fetch authenticated provider's own profile (any verification state). |
| `PUT` | `/api/providers/me` | Provider | Update profile fields, validated `profileImage`, `servicePrices`, or `availability` (rejects overlaps & prevents dropping slots with active bookings). |
| `POST` | `/api/providers/me/recurring-availability` | Provider | Generate future IST availability slots from weekday rules (`dayOfWeek`, `startTime`, `endTime`, `weeksAhead`). |
| `GET` | `/api/providers/me/analytics` | Provider | Return booking breakdown, completion rate, rating stats, monthly trends, and estimated earnings disclaimer. |
| `PUT` | `/api/providers/:id` | Provider (Owner) | Update own provider record. |
| `DELETE` | `/api/providers/:id` | Provider (Owner) | Delete own provider profile (`403` for non-owners). |
| `PUT` | `/api/providers/:id/availability` | Provider (Owner) | Replace availability schedule (subject to conflict & active booking guards). |
| `GET` | `/api/providers/:id/reviews` | Public | List non-hidden customer reviews for an approved provider. |
| `POST` | `/api/providers/:id/reviews` | Customer | Submit a 1–5 rating and comment for a `completed` booking belonging to the caller (one review per booking). |

---

## 4. Bookings Endpoints (`/api/bookings`)

| Method | Endpoint | Access | Description |
|---|---|---|---|
| `GET` | `/api/bookings` | Customer / Provider | List caller's own bookings (`status` filter optional). |
| `POST` | `/api/bookings` | Customer | Atomically reserve a verified provider's available future IST slot. Supports `x-idempotency-key` header or `idempotencyKey` body field (`201` created, `200` idempotent replay, `409` conflict). |
| `PUT` | `/api/bookings/:id` | Owner | Reschedule `pending`/`confirmed` booking to another available future IST slot (`409` preserves existing booking on failure) or edit notes. |
| `PUT` | `/api/bookings/:id/status` | Owner | Customer may set `cancelled`; Provider may set `confirmed`, `rejected` (`pending` -> `rejected`), `completed` (`confirmed` -> `completed`), or `cancelled` (`confirmed` -> `cancelled`). Cancellations & rejections release the reserved slot. |
| `DELETE` | `/api/bookings/:id` | Owner | Delete owned booking and release slot if non-completed. |

---

## 5. Reviews Moderation & Reply Endpoints (`/api/reviews`)

| Method | Endpoint | Access | Description |
|---|---|---|---|
| `PUT` | `/api/reviews/:id` | Customer (Author) | Edit own review rating and comment. |
| `PUT` | `/api/reviews/:id/reply` | Provider (Owner) | Post or edit official provider reply. |
| `POST` | `/api/reviews/:id/report` | Auth | Flag inappropriate review with reason for admin queue. |

---

## 6. Notifications Endpoints (`/api/notifications`)

| Method | Endpoint | Access | Description |
|---|---|---|---|
| `GET` | `/api/notifications` | Auth | List notifications where `recipientUserId` matches the logged-in user (max 100 latest). |
| `GET` | `/api/notifications/unread-count` | Auth | Return `{ unreadCount }` for logged-in user. |
| `PATCH` | `/api/notifications/:id/read` | Auth (Owner) | Mark single owned notification as read (`403` for another user's notification). |
| `PATCH` | `/api/notifications/read-all` | Auth | Mark all owned notifications as read. |
| `DELETE` | `/api/notifications/:id` | Auth (Owner) | Delete owned notification cleanly. |

---

## 7. Administrator Endpoints (`/api/admin`)

| Method | Endpoint | Access | Description |
|---|---|---|---|
| `POST` | `/api/admin/login` | Public | Sign in with an active `role: "admin"` account (`{ email, password }`). |
| `POST` | `/api/admin/verify` | Admin | Verify Bearer JWT or legacy `x-admin-key`. |
| `GET` | `/api/admin/stats` | Admin | Platform counts, status breakdowns, reported reviews, and monthly booking aggregations. |
| `GET` | `/api/admin/providers` | Admin | Filter/search providers (`status`, `search`, optional `paginated=true`). |
| `PUT`/`PATCH` | `/api/admin/providers/:id/verification` | Admin | Set provider verification status (`approved`, `rejected`, `suspended`, `pending`) with optional reason + audit log + notification. |
| `PATCH` | `/api/admin/providers/:id/{approve,reject,suspend,reactivate}` | Admin | Convenience status moderation endpoints. |
| `GET` | `/api/admin/customers` | Admin | List/search customers with per-customer booking counts. |
| `PATCH` | `/api/admin/customers/:id/status` | Admin | Activate or deactivate a customer account (`{ isActive: boolean }`). |
| `GET` | `/api/admin/bookings` | Admin | Paginated marketplace booking monitoring across all customers/providers. |
| `GET` | `/api/admin/export/{providers,bookings}` | Admin | Formula-sanitized downloadable CSV reports (`text/csv`). |
| `GET` | `/api/admin/reviews` | Admin | Inspect all or flagged (`?reported=true`) customer reviews. |
| `PATCH` | `/api/admin/reviews/:id/moderate` | Admin | Apply moderation action (`hide`, `unhide`, `dismiss_report`, `delete`). |
| `GET`/`POST`/`PATCH` | `/api/admin/categories` | Admin | List, create, or enable/disable marketplace categories. |
| `GET` | `/api/admin/logs` | Admin | Inspect recent administrative audit trail records. |
