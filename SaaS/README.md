# BeautyOS — Full-Stack Salon Management SaaS

Multi-tenant beauty salon & makeup studio SaaS built with **Django 5.2 + Django REST Framework + PostgreSQL** and **React 18 + Vite + TypeScript + Tailwind CSS**.

> **Note:** The legacy `supabase/` folder is kept archived as reference only; the application no longer uses Supabase.

## Features
- **Strict multi-tenancy & RBAC** across 11 roles (`platform_owner`, `salon_owner`, `general_manager`, `branch_manager`, `receptionist`, `hair_stylist`, `nail_technician`, `makeup_artist`, `inventory_manager`, `accountant`, `hr_manager`).
- **Invite-only staff onboarding** (single-use signed invite links) + self-service new-salon workspace registration.
- **Appointments** with true **interval overlap prevention** inside database row locks.
- **Orders & POS** with server-computed `Decimal` totals, commission assignment, automatic inventory deduction ledger, split payments, loyalty points, and printable receipts.
- **Packages** that automatically record paid Orders & Payments and redeem sessions atomically.
- **Payroll** supporting `monthly`, `daily`, `hourly`, and `commission` pay types, editable draft bonuses/deductions, approval guard, and automatic `salaries` expense posting on payment.
- **Finance & Reports** with real collected payment totals, cross-period outstanding balances, staff performance (by real name), payment-method breakdown, and CSV export.
- **Platform Admin Console** strictly gated by `IsPlatformOwner`, exact major-USD MRR math, tenant provisioning/suspension/subscriptions, plans, analytics, audit logs, and support tickets.
- **Public Website API** ready for `uimakeupstudio`:
  - `GET /api/public/<slug>/catalog/`
  - `POST /api/public/<slug>/bookings/` (rate-limited, creates appointment + in-app notification)
- **OpenAPI / Swagger UI:** `http://127.0.0.1:8000/api/docs/`

## Quick Start (Local PostgreSQL 18)

### 1. Backend (`SaaS/backend`)
```powershell
cd SaaS\backend
copy .env.example .env   # set DB_PASSWORD (and optionally DB_NAME=beautyos)
.\.venv\Scripts\python.exe manage.py migrate
.\.venv\Scripts\python.exe manage.py seed_beautyos
.\.venv\Scripts\python.exe manage.py runserver 8000
```

Create the database once in PostgreSQL if it does not exist:
```sql
CREATE DATABASE beautyos;
```

### 2. Optional Docker Compose Fallback (Postgres 18 + Django)
```powershell
cd SaaS
docker compose up --build
```
Then seed once:
```powershell
docker compose exec backend python manage.py seed_beautyos
```

### 3. Frontend (`SaaS`)
```powershell
cd SaaS
copy .env.example .env
npm install
npm run dev
```

## Verification
```powershell
# Backend tests (can use Postgres directly, or SQLite for quick offline runs):
$env:USE_SQLITE_FOR_TESTS='1'; .\SaaS\backend\.venv\Scripts\python.exe SaaS\backend\manage.py test core

# Frontend typecheck & production build:
cd SaaS; npm run typecheck; npm run build
```

## Demo Accounts (seeded by `seed_beautyos`, dev-only via `ENABLE_DEMO_ACCOUNTS=True`)
- Platform Owner: `superadmin@beautyos.app`
- U and I Make Up Studio (Kolfe, Addis Ababa, `ETB`): `owner@uandimakeup.com`, `manager@uandimakeup.com`, `receptionist@uandimakeup.com`, `artist@uandimakeup.com`, `accountant@uandimakeup.com`
- Lumière Hair & Nails (2nd tenant for isolation testing): `owner@lumieresalon.com`
- Default dev password: `Demo-BeautyOS-2026` (never enable `ENABLE_DEMO_ACCOUNTS` in production).
