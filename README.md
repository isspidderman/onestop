# OneStop

India's unified college application workspace. A student builds one profile and one document vault, adds programmes from several universities to a basket, and fills each university's own application form in one place. OneStop pre-fills what it already knows, shows exactly what it filled and what it did not, and hands the finished application over to the university's official portal.

**What OneStop does not do.** It does not submit applications to universities on a student's behalf, bypass university portals or CAPTCHAs, or claim partnerships it does not have. Until a university integration exists, every application ends in a *student-assisted handoff*: the student submits on the official portal and records the official reference and acknowledgement in OneStop. The ₹20 OneStop fee is for using the platform; university application fees are paid to universities and are never OneStop revenue.

## What is in this MVP

| Area | Status |
| --- | --- |
| Dynamic form engine (config-driven forms, 15 field types, conditions, repeaters, multi-step, validation) | Done |
| Profile-to-form mapping (auto / missing / uncertain / conflict / edited, never invents values) | Done |
| Admin Form Studio (builder, preview with test profile, JSON, versioning, diff, publish, archive) | Done |
| Student auth (register, email verification, phone OTP, login, reset, sessions), admin TOTP MFA | Done |
| Google sign-in | **Not implemented** (env vars reserved) |
| Student profile (personal, guardian, Class 10/12 with subjects, exams, achievements) | Done |
| Document vault (private storage, signed short-lived links, scanning, access log, replace/delete) | Done |
| University discovery (filters, verified / unverified / demo labels, eligibility check) | Done |
| Basket, application workspace (autosave, conflict detection, progress), review copy, snapshots | Done |
| ₹20 platform fee (Razorpay + local test gateway), receipts, refunds, duplicate protection, webhooks | Done (Razorpay needs live keys to test end to end) |
| Student-assisted submission with evidence levels, status tracking (16 statuses) | Done |
| Notifications (in-app + email, reminders job), SMS OTP via MSG91 (needs DLT template) | Done |
| Admin dashboard (universities, programmes, forms, applications, payments, students, audit log, support, admins) with granular roles | Done |
| University staff portal, university API / partner submission adapters | Architecture only |
| Future revenue products (premium review, counselling, etc.) | Modelled, inactive |

Two fictional **demo universities** (Aravalli Institute of Technology, Konkan University) carry complete sample forms. Five real universities are listed as **unverified, listing-only** with no fees, deadlines or forms, because those facts must come from the universities themselves.

## Quick start

Requirements: Node 22+, PostgreSQL 15+.

```bash
cp .env.example .env
# set APP_SECRET and ENCRYPTION_KEY: openssl rand -base64 32
createdb onestop
npm install
npm run db:migrate
npm run db:seed      # demo data and demo accounts (development only)
npm run dev          # http://localhost:3000
```

Demo accounts created by the seed (development only):

- Student: `student@onestop.test` / `OneStop-demo-2027`
- Super admin: `admin@onestop.test` / `OneStop-demo-2027`, plus a TOTP code from the secret in `SEED_ADMIN_TOTP_SECRET` (printed by the seed if you leave it empty)

In development, emails and OTPs are printed to the server console, and payments use a built-in test gateway that is refused in production.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` / `build` / `start` | Next.js |
| `npm run db:migrate` | Apply SQL migrations in `drizzle/` |
| `npm run db:seed` | Roles, permissions, products; demo data outside production |
| `npm run db:reset` | Drop and rebuild a **local** database (refuses non-local hosts) |
| `npm run admin:create -- --email you@org --role publisher_admin` | Create an admin (MFA enrolled at first sign-in) |
| `npm run jobs:reminders` | Deadline, idle and handoff reminders (idempotent; run on a schedule) |
| `npm run lint` / `typecheck` | ESLint / TypeScript |
| `npm run test:unit` | Form engine unit tests |
| `npm run test:api` | API flow and attack tests (needs the app running on :3000 with seed data) |
| `npm run test:e2e` | Playwright, desktop and mobile (needs the app running) |

## Documentation

- [Architecture](docs/ARCHITECTURE.md): stack, data model, form engine, mapping, versioning, payments, submission adapters
- [Security assessment](docs/SECURITY.md): controls against OWASP Top 10 / API Top 10, DPDP and minors, residual risks
- [Bug report](docs/BUG_REPORT.md): issues found by testing, with fixes and retests
- [Deployment](docs/DEPLOYMENT.md): environment, migrations, storage, scanning, Razorpay webhooks, backups, monitoring
- [Costs](docs/COSTS.md): hosting and maintenance estimate

The earlier Vite prototype is kept in `legacy-vite-prototype/` for reference and is not built.
