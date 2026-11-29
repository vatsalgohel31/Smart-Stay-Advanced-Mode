# Smart Stay — Society Gate Management PWA

Mobile-first, real-time Society Gate & Community Management platform built with **React (Vite) + Tailwind CSS + Framer Motion + Recharts + Zustand + React Query** on the frontend and **Node.js + Express + Socket.io + PostgreSQL + Prisma ORM + Zod + JWT httpOnly cookies** on the backend.

## Folder Structure

```text
├── index.html                  # Fonts (Inter, Space Grotesk, JetBrains Mono) + PWA meta
├── package.json                # Full-stack scripts (dev, build, start, prisma:generate, db:seed)
├── vite.config.ts              # Vite + Tailwind v4 + VitePWA manifest/Workbox config
├── public/                     # PWA icons (192x192, 512x512, maskable, apple-touch-icon, svg)
├── src/                        # Root Vite entry bridge & CSS token stylesheet
│   ├── index.css               # Design token CSS variables, dark/light themes, status colors
│   ├── main.tsx
│   └── App.tsx
├── client/
│   ├── .env.example            # VITE_API_URL, VITE_SOCKET_URL
│   ├── tailwind.config.ts      # Tailwind theme extensions referencing CSS tokens
│   └── src/
│       ├── types/api.ts        # Shared DTO interfaces
│       ├── lib/                # api.ts (httpOnly cookie + refresh), schemas.ts (Zod), socket.ts, notifications.ts
│       ├── hooks/              # usePWAInstall.ts, useOnlineStatus.ts
│       ├── store/              # useAppStore.ts (Zustand auth, theme, sidebar, toasts, confirm)
│       ├── components/         # Layout.tsx, ui/Feedback.tsx, ui/OtpCodeInput.tsx
│       └── pages/              # LoginPage, RegisterPage, GuardPortal, ResidentPortal, AdminPortal
└── server/
    ├── .env.example            # DATABASE_URL, JWT_ACCESS_SECRET, JWT_REFRESH_SECRET, OTP_PROVIDER
    ├── prisma.config.ts        # Prisma 7 CLI datasource config
    ├── prisma/
    │   ├── schema.prisma       # PostgreSQL schema (users, flats, registration_requests, visitors, notices, messages, polls, poll_options, poll_votes, complaints)
    │   └── seed.ts             # Demo flats, Admin, Guard, Residents, passes, notices, polls, complaints
    └── src/
        ├── app.ts              # Helmet, CORS, rate limiters, API routes, central error handler
        ├── socket.ts           # Socket.io JWT cookie auth + role/flat rooms + realtime emitters
        ├── config/env.ts
        ├── db/store.ts         # Persistent server store for local/container dev
        ├── middleware/         # auth.ts (JWT cookies + role/flat ownership), validate.ts, errorHandler.ts
        ├── routes/             # auth.routes.ts, guard.routes.ts, resident.routes.ts, admin.routes.ts
        ├── utils/              # gateRules.ts & gateRules.test.ts (node:test)
        └── validators/         # schemas.ts (Zod)
```

## Local Setup & Database

1. Configure environment variables:
   - Copy `.env.example` -> `.env` (or `server/.env.example` -> `server/.env` and `client/.env.example` -> `client/.env`).
2. Generate Prisma Client & migrate PostgreSQL:
   ```bash
   npx prisma generate --schema=server/prisma/schema.prisma
   npx prisma migrate dev --schema=server/prisma/schema.prisma
   npm run db:seed
   ```
3. Start development server (`http://localhost:3000`):
   ```bash
   npm run dev
   ```
4. Run unit tests & type checks:
   ```bash
   npx tsx --test server/src/utils/gateRules.test.ts
   npm run lint
   npm run build
   ```

## Demo Credentials

- **Admin** (`/login` -> Admin): `admin@smartstay.app` / `admin123`
- **Guard** (`/login` -> Guard): `GRD-01` / PIN `4321`
- **Resident** (`/login` -> Resident): Flat `A-101` / Phone `9876543210` / Dev OTP `123456`
- **Pre-approved 6-digit Guest Pass**: `482910` (Meera Nair, Flat `A-101`, expires in 24h, single-use)

## Socket.io Realtime Events

- `visitor:request` -> Flat room + Guard/Admin rooms
- `visitor:updated` -> Flat room + Guard/Admin rooms
- `notice:created`, `notice:deleted` -> All connected authenticated users
- `message:created`, `message:deleted` -> All connected authenticated users
- `poll:created`, `poll:voted`, `poll:closed` -> All connected authenticated users
- `complaint:created`, `complaint:updated` -> Flat room + Admin room
- `registration:updated` -> Admin room

## Deployment (Vercel + Render / Railway)

- **Backend & PostgreSQL (Render or Railway)**:
  1. Provision a PostgreSQL database and set `DATABASE_URL`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `CLIENT_ORIGIN` (your Vercel URL), and `NODE_ENV=production`.
  2. Build command: `npm install && npm run prisma:generate && npm run build`.
  3. Start command: `npm start` (`tsx server.ts` or compiled `node`).
- **Frontend (Vercel)**:
  1. Set `VITE_API_URL` and `VITE_SOCKET_URL` to your Render/Railway backend URL.
  2. Build command: `npm run build`, Output directory: `dist` (`vercel.json` handles SPA rewrites).
