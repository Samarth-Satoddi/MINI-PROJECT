# Local Services Marketplace

Full-stack service marketplace built with **React 19 + Vite 8 + React Router 8** on the frontend and **Node.js + Express 5 + Mongoose 9 + MongoDB** on the backend, with JWT + `bcryptjs` authentication, role-based access control, admin provider approval, booking slot management, reviews, and provider notifications.

## Project Structure

- `src/` — React frontend (Vite SPA, `AuthContext`, `ProtectedRoute`, customer/provider/admin pages)
- `backend/` — Express 5 API server (`server.js`), Mongoose models (`models/`), auth middleware (`middleware/auth.js`), seeding (`seedProviders.js`), and test scripts (`testAuth.js`, `testFullSuite.js`, `testFeatures.js`)

## Environment Variables

### Frontend (`.env.example` → `.env.local` / Vercel)
- `VITE_API_URL` — Backend API base URL (e.g. `http://localhost:5000` locally, or your deployed Vercel backend URL in production)

### Backend (`backend/.env.example` → `backend/.env` / Vercel)
- `MONGODB_URI` — MongoDB connection string (local `mongodb://127.0.0.1:27017/localservices` or MongoDB Atlas URI)
- `TEST_MONGODB_URI` — Separate local database URI for tests (`mongodb://127.0.0.1:27017/localservices_test`)
- `ADMIN_API_KEY` — Secret key required in the `x-admin-key` header for `/admin` endpoints
- `JWT_SECRET` — Secret used to sign and verify JWT bearer tokens
- `JWT_EXPIRES_IN` — Token expiration window (default `7d`)
- `PORT` — Backend server port (default `5000`)
- `FRONTEND_URL` — Optional comma-separated list of allowed CORS frontend origins
- `APP_TIMEZONE` — Timezone used when validating booking dates/times (default `Asia/Kolkata`)

## Local Setup & Running

1. Install dependencies:
   ```bash
   npm install
   cd backend && npm install
   ```
2. Configure environment files from `.env.example` and `backend/.env.example`.
3. Seed sample providers into your local/target database:
   ```bash
   node backend/seedProviders.js
   ```
4. Start the backend API (`http://localhost:5000`) and frontend dev server (`http://localhost:5173`):
   ```bash
   node backend/server.js
   npm run dev
   ```

## Linting, Build & Tests

Always run tests against a dedicated **local test database** (`TEST_MONGODB_URI`, never production):

```bash
npm run lint
npm run build

# Seed test DB and run automated test suites
MONGODB_URI=mongodb://127.0.0.1:27017/localservices_test node backend/seedProviders.js
MONGODB_URI=mongodb://127.0.0.1:27017/localservices_test node backend/server.js
node backend/testAuth.js
node backend/testFullSuite.js
node backend/testFeatures.js
```
