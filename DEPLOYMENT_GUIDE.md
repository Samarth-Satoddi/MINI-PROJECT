# Deployment Guide — Local & Vercel Production Setup

## 1. Local Development Setup

### Prerequisites
- **Node.js:** v20+ recommended (verified on Node v24.15.0)
- **MongoDB:** Local MongoDB Server running on `mongodb://127.0.0.1:27017` OR a separate development MongoDB Atlas database (never run test suites against your production database).

### Environment Variables

**Root `.env` (Frontend Vite Build)** — see `.env.example`:
```env
VITE_API_URL=http://localhost:5000
```

**Backend `backend/.env` (Express API)** — see `backend/.env.example`:
```env
PORT=5000
MONGODB_URI=mongodb://127.0.0.1:27017/localservices
JWT_SECRET=replace_with_a_long_random_secret_min_32_chars
ADMIN_API_KEY=replace_with_a_strong_migration_admin_key
FRONTEND_URL=http://localhost:5173
```

> Note: Production deployments block missing `JWT_SECRET` when `VERCEL=1` or `NODE_ENV=production` to prevent insecure fallback keys.

### Provision an Individual Administrator Account
Create or promote a `role: "admin"` user before using email/password Admin Login:
```powershell
$env:ADMIN_EMAIL="admin@localservices.com"
$env:ADMIN_PASSWORD="StrongAdminPassword123!"
$env:ADMIN_NAME="Platform Administrator"
npm --prefix backend run create-admin
```

### Install & Start Locally
```powershell
# Terminal 1 — Backend API
npm --prefix backend install
npm --prefix backend start

# Terminal 2 — Frontend Dev Server
npm install
npm run dev
```

---

## 2. Vercel Deployment Architecture

The repository deploys cleanly as **two Vercel projects** from the same GitHub repository:

### A. Backend Project (`backend/`)
- **Root Directory:** `backend`
- **Entrypoint / Serverless Configuration (`backend/vercel.json`):** Routes incoming HTTP requests through `server.js` / `app.js` using `@vercel/node`, exporting Express `app` cleanly (`module.exports = app`) and reusing the cached MongoDB connection (`connectDB()`) across warm serverless invocations.
- **Required Vercel Environment Variables (Backend Project -> Settings -> Environment Variables):**
  - `MONGODB_URI`: Your MongoDB Atlas SRV string (include explicit database name path if needed and ensure TLS options cleanly).
  - `JWT_SECRET`: High-entropy 32+ character secret string (never reuse fallback secrets).
  - `ADMIN_API_KEY`: Strong migration admin key (for legacy fallback if enabled).
  - `FRONTEND_URL`: Comma-separated allowed browser origins (e.g., `https://your-frontend.vercel.app`).
- **MongoDB Atlas Network Access:** Ensure Vercel serverless egress IP access (e.g., `0.0.0.0/0`) is permitted in Atlas -> Security -> Network Access, and verify the Database User has `readWriteAnyDatabase` or `readWrite` permissions on the target database.

### B. Frontend Project (Repository Root)
- **Root Directory:** `.` (repository root)
- **Framework Preset:** `Vite` (`npm run build` outputs `dist/`)
- **SPA Refresh Handling (`vercel.json`):**
  ```json
  {
    "rewrites": [
      { "source": "/(.*)", "destination": "/index.html" }
    ]
  }
  ```
  Prevents `404` on direct navigation or browser refresh at nested URLs like `/provider/:id`, `/services`, `/bookings`, or `/admin`.
- **Required Vercel Environment Variable (Frontend Project):**
  - `VITE_API_URL`: Full `https://...` URL of your deployed backend Vercel project (without trailing slash).

---

## 3. Verification Checklist Before Going Live
1. Confirm `GET https://<your-backend>.vercel.app/` returns JSON with `{ status: "ok" }` (never `"Database is not connected"`).
2. Confirm `GET https://<your-backend>.vercel.app/api/providers` returns approved providers cleanly and respects CORS only from `FRONTEND_URL` / trusted preview patterns.
3. Verify hard browser refresh on deep URLs (`/provider/<id>`, `/services`, `/admin`) renders correctly.
4. Create an admin account via `create-admin` pointing to your production `MONGODB_URI` (or sign in via migration `ADMIN_API_KEY` if configured).
