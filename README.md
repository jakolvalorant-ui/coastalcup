# Coastal Cup POS & Business Management System

Enterprise-grade real-time Point of Sale and business management platform for **Coastal Cup** café and snack shop.

## Tech Stack

| Layer | Technology |
|-------|------------|
| Frontend | React 18, Vite, Tailwind CSS, Framer Motion, Zustand, Recharts |
| Backend | Node.js, Express.js, JWT Auth |
| Database | Supabase PostgreSQL (production) or Local JSON (development) |
| Deployment | Vercel (frontend), Render/Railway (backend) |

## Features

### Core
- **Admin Dashboard** — Real-time sales, revenue, orders, inventory alerts, charts (starts at zero for new business)
- **Menu Management** — Categories: Premium Coffee, Non-Coffee, Rice Meals, Snacks
- **Inventory** — Stock tracking, low-stock alerts, auto-deduction on sales
- **Cashier POS** — Touch-optimized, hot/iced, discounts, multi-payment
- **User Roles** — Admin (full access) & Cashier (POS only)
- **Authentication** — Login, register cashiers, forgot/reset password, profile settings

### Bonus
- Loyalty rewards (earn/redeem, QR scanning)
- QR payments (GCash, Maya)
- Receipt email + PDF
- Offline mode + PWA
- Dark/light theme
- Notification center
- Order history + refunds
- Audit logs
- Backup & restore (JSON/CSV)

## Quick Start (Local Development)

Use Node.js 22.12 or newer.

### One-command setup

```bash
npm run install:all
cd backend && cp .env.example .env && npm run seed -- --force
```

In two terminals:

```bash
npm run dev:backend   # http://localhost:5000
npm run dev           # http://localhost:5173
```

From the repository root, `npm install` installs the frontend workspace;
`npm run build` creates the production frontend and `npm run preview` serves it
locally. Run `npm run install:all` to install both frontend and backend.

### 1. Backend

```bash
cd backend
npm install
cp .env.example .env
npm run seed -- --force   # menu + inventory (optional)
npm run dev
```

API runs at `http://localhost:5000`

**Default admin (local mode):**
- Email: `admin@coastalcup.com`
- Password: `admin123`

**Sample loyalty customer (after seed):** `CC-MARIA001`

### 2. Frontend

```bash
cd frontend
npm install
npm run dev
```

App runs at `http://localhost:5173`

Run backend authentication integration tests from the repository root with
`npm test --prefix backend`.

For Supabase realtime on the dashboard, set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in `frontend/.env`. Without them, the app polls every 3 seconds.

## Production Setup (Supabase)

1. Create a [Supabase](https://supabase.com) project
2. Run `database/schema.sql` in the SQL Editor
3. Run `database/migrations/003_normalize_user_emails.sql` to normalize account
   emails and enforce case-insensitive uniqueness. Resolve any duplicate emails
   the migration reports before retrying it.
4. Copy URL and service role key to `backend/.env`:
   ```
   SUPABASE_URL=https://xxx.supabase.co
   SUPABASE_SERVICE_KEY=eyJ...
   ```
5. Deploy backend to Render/Railway with env vars
6. Deploy to Vercel with `VITE_API_URL=https://your-api.com/api`. The repository
   root is configured to build `frontend/dist`; alternatively, set Vercel's
   Root Directory to `frontend` and use its Vite project configuration.

## Environment Variables

### Backend (`backend/.env`)
See `backend/.env.example`

### Frontend (`frontend/.env`)
```
VITE_API_URL=https://your-api.onrender.com/api
```

## Project Structure

```
coastal-cup-pos/
├── backend/          # Express API
├── frontend/         # React Vite app
├── database/         # Supabase SQL schema
└── README.md
```

## License

Proprietary — Coastal Cup © 2026
