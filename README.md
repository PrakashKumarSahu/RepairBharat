# RepairBharat

> **Multi-role repair shop ERP & customer booking platform for India** — single-shop-first onboarding, expandable multi-branch support, GST-compliant invoicing (CGST/SGST & inter-state IGST), live QR ticket tracking, spare-parts inventory, and technician workflows packaged for Docker.

---

## Table of Contents

1. [What It Does](#what-it-does)
2. [Architecture Overview](#architecture-overview)
3. [Tech Stack & Installed Packages](#tech-stack--installed-packages)
4. [Project Structure](#project-structure)
5. [Prerequisites](#prerequisites)
6. [Quick Start (Docker Production / Local Stack)](#quick-start-docker-production--local-stack)
7. [Local Development & Verification](#local-development--verification)
8. [Environment Variables](#environment-variables)
9. [API Reference](#api-reference)
10. [Frontend Data & UI Layer](#frontend-data--ui-layer)
11. [Key Configuration Files](#key-configuration-files)
12. [Extending the System](#extending-the-system)

---

## What It Does

RepairBharat serves three roles cleanly from one authentication flow:

| Role | Experience & Capabilities |
|---|---|
| **Shop Owner** | Auto-bootstraps a ready-to-use default Organization + Branch at registration; manage walk-in & booked tickets, assign verified technicians, approve/reject technician join requests, adjust spare-parts inventory inline (`+1/-1`), generate B2B GST invoices (or standalone manual invoices), mark invoices Paid, export CSVs, review Recharts analytics, inspect tenant-scoped Audit Logs, and edit shop/branch details & GSTIN from Account Settings. Multi-branch expansion stays neatly tucked under a subtle **Add another branch** action. |
| **Technician** | Registers independently without needing to know exact shop names upfront. Unlinked technicians see a unified **Find & Join a Repair Shop** search banner; once approved, they manage assigned/shop job queues, record diagnostics, capture standalone/ticket GST invoices, track estimated incentives, and update their skills/experience profile safely. |
| **Customer** | Discovers nearby workshops sorted by real GPS Haversine proximity (plus cached OpenStreetMap/Google Places directory discovery), contacts workshops or books repairs directly (with quick-fill from their saved **Device Vault**), tracks live milestones via shareable QR pages (`/track/<ticket_number>`), cancels pre-repair bookings, and submits 1–5 star ratings/reviews that update branch ratings. |

---

## Architecture Overview

```
┌──────────────────────────────────────────────────────────┐
│                     Docker Compose                        │
│                                                          │
│  ┌──────────────┐   ┌────────────────┐   ┌────────────┐ │
│  │  Postgres 17 │◄──│ Django 6 + DRF │◄──│   Nginx    │ │
│  │ (127.0.0.1:  │   │  Gunicorn x3   │   │ + React 19 │ │
│  │    5432)     │   │  (:8000 API)   │   │  (:8001)   │ │
│  └──────────────┘   └────────────────┘   └────────────┘ │
│                            │                             │
│                 WhiteNoise (Brotli/gzip)                 │
│                   serves /static/ assets                 │
└──────────────────────────────────────────────────────────┘
```

### Key Architectural Patterns

- **Tenant-Scoped Security & Transactional Services**: Complex mutations (`accounts/services.py`, `repairs/services.py`, `billing/services.py`, `organizations/services.py`) run inside `@transaction.atomic` blocks with row-level inventory locking (`select_for_update`), strict role/organization ownership guards (`core/permissions.py`), and sanitized public tracking payloads.
- **Single-Flight JWT Refresh**: The frontend Axios instance (`src/services/api.jsx`) stores both access and refresh tokens, transparently unwraps DRF `PageNumberPagination` responses for list queries (while preserving metadata via `fetchPaginated()`), and coordinates single-flight `/api/token/refresh/` retries on HTTP 401.
- **Compile-Time Tailwind CSS v4 & PWA**: Styles are compiled at build time via `@tailwindcss/vite` (`src/index.css` `@theme` tokens) with valid offline PWA assets (`public/manifest.json`, `public/sw.js`, `public/icons/`).
- **Modular Frontend**: Dashboards (`ShopOwnerDashboard`, `TechnicianDashboard`, `CustomerDashboard`) are thin orchestrators backed by React Query hooks (`src/hooks/useRepairData.js`), `react-hook-form` + `zod` validated forms, `@tanstack/react-table` v9 (`DataTable.jsx`), `recharts`, `date-fns`, `lucide-react`, and `react-qr-code`.

---

## Tech Stack & Installed Packages

### Backend (`backend/requirements.txt`)

| Package | Version | Purpose |
|---|---|---|
| Django | `6.0.5` | Web framework & ORM |
| djangorestframework | `3.17.1` | REST API toolkit + built-in throttling |
| djangorestframework-simplejwt | `5.5.1` | JWT authentication (60m access, 7d refresh) |
| django-cors-headers | `4.9.0` | Explicit origin CORS allowlist |
| django-filter | `>=24.3` | Declarative queryset filtering |
| drf-spectacular | `>=0.28` | OpenAPI 3 schema + Swagger UI (`/api/docs/`) |
| whitenoise[brotli] | `>=6.9` | Compressed static asset serving via `STORAGES` |
| psycopg2-binary | `2.9.12` | PostgreSQL driver |
| gunicorn | `23.0.0` | Production WSGI server |
| requests | `>=2.32` | Fast2SMS dispatch & OpenStreetMap/Google workshop discovery |

### Frontend (`frontend/package.json`)

| Package | Version | Purpose |
|---|---|---|
| `react` / `react-dom` | `^19.3.1` | UI runtime |
| `vite` / `@vitejs/plugin-react` | `^8.3.4` / `^6.1.2` | Bundler & manual code splitting |
| `tailwindcss` / `@tailwindcss/vite` | `^4.3.5` | Compile-time CSS tokens, animations & print rules |
| `@tanstack/react-query` | `^5.105.1` | Server state caching & background sync |
| `@tanstack/react-table` | `^9.3.1` | Headless sorting, search & pagination tables (`useTable`) |
| `react-hook-form` + `@hookform/resolvers` | `^7.91.0` / `^7.0.1` | Forms with `useWatch` & `useFieldArray` |
| `zod` | `^4.6.7` | Schema validation (`z.coerce.number()` for numeric inputs) |
| `recharts` | `^3.10.1` | Analytics pie & bar charts inside `ResponsiveContainer` |
| `lucide-react` | `^1.66.0` | Tree-shaken offline-ready SVG icons |
| `date-fns` | `^4.4.0` | Safe date parsing & formatting (`parseISO`, `isValid`, `format`) |
| `react-qr-code` | `^2.2.0` | Client-side QR code SVG rendering |
| `react-hot-toast` | `^2.6.1` | Single root toast manager in `main.jsx` |
| `axios` | `^1.20.0` | HTTP client with JWT refresh interceptor |
| `react-router-dom` | `^7.18.4` | SPA routing |

---

## Project Structure

```
RepairBharat/
├── docker-compose.yml              # Postgres 17 + Django Gunicorn + Nginx SPA proxy w/ healthchecks
├── DEPLOYMENT.md                   # Production deployment notes
├── backend/
│   ├── Dockerfile
│   ├── entrypoint.prod.sh          # set -e; collectstatic -> migrate -> gunicorn
│   ├── requirements.txt
│   ├── seed_data.py                # Sample dataset seeder (owner1, tech1, customer1)
│   ├── RepairBharat/
│   │   ├── settings.py             # Env-driven config, STORAGES, REST_FRAMEWORK, LOGGING, JWT
│   │   └── urls.py                 # App URL includes, /api/health/, /api/schema/, /api/docs/
│   ├── accounts/                   # CustomUser, profiles, signals, services.py (shop bootstrap), auth APIs
│   ├── analytics/                  # KPI, revenue trend, status summary, tech performance, low stock
│   ├── billing/                    # GSTInvoice (ticket + manual branch-linked), services.py, CSV export
│   ├── core/                       # ActivityLog (org-scoped), audit helper, permissions, E2E APITestCase suite
│   ├── devices/                    # Customer device vault (tenant-scoped)
│   ├── inventory/                  # Branch spare parts + FilterSet
│   ├── notifications/              # In-app notifications + Fast2SMS integration
│   ├── organizations/              # Organization & Branch CRUD, Haversine distance, OSM/Google discovery
│   ├── providers/                  # Technicians, skills, /api/providers/me/, shop join requests
│   ├── repairs/                    # RepairOrder, History, RepairReview, services.py, public tracker, CSV export
│   └── workflow/                   # Configurable Kanban pipeline stages
└── frontend/
    ├── Dockerfile                  # Multi-stage Node 20 (npm ci + vite build) -> Nginx Alpine
    ├── nginx.conf                  # gzip, 10MB body limit, immutable /assets/ cache, /api & /accounts proxy
    ├── vite.config.js              # @tailwindcss/vite, dev proxy, manualChunks
    ├── index.html
    ├── public/                     # manifest.json, sw.js, favicon.svg, PNG PWA icons
    └── src/
        ├── main.jsx                # QueryClientProvider + BrowserRouter + root Toaster
        ├── App.jsx                 # ErrorBoundary + routes + NotFound fallback
        ├── index.css               # Tailwind v4 @theme tokens, animations, #invoice-print-area print CSS
        ├── services/               # api.jsx (single-flight refresh + unwrap), userContext.js, contexts.jsx
        ├── hooks/                  # useRepairData.js (ShopOwner, Technician, Customer, Devices, AuditLog)
        ├── utils/                  # status.js (stage labels/colors, formatRupee)
        ├── components/
        │   ├── analytics/          # AnalyticsDashboard.jsx, AuditLogTab.jsx
        │   ├── billing/            # BillingTab.jsx, CreateInvoiceModal.jsx, ManualInvoiceModal.jsx, InvoicePrintView.jsx
        │   ├── branches/           # LocationControlPanel.jsx, WorkshopsExplorerTab.jsx, BookingModal.jsx, CreateBranchModal.jsx
        │   ├── inventory/          # InventoryTab.jsx, AddInventoryModal.jsx
        │   ├── layout/             # Navbar.jsx, Sidebar.jsx, ProfileSettingsModal.jsx
        │   ├── technicians/        # ShopJoinBanner.jsx
        │   ├── tickets/            # TicketCard.jsx, WalkinModal.jsx, StageTransitionModal.jsx, ReviewModal.jsx, QrSuccessModal.jsx
        │   └── ui/                 # DataTable.jsx, Modal.jsx, Pagination.jsx, Skeleton.jsx, EmptyState.jsx, StatusBadge.jsx, Spinner.jsx
        └── pages/
            ├── login.jsx, Signup.jsx, TrackTicket.jsx, DeviceManagement.jsx, NotFound.jsx
            └── dashboard/          # ShopOwnerDashboard.jsx, TechnicianDashboard.jsx, CustomerDashboard.jsx
```

---

## Prerequisites

- **Docker** `24+` with **Docker Compose v2** (`docker compose`)
- For local non-Docker dev/testing:
  - **Python** `3.12+`
  - **Node.js** `20 LTS` / `22+`

---

## Quick Start (Docker Production / Local Stack)

1. **Clone and prepare environment config:**
   ```bash
   git clone https://github.com/PrakashKumarSahu/RepairBharat.git
   cd RepairBharat
   ```
   Create `backend/.env.prod` (see [Environment Variables](#environment-variables)).

2. **Build and launch all services:**
   ```bash
   docker compose up -d --build
   ```
   - App & API Proxy: **http://localhost:8001** (override via `PORT=80 docker compose up -d`)
   - Swagger UI (OpenAPI 3): **http://localhost:8001/api/docs/**
   - Health Probe: **http://localhost:8001/api/health/**
   - Django Admin: **http://localhost:8001/admin/**

3. **Optional — seed demo data or create admin user:**
   ```bash
   docker compose exec backend python manage.py createsuperuser
   docker compose exec backend python seed_data.py
   ```

---

## Local Development & Verification

### Backend Checks & E2E Test Suite (SQLite in-memory supported)

```bash
cd backend
DATABASE_ENGINE=sqlite3 DATABASE_NAME=:memory: python3 manage.py check
DATABASE_ENGINE=sqlite3 DATABASE_NAME=:memory: python3 manage.py makemigrations --check --dry-run
DATABASE_ENGINE=sqlite3 DATABASE_NAME=:memory: python3 manage.py spectacular --validate --file /tmp/schema.yml && rm -f /tmp/schema.yml
DATABASE_ENGINE=sqlite3 DATABASE_NAME=:memory: python3 manage.py test --verbosity=2
```

To run the Django dev server locally (with Postgres or SQLite):
```bash
cd backend
python3 manage.py migrate
python3 manage.py runserver
```

### Frontend Dev Server, Linting & Production Build

```bash
cd frontend
npm ci
npm run dev      # http://localhost:3000 (proxies /api and /accounts -> :8000)
npm run lint     # ESLint verification (0 errors, 0 warnings)
npm run build    # Vite + Tailwind CSS v4 production bundle -> dist/
```

---

## Environment Variables

Configure `backend/.env.prod` (do not commit secrets):

```env
# Core Django
DEBUG=False
DJANGO_SECRET_KEY=replace-with-strong-random-secret
DJANGO_ALLOWED_HOSTS=localhost,127.0.0.1,your-domain.com
DJANGO_CSRF_TRUSTED_ORIGINS=http://localhost:8001,https://your-domain.com
DJANGO_CORS_ALLOWED_ORIGINS=http://localhost:8001,https://your-domain.com

# PostgreSQL (used by db container + Django backend)
POSTGRES_DB=repairbharatdb
POSTGRES_USER=admin
POSTGRES_PASSWORD=strong-db-password
DATABASE_ENGINE=postgresql
DATABASE_NAME=repairbharatdb
DATABASE_USERNAME=admin
DATABASE_PASSWORD=strong-db-password
DATABASE_HOST=db
DATABASE_PORT=5432

# Optional Integrations
REPAIRBHARAT_PORTAL_URL=http://localhost:8001
GOOGLE_PLACES_API_KEY=
FAST2SMS_API_KEY=
SECURE_COOKIES=False
```

Frontend optional production override (`frontend/.env.production`):
```env
# Leave unset/blank to use relative Nginx proxy routes
VITE_API_URL=
```

---

## API Reference

Interactive OpenAPI 3 documentation is served live at **`/api/docs/`** (schema at **`/api/schema/`**).
List endpoints paginate via `?page=N` (`PAGE_SIZE = 20`) returning `{ count, next, previous, results[] }`.

### Auth & Account (`/accounts/`)

| Method | Path | Notes |
|---|---|---|
| `POST` | `/accounts/register/` | Register `customer`, `shop_owner` (auto-bootstraps Org + Branch), or `technician` (rate-limited `auth` scope) |
| `POST` | `/accounts/login/` | Returns `{ access, refresh }` JWT tokens |
| `POST` | `/api/token/refresh/` | Refresh JWT access token |
| `GET/PATCH` | `/accounts/profile/` | Read/update contact fields & shop owner metadata (`shop_name`, `shop_address`, `gst_number`) |
| `POST` | `/accounts/change-password/` | Change authenticated user password |
| `GET` | `/accounts/customers/` | Customer directory for shop owners & verified linked technicians (`?search=`) |

### Organizations & Workshops (`/api/orgs/`)

| Method | Path | Notes |
|---|---|---|
| `GET/POST` | `/api/orgs/` | Owner organizations |
| `GET/PATCH` | `/api/orgs/<pk>/` | Edit organization details |
| `GET/POST` | `/api/orgs/branches/` | Scoped branches; customer discovery via `?all=true&discover=true&lat=&lng=&city=&specialty=&search=` |
| `GET/PATCH/DELETE` | `/api/orgs/branches/<pk>/` | Edit branch details (last remaining branch cannot be deleted) |

### Providers & Join Requests (`/api/providers/`)

| Method | Path | Notes |
|---|---|---|
| `GET/POST` | `/api/providers/skills/` | Skill catalogue |
| `GET/POST` | `/api/providers/technicians/` | Tenant-scoped technician directory |
| `GET/PATCH/DELETE` | `/api/providers/technicians/<pk>/` | Shop owner manages verification & branch assignment |
| `GET/PATCH` | `/api/providers/me/` | Authenticated technician updates own `skills` & `experience_years` |
| `GET` | `/api/providers/shops/` | Shop lookup (`?search=`) |
| `GET/POST/PATCH` | `/api/providers/join-requests/` | Technicians submit/re-apply; shop owners `PATCH` `approved` / `rejected` |
| `PATCH` | `/api/providers/join-requests/<pk>/` | Shop owner action on a specific join request |

### Repairs & Reviews (`/api/repairs/`)

| Method | Path | Notes |
|---|---|---|
| `GET/POST` | `/api/repairs/` | Scoped tickets (`?status_code=&branch=&priority=&created_after=&created_before=&search=&ordering=`) |
| `GET/PATCH/DELETE` | `/api/repairs/<pk>/` | Ticket detail, technician assignment, stage updates (`status_code`, `stage_notes`) |
| `POST` | `/api/repairs/<pk>/cancel/` | Cancel pre-repair booking (or shop owner cancel) with history + audit log |
| `POST` | `/api/repairs/<pk>/review/` | Customer 1–5 star rating + comment; updates `Branch.rating` |
| `GET` | `/api/repairs/export/` | Download filtered repair orders CSV |
| `GET` | `/api/repairs/public-track/<ticket_number>/` | Sanitized unauthenticated tracking payload (rate-limited `public_track`) |

### Inventory, Billing, Devices, Notifications & Analytics

| Area | Endpoints |
|---|---|
| **Devices** | `GET/POST /api/devices/`, `GET/PATCH/DELETE /api/devices/<pk>/` |
| **Inventory** | `GET/POST /api/inventory/` (`?branch=&category=&low_stock=true&search=&ordering=`), `GET/PATCH/DELETE /api/inventory/<pk>/` |
| **Billing** | `GET/POST /api/billing/` (`?payment_status=&created_after=&created_before=&search=`), `GET/PATCH/DELETE /api/billing/<pk>/`, `POST /api/billing/<pk>/mark-paid/`, `GET /api/billing/export/` (CSV) |
| **Workflow** | `GET/POST /api/workflow/stages/` |
| **Notifications** | `GET /api/notifications/`, `GET /api/notifications/unread-count/`, `POST /api/notifications/mark-read/` |
| **Analytics** | `GET /api/analytics/kpis/`, `/revenue/?range=7d\|30d\|90d`, `/tickets/status-summary/`, `/technicians/performance/`, `/inventory/low-stock/` (all support optional `&branch=<id>`) |
| **Audit & System** | `GET /api/audit-log/` (org-scoped, paginated), `GET /api/health/`, `GET /api/schema/`, `GET /api/docs/` |

---

## Frontend Data & UI Layer

- **Server State (`src/hooks/useRepairData.js`)**: `useShopOwnerData()`, `useTechnicianData()`, `useCustomerData()`, `useDevices()`, and `useAuditLog(page, search)`.
- **Validation**: Every form (`Login`, `Signup`, `WalkinModal`, `CreateBranchModal`, `BookingModal`, `CreateInvoiceModal`, `ManualInvoiceModal`, `AddInventoryModal`, `ProfileSettingsModal`, `DeviceManagement`, `ReviewModal`) uses `react-hook-form` + `zod` schemas.
- **Tables**: `DataTable.jsx` wraps `@tanstack/react-table` v9 with tree-shaken `rowSortingFeature`, `globalFilteringFeature`, `rowPaginationFeature`, and `Pagination.jsx`.
- **Print Invoices**: `InvoicePrintView.jsx` renders `#invoice-print-area` with dedicated `@media print` CSS in `src/index.css` hiding nav, sidebars, and modal chrome.

---

## Key Configuration Files

| File | Responsibility |
|---|---|
| `backend/RepairBharat/settings.py` | Database config, `REST_FRAMEWORK` pagination/throttling/Spectacular, `SIMPLE_JWT`, `STORAGES`, `LOGGING` |
| `backend/RepairBharat/urls.py` | Root routing, `/api/health/`, `/api/schema/`, `/api/docs/` |
| `frontend/vite.config.js` | `@tailwindcss/vite`, `/api` & `/accounts` dev proxy, Rollup vendor chunks |
| `frontend/src/index.css` | Tailwind v4 `@theme` design palette, keyframes, typography utilities, `@media print` |
| `frontend/nginx.conf` | Reverse proxy, gzip compression, cache policy, `client_max_body_size 10m` |
| `docker-compose.yml` | Service orchestration & Postgres/Django healthchecks |

---

## Extending the System

- **New Pipeline Stage**: Add a `WorkflowStage` in Django Admin (or `seed_data.py`); the frontend dynamically consumes `/api/workflow/stages/`.
- **New Filtered API View**: Subclass `django_filters.FilterSet` in the app's `filters.py` and set `filterset_class` on a tenant-scoped DRF view using helpers from `core/permissions.py`.
- **New Frontend Table View**: Define columns via `createColumnHelper()` from `@tanstack/react-table` and pass them to `<DataTable data={...} columns={...} />`.
