# LIFEConnect — AI-Powered Blood Donation & Healthcare Coordination Network

**Tagline:** *Every Drop Connects a Life.*  
**Primary Market:** Karnataka, India (English & ಕನ್ನಡ bilingual)

---

## Architecture Overview

- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS, Framer Motion, Lucide Icons, React Router, TanStack Query, Recharts, Leaflet (OpenStreetMap + OSRM routing).
- **Backend:** Python, FastAPI, Pydantic v2, SQLAlchemy 2.0, Alembic migrations, WebSockets, Scikit-learn, Pandas, NumPy.
- **Database:** PostgreSQL (configurable via `DATABASE_URL`; local SQLite fallback `sqlite:///./lifeconnect_local.db` for zero-config local dev).
- **Security:** JWT access & refresh tokens, bcrypt password hashing, role-based access control (`DONOR`, `HOSPITAL`, `BLOOD_BANK`, `NGO`, `ADMIN`), rate limiting, security headers, DPDP consent logging, and audit logs.

---

## Project Structure

```text
LIFEConnect/
├── backend/
│   ├── alembic/               # Database migrations
│   ├── app/
│   │   ├── ai/                # Matching engine & Scikit-learn demand forecaster
│   │   ├── api/v1/            # Modular REST routers (auth, donors, hospitals, emergencies, inventory, ngos, ai, analytics, notifications)
│   │   ├── core/              # Config, JWT security, rate limiting
│   │   ├── database/          # SQLAlchemy session & Karnataka demo seeder
│   │   ├── models/            # Relational models with UUID PKs, FKs, constraints, indexes
│   │   ├── schemas/           # Pydantic validation schemas
│   │   ├── services/          # Notification & audit services
│   │   └── websocket/         # Real-time WebSocket connection manager
│   ├── tests/                 # Pytest API, RBAC, workflow & AI tests
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── assets/            # Reused Stitch design system illustrations & avatars
│   │   ├── components/        # BloodDropLogo, NotificationsDrawer
│   │   ├── contexts/          # AuthContext (with WebSocket), LanguageContext (en/kn)
│   │   ├── i18n/              # English & Kannada translations
│   │   ├── layouts/           # Responsive Donor bottom-nav & Desktop portal sidebar
│   │   └── pages/             # AuthPage, DonorDashboardPage, HospitalDashboardPage, BloodBankDashboardPage, NgoDashboardPage, ExploreMapPage
│   └── package.json
├── .env.example
└── README.md
```

---

## Local Setup & Running

### 1. Environment Variables
Copy `.env.example` to `.env` in `LIFEConnect/backend/` (and optionally `LIFEConnect/frontend/`):
```bash
cp .env.example backend/.env
```
For PostgreSQL, set:
```env
DATABASE_URL=postgresql+psycopg2://lifeconnect:password@localhost:5432/lifeconnect_db
```
*(If `DATABASE_URL` is omitted, the backend defaults to `sqlite:///./lifeconnect_local.db`.)*

### 2. Backend Setup & Migrations
```powershell
cd LIFEConnect\backend
python -m venv .venv
.\.venv\Scripts\activate
pip install -r requirements.txt
alembic upgrade head
uvicorn app.main:app --reload --port 8000
```
API docs (Swagger UI): `http://127.0.0.1:8000/docs`

### 3. Frontend Setup
```powershell
cd LIFEConnect\frontend
npm install
npm run dev
```
Open `http://127.0.0.1:5173`.

### 4. Running Tests & Production Build
- **Backend tests:** `cd LIFEConnect\backend && .\.venv\Scripts\pytest.exe -v`
- **Frontend type-check & production build:** `cd LIFEConnect\frontend && npm run build`

---

## Demo Accounts (Password: `LifeConnect@2026`)

| Role | Email | Portal |
|---|---|---|
| Donor (O+, Bengaluru) | `arjun.rao@demo.lifeconnect.in` | `/donor` |
| Hospital (Manipal Hospital) | `hospital@demo.lifeconnect.in` | `/hospital` |
| Blood Bank (Karnataka SBTC) | `bloodbank@demo.lifeconnect.in` | `/blood-bank` |
| NGO (Karnataka Jeeva Foundation) | `ngo@demo.lifeconnect.in` | `/ngo` |

---

## Deployment & Database Operations

### Frontend (Vercel)
- Root directory: `LIFEConnect/frontend`
- Build command: `npm run build`
- Output directory: `dist`
- SPA routing fallback is configured in `frontend/vercel.json`.
- Set environment variables: `VITE_API_BASE_URL` and `VITE_WS_BASE_URL` pointing to your deployed backend URL.

### Backend (Render / Railway)
- Configured via `render.yaml` and `backend/Procfile`:
  `alembic upgrade head && uvicorn app.main:app --host 0.0.0.0 --port $PORT`
- Set `ENVIRONMENT=production`, `DEBUG=false`, `SEED_DEMO_DATA=false`, a strong random `SECRET_KEY`, `DATABASE_URL` (PostgreSQL), and `CORS_ORIGINS` (your Vercel frontend URL).

### PostgreSQL Backup & Restore
```bash
# Backup
pg_dump "$DATABASE_URL" > lifeconnect_backup_$(date +%F).sql
# Restore
psql "$DATABASE_URL" < lifeconnect_backup_YYYY-MM-DD.sql
```

---

## AI & External Integration Disclosures

1. **AI Donor Matching (`/api/v1/ai/matching`):** Uses medically standard ABO/Rh compatibility rules, donor availability, privacy-preserving distance, and readiness scoring. **Never** makes final medical eligibility or crossmatching decisions; includes a clinical disclaimer.
2. **AI Blood Demand Forecasting (`/api/v1/ai/forecast`):** Uses Scikit-learn `Ridge` regression with weekly harmonic features trained on **clearly labelled synthetic Karnataka baseline data** (`SYNTHETIC_DEMO_BASELINE`) combined with live database inventory.
3. **FCM & SMS OTP:** When `FCM_SERVER_KEY` or SMS gateway credentials are absent, notifications work via in-app DB + WebSockets, and `/api/v1/auth/otp/send` returns a sandbox `dev_otp_preview`.
4. **Maps & Routing:** Uses OpenStreetMap tiles, Leaflet, and public OSRM routing with graceful straight-line fallback if rate-limited or offline.
