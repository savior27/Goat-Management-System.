# Agaro Goat Farm Management System (AGFMS)

Offline-ready Progressive Web App and API foundation for livestock, breeding, veterinary, nutrition, and financial operations at Agaro Goat Farm, Ethiopia.

## Architecture Overview

```text
goat_mana/
├── backend/                 # Express 5 + TypeScript + Prisma ORM + PostgreSQL
│   ├── prisma/
│   │   ├── schema.prisma    # Full AGFMS livestock, breeding, vet, feed, weight & finance schema
│   │   ├── migrations/      # Versioned PostgreSQL migrations, CHECK constraints & anti-cycle triggers
│   │   ├── DATABASE.md      # Detailed ER diagram, table dictionary & indexing strategy
│   │   └── seed.ts          # Idempotent development herd, operations & staff seed script
│   └── src/
│       ├── config/          # Zod-validated env + Prisma singleton
│       ├── middleware/      # JWT auth, role authorization, Zod validation, error handling
│       ├── modules/         # Modular endpoints (health, auth, settings, registry)
│       ├── routes/          # Versioned /api/v1 router
│       └── utils/           # Scrypt password crypto, AppError, logger
└── frontend/                # React 19 + TypeScript + Tailwind CSS v4 + PWA + IndexedDB
    ├── public/              # manifest.webmanifest, sw.js, SVG PWA icons
    └── src/
        ├── components/      # Responsive AppShell, Sidebar, Topbar, MobileBottomNav, reusable UI kit
        ├── config/          # 14-module navigation registry
        ├── context/         # AuthContext + NetworkContext (online/offline + sync queue)
        ├── i18n/            # English (en) & Amharic (am / አማርኛ) translations
        ├── lib/             # Typed IndexedDB store, API client, PWA registration
        └── modules/         # Dashboard, Settings, Login, and Module blueprint pages
```

## Setup & Database Configuration

1. Configure `backend/.env` (copy from `backend/.env.example`) with your PostgreSQL credentials and strong `JWT_SECRET`:
   ```env
   DATABASE_URL="postgresql://postgres:YOUR_PASSWORD@localhost:5432/agfms?schema=public"
   JWT_SECRET="your-random-32-plus-character-secret"
   ```
2. Create the PostgreSQL database `agfms` if it does not already exist, then generate Prisma Client and apply migrations:
   ```bash
   npm --workspace=backend run prisma:generate
   npm --workspace=backend run prisma:migrate
   ```
3. Seed development data (staff, farm settings, 10 goats with pedigree, breeding, health, feed, weight, finance, reminders):
   ```bash
   npm --workspace=backend run prisma:seed
   ```
   See [backend/prisma/DATABASE.md](backend/prisma/DATABASE.md) for the complete schema documentation and ER diagram.

## Running the Application

Start backend and frontend in separate terminals:

```bash
# Terminal 1 — Backend API (http://localhost:4000)
npm run dev:backend

# Terminal 2 — Frontend PWA (http://localhost:5173)
npm run dev:frontend
```

Build both workspaces for production:

```bash
npm run build
```

## Production deployment

The backend and frontend deploy as separate Vercel projects from their existing
workspace directories. Configure the backend with `NODE_ENV=production`,
`DATABASE_URL`, a random `JWT_SECRET`, the frontend's exact origin in
`CORS_ORIGIN`, and `UPLOAD_STORAGE=r2` plus the R2 credentials listed in
`backend/.env.example`. Configure the frontend's `VITE_API_BASE_URL` to the
deployed backend's `/api/v1` URL. `.vercelignore` files exclude local
environment files from CLI deployments; `.gitignore` excludes them from Git.

Apply schema changes with `npm --workspace=backend run prisma:migrate:deploy`.
Create only the initial administrator with
`npm --workspace=backend run prisma:seed-admin`, setting
`SEED_ADMIN_EMAIL`, `SEED_ADMIN_NAME`, and a unique
`SEED_ADMIN_PASSWORD` (14–128 characters) in the command environment. This
production-safe script does not seed demonstration staff or farm records and
does not modify an existing account.

Free hosting plans can sleep or impose usage, retention, recovery, and support
limits. They are suitable for a low-traffic pilot, not an uptime-guaranteed or
backup-backed production service. In particular, Render's current free web
services use ephemeral disks and its free PostgreSQL expires after 30 days.
