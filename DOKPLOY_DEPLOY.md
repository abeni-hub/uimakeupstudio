# Deploying U & I Make Up Studio + BeautyOS on Dokploy

Repo: `https://github.com/abeni-hub/uimakeupstudio` (branch: `integrated`)

Deploy **3 applications** plus Postgres (do **not** expose port `5432` on the host — connect internally over `dokploy-network`) and reuse your existing Redis service (`common-cache-ha07kd`).

---

## 1. Backend API — `SaaS/backend` (Django DRF)
- **Build type:** Dockerfile (`Dockerfile`)
- **Build path / context:** `/SaaS/backend`
- **Container port:** `8000`
- **Health check path:** `/api/health/`
- **Persistent volume (REQUIRED):** Mount volume `beautyos-media` → **`/app/media`** so uploaded photos & videos survive redeploys.
- **Environment variables:**
  ```env
  DJANGO_SECRET_KEY=<generate-50-plus-random-chars>
  DJANGO_DEBUG=False
  DJANGO_ALLOWED_HOSTS=api.yourdomain.com,beautyos-backend
  CORS_ALLOWED_ORIGINS=https://admin.yourdomain.com,https://yourdomain.com
  CSRF_TRUSTED_ORIGINS=https://api.yourdomain.com,https://admin.yourdomain.com
  DATABASE_URL=postgres://<user>:<password>@<postgres-service-name>:5432/beautyos
  REDIS_URL=redis://common-cache-ha07kd:6379/1
  CATALOG_CACHE_TTL=30
  DRF_NUM_PROXIES=1
  ENABLE_DEMO_ACCOUNTS=False
  GUNICORN_WORKERS=3
  GUNICORN_THREADS=4
  ```
- **Domains:** `https://api.yourdomain.com` → port `8000` (Certificate: `letsencrypt`).
- **One-time initial seed** (run inside the backend container terminal once deployed):
  ```bash
  python manage.py seed_beautyos
  ```
  Then immediately change all seeded user passwords (or create your real owner account and remove demo users) before sharing the live site.
- **Backups:** Enable daily PostgreSQL backups in Dokploy (**Database → Backups**).

---

## 2. Admin Dashboard — `SaaS` (React + Vite SPA on Nginx)
- **Build type:** Dockerfile (`Dockerfile`)
- **Build path / context:** `/SaaS`
- **Container port:** `80`
- **Build-time environment variables (Vite bakes these into the bundle):**
  ```env
  VITE_API_URL=https://api.yourdomain.com/api
  VITE_PUBLIC_SITE_URL=https://yourdomain.com
  VITE_ENABLE_DEMO_LOGIN=false
  ```
- **Domains:** `https://admin.yourdomain.com` → port `80` (Certificate: `letsencrypt`).

---

## 3. Public Website — `/` (Next.js 16 standalone)
- **Build type:** Dockerfile (`Dockerfile`)
- **Build path / context:** `/`
- **Container port:** `3000`
- **Environment variables:**
  ```env
  BEAUTYOS_API_URL=http://<backend-dokploy-service-name>:8000/api
  BEAUTYOS_TENANT_SLUG=uandimakeup
  ```
  *(Using the internal Docker service name over `dokploy-network` avoids extra TLS round-trips!)*
- **Domains:** `https://yourdomain.com` → port `3000` (Certificate: `letsencrypt`).

---

## Scaling Notes
- **Gunicorn threaded workers (`gthread`, 3×4 = 12 concurrent requests)** prevent uploaded video streams from blocking bookings or admin API calls.
- **Catalog caching:** `PublicCatalogView` caches in Redis for `30s` and **clears immediately** whenever Services, Packages, Website Media, or Settings are edited in Admin.
- **Future upgrade (10–100+ salons):** Swap Django `default_storage` to Cloudflare R2 / AWS S3 (`django-storages`) so media streams directly from a CDN instead of through Django.
