# Proofolio

**AI-powered student achievement & credential intelligence platform.** Upload certificates, let OCR/AI pre-fill the details, confirm them yourself, and turn a scattered achievement locker into evidenced skills, career gap analysis, a public portfolio and a grounded resume PDF.

Built with **React + TypeScript + Vite + Tailwind CSS** on the front end and **FastAPI + SQLAlchemy + Pydantic** on the back end. Runs locally with SQLite and local file storage; PostgreSQL and Supabase Storage are supported through environment variables.

---

## Real-use mode (no demo)

Demo mode is **disabled by default** (`DEMO_MODE=false`, `SEED_DEMO_DATA=false`). The running app starts with an empty, real database — register your own account at `/register`.

To enable the sample demo workspace locally (optional): set `DEMO_MODE=true` and `SEED_DEMO_DATA=true` in `backend/.env` and restart. Demo login is `demo@proofolio.app` / `Demo1234!` (shown only when demo mode is on).

---

## Features

### Authentication & accounts
- Email/password registration and login, bcrypt password hashing, JWT delivered in an `HttpOnly`, `SameSite=Lax` cookie.
- Logout, current-user lookup, change password, one-click demo login.
- `RequireAuth` / `GuestOnly` route guards; all certificate, file and portfolio-management APIs are owner-scoped (other users get `404`).
- Profile editor: name, headline, bio, university, degree, graduation year, location, phone, LinkedIn, GitHub, target career role. URLs are validated (no `javascript:` etc.).

### Dashboard
- Stats: total certificates, workshops attended, internships completed, skills identified.
- Recent certificates, category distribution chart, achievement timeline, skill analytics chart, quick-upload action, career insights preview, profile-completeness prompt.

### Certificate locker
- Upload **PDF, JPG, JPEG, PNG** (max 10 MB) with a drag-and-drop queue; single upload goes straight to review, **multiple files are processed sequentially** with per-file results.
- Server-side validation: extension, size, MIME and file magic bytes. Files are stored outside the web root with random names.
- **SHA-256 duplicate detection per user** — re-uploading the same file returns `409 duplicate_file` with the existing certificate id.
- Search (`q`), filter by category and year, sort. Edit metadata, skills, visibility and delete (which also removes the stored file).
- Private previews via **short-lived signed links** (`GET /api/certificates/{id}/file-url`, default 5 min TTL; local mode uses a JWT-scoped `/api/files/{id}?token=...` route; Supabase mode uses a Supabase signed URL).

### AI extraction pipeline
`POST /api/certificates/{id}/process`:

1. Text is read from the PDF text layer (`pypdf`) or from an image with Tesseract (when installed).
2. Text + filename go to Gemini (structured JSON) when `GEMINI_API_KEY` is set, otherwise a deterministic heuristic parser fills what it can and marks the result for manual review.
3. The extraction result is validated and saved to `ExtractedCertificateData`, and the certificate moves to `needs_review` (or `manual_required`).
4. The student reviews/edits the form and confirms. Only then does `verification_status` become `student_confirmed` and the data source become `ai_confirmed` or `manual`.

**No key, no Tesseract, or a scanned PDF without a text layer never blocks the product** — upload still succeeds and manual entry completes the flow. Issuer verification is never auto-assigned. Provenance is tracked explicitly: `extraction_status` (`pending`, `completed`, `manual_required`, `failed`) and `verification_status` (`unverified`, `needs_review`, `manual_required`, `student_confirmed`, `issuer_verified`).

### Skills
- Skill catalogue normalizes aliases (e.g. `react.js` → `React`) and links certificates ↔ skills with source (`ai`, `student`, `issuer`).
- Skills page groups skills by category, shows supporting certificates and lets the student add/remove skills on a certificate.
- Copy is explicit that skills are **certificate-derived evidence, not verified professional proficiency**.

### Career gap analyzer
- Fixed, transparent role frameworks for: **Full-Stack Developer, Frontend Developer, Backend Developer, Data Analyst, AI/ML Engineer, Cybersecurity Analyst**.
- Coverage = evidenced required skills ÷ total required skills (percentage), computed from confirmed/evidenced certificates only. Every required skill appears in either `evidenced` (with supporting certificates) or `missing`; there are no arbitrary scores.
- Choosing a role saves it as the profile target role and drives resume emphasis.

### Digital portfolio
- Editable public slug, headline, bio, publish toggle and ordered certificate selection.
- Public page at `/p/:slug` is reachable **only when the portfolio is published**; it shows only selected certificates that are also marked public. No email, phone or private data is returned.
- Public document previews use short-lived signed file URLs scoped to public certificates (`/api/portfolio/public/{slug}/certificates/{id}/file-url`).
- Unknown/private slugs return `404` (no existence leak).

### AI resume achievement builder
- Only `student_confirmed` certificates are eligible.
- `POST /api/resume/generate` produces a summary, grounded achievement bullets and a skills list. When Gemini is configured, bullets are validated to reference the supplied certificate IDs; otherwise a grounded template is used (`generated_by: template`).
- Students can edit the generated document in the UI and export a **PDF** (`POST /api/resume/export`, ReportLab) before downloading.

### Settings
- Account summary, change password, live **system health** panel (`/api/health` reports database, storage backend, Gemini configuration, Tesseract availability, demo mode, version), and plain-language privacy notes.

### UI
- Responsive app shell (sidebar on desktop, drawer on mobile), dark navy auth screens, polished cards, charts (Recharts), lucide icons, loading skeletons, empty states, toasts, modal dialogs, accessible labels, focus styles and a skip-free keyboard-friendly layout.
- Pages: `/login`, `/register`, `/app` (Dashboard), `/app/certificates`, `/app/upload`, `/app/certificates/:id`, `/app/skills`, `/app/career`, `/app/portfolio`, `/app/resume`, `/app/profile`, `/app/settings`, public `/p/:slug`, plus a 404 page.

---

## Tech stack

### Frontend
- **React 19 + TypeScript** (strict) ? component UI and type-safe client logic.
- **Vite 8** ? dev server/build; proxies `/api` in dev.
- **Tailwind CSS 4** ? styling with a 3-color design system (Navy `#14213D`, Teal `#0F9D8A`, Amber `#F4B942`).
- **React Router 7** ? routing (`/login`, `/register`, `/app/*`, public `/p/:slug`).
- **Recharts** ? dashboard/skill/career charts.
- **Lucide React** ? icons.

### Backend
- **Python 3.11 + FastAPI** ? REST API (`/api/*`), auth, validation, file serving, SPA hosting.
- **SQLAlchemy 2 + Pydantic 2** ? ORM models, schema validation, serialization.
- **Alembic** ? database migrations (`alembic upgrade head`).
- **PyJWT + bcrypt** ? HttpOnly cookie auth and password hashing.
- **pypdf / Pillow / pytesseract** ? PDF text extraction and image OCR.
- **ReportLab** ? resume PDF export.
- **httpx** ? Gemini API calls and HTTP client.

### Database
- **PostgreSQL (Neon)** ? primary/production database via `DATABASE_URL` (`psycopg`). Stores users, profiles, certificates, extracted data, skills, career roles, portfolios, recommendations.
- **SQLite** ? supported for local development (`sqlite:///./proofolio.db`).
- Migrations: Alembic; demo seeding disabled by default (`DEMO_MODE=false`, `SEED_DEMO_DATA=false`).

### Storage & AI (optional)
- **Storage:** local `backend/storage/` by default; Supabase Storage (private bucket, signed URLs) when configured.
- **AI/OCR:** Gemini (optional) for structured certificate extraction/resume bullet grounding; Tesseract (optional) for image OCR. When unavailable, the app falls back to heuristic extraction + manual review (no fake AI claims).

## Uses
- **Certificate locker:** upload and manage achievement certificates (PDF/JPG/PNG) with owner-only access and per-user SHA-256 duplicate detection.
- **AI extraction (optional Gemini):** pre-fills certificate fields/skills for review; students confirm before data is treated as confirmed.
- **Skill Intelligence (DB-driven):** maps confirmed certificate evidence to a normalized skill catalog and shows supporting certificates (not ?verified professional proficiency?).
- **Career Gap Analyzer (deterministic):** compares evidenced skills against fixed role frameworks and shows coverage %, evidenced/missing skills, and recommendations (no LLM scoring).
- **Portfolio:** publish a public `/p/:slug` page with selected public certificates only.
- **Resume builder:** generates grounded achievement bullets from confirmed certificates and exports a PDF.

## Quick start (local development)

Prerequisites: **Python 3.11+**, **Node.js 22+** (developed on Node 24, npm 11). Tesseract, PostgreSQL and API keys are optional.

### 1. Backend

```powershell
cd backend
python -m venv .venv
.venv\Scripts\Activate.ps1            # Windows PowerShell
# source .venv/bin/activate           # macOS / Linux
pip install -r requirements.txt
Copy-Item .env.example .env           # optional: adjust JWT_SECRET etc.
uvicorn app.main:app --reload --port 8000
```

On first start the database (`backend/proofolio.db`) is created and the skill taxonomy/career roles are seeded. No demo user is created unless you enable demo mode in `.env`.

- API docs: http://localhost:8000/docs
- Health: http://localhost:8000/api/health

### 2. Frontend (second terminal)

```powershell
cd frontend
npm install
npm run dev
```

Open http://localhost:5173. Vite proxies `/api` to `http://localhost:8000`, so cookies are same-origin and no CORS setup is needed in dev.

### 3. Single-server production mode

Build the frontend; FastAPI automatically serves `frontend/dist` (including SPA fallback for deep links):

```powershell
cd frontend
npm run build
cd ..\backend
uvicorn app.main:app --host 0.0.0.0 --port 8000
```

Then open http://localhost:8000. For a real deployment set `COOKIE_SECURE=true`, a strong `JWT_SECRET`, `ENVIRONMENT=production`, `AUTO_CREATE_TABLES=false`, and run `alembic upgrade head`.

---

## Environment variables

Backend reads `backend/.env` (see `backend/.env.example`):

| Variable | Default | Purpose |
|---|---|---|
| `ENVIRONMENT` | `development` | Deployment label |
| `DATABASE_URL` | `sqlite:///./proofolio.db` | Database URL. `postgres://` / `postgresql://` are normalized to `postgresql+psycopg://` |
| `AUTO_CREATE_TABLES` | `true` | Auto-create tables on startup (disable in production, use Alembic) |
| `JWT_SECRET` | dev-only default | HMAC secret for session + signed file tokens. **Must be changed in production** |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | `10080` | Session lifetime (7 days) |
| `COOKIE_SECURE` | `false` | Set `true` when serving over HTTPS |
| `FRONTEND_URL` | `http://localhost:5173` | Frontend origin used for links |
| `CORS_ORIGINS` | `http://localhost:5173,http://127.0.0.1:5173` | Comma-separated allowed origins |
| `STORAGE_BACKEND` | `local` | `local` or `supabase` |
| `LOCAL_STORAGE_DIR` | `./storage` | Local file directory |
| `SUPABASE_URL` / `SUPABASE_SERVICE_KEY` / `SUPABASE_BUCKET` | empty / empty / `certificates` | Supabase Storage (private bucket, server-side service key only) |
| `SIGNED_URL_TTL_SECONDS` | `300` | Lifetime of signed preview links |
| `GEMINI_API_KEY` | empty | Enables Gemini structured extraction and resume bullets. Never exposed to the browser |
| `GEMINI_MODEL` | `gemini-2.0-flash` | Gemini model name |
| `GEMINI_TIMEOUT_SECONDS` | `30` | Gemini request timeout |
| `TESSERACT_CMD` | empty | Optional explicit path to the Tesseract binary |
| `MAX_UPLOAD_MB` | `10` | Upload size limit (mirrored in the UI) |
| `DEMO_MODE` / `SEED_DEMO_DATA` | `false` / `false` | Enable demo login and seed sample demo data (off by default for real use) |

Frontend (`frontend/.env.local`, optional):

| Variable | Default | Purpose |
|---|---|---|
| `VITE_API_URL` | empty | Leave empty to use relative `/api` (Vite proxy in dev, same-origin in production) |

No secrets are shipped in the repository; there is no committed `.env`.

---

## Database & migrations

- **Local default:** SQLite `backend/proofolio.db`; tables auto-create and demo data seeds on startup.
- **PostgreSQL:** set `DATABASE_URL` (driver `psycopg[binary]` is included), set `AUTO_CREATE_TABLES=false`, then:

```powershell
cd backend
alembic upgrade head
alembic check
```

An initial migration covering all tables and foreign keys is in `backend/alembic/versions/d9cab8e8ff31_initial_schema.py`.

Schema covers: `users`, `student_profiles`, `certificates`, `extracted_certificate_data`, `skills`, `certificate_skills`, `career_roles`, `role_skills`, `portfolios`, `portfolio_certificates`, `recommendations`, plus `alembic_version`.

---

## Optional integrations

All three are optional; the app works fully without them.

**Gemini (AI extraction & resume bullets)**
1. Set `GEMINI_API_KEY` (and optionally `GEMINI_MODEL`) in `backend/.env`.
2. Restart the backend; `/api/health` → `ai.gemini_configured: true`.
3. Uploads call Gemini with structured JSON output; failures fall back to the heuristic parser and flag manual review. Resume bullets are checked against the supplied certificate IDs.

**Tesseract (image OCR)**
1. Install Tesseract and make sure `tesseract` is on `PATH`, or set `TESSERACT_CMD` to its executable.
2. Restart; `/api/health` → `ocr.tesseract_available: true`.
3. PDFs with a text layer never need Tesseract; images and scanned PDFs do.

**Supabase Storage**
1. Create a **private** bucket (default name `certificates`), then set `STORAGE_BACKEND=supabase`, `SUPABASE_URL`, `SUPABASE_SERVICE_KEY`, optionally `SUPABASE_BUCKET`.
2. Uploads, downloads and signed URLs then go through Supabase; the service key stays server-side.
3. Auth remains Proofolio's own JWT cookie — Supabase Auth is not used.

---

## Folder structure

```
Proofolio/
├── README.md
├── .gitignore
├── backend/
│   ├── .env.example
│   ├── requirements.txt
│   ├── alembic.ini
│   ├── alembic/                     # env.py + initial schema migration
│   ├── app/
│   │   ├── main.py                  # FastAPI app, lifespan, error handlers, health, SPA serving
│   │   ├── config.py                # pydantic-settings
│   │   ├── database.py              # engine/session/Base
│   │   ├── models.py                # 11 SQLAlchemy models + FKs
│   │   ├── schemas.py               # Pydantic request/response validation
│   │   ├── security.py              # bcrypt + JWT cookies + file tokens
│   │   ├── deps.py                  # current-user / db dependencies
│   │   ├── errors.py                # uniform error envelope
│   │   ├── constants.py             # upload + verification constants
│   │   ├── seed_data.py             # skill taxonomy, aliases, 6 role frameworks
│   │   ├── routers/
│   │   │   ├── auth.py              # register/login/logout/demo/me/change-password
│   │   │   ├── profile.py
│   │   │   ├── dashboard.py
│   │   │   ├── certificates.py      # CRUD, upload, process, file-url, visibility, skills, file route
│   │   │   ├── skills.py
│   │   │   ├── career.py
│   │   │   ├── portfolio.py         # owner portfolio + public portfolio/file-url
│   │   │   └── resume.py            # generate + PDF export
│   │   └── services/
│   │       ├── extraction.py        # OCR/text → Gemini/heuristic → validated result
│   │       ├── ai.py                # Gemini REST client + prompt/response parsing
│   │       ├── ocr.py               # pypdf / pytesseract helpers + status
│   │       ├── storage.py           # local + lazy Supabase storage, signed URLs
│   │       ├── career.py            # deterministic gap analysis
│   │       ├── dashboard.py         # dashboard aggregation
│   │       ├── resume.py            # grounded resume generation + ReportLab PDF
│   │       ├── seed.py              # taxonomy/career roles/demo user seeding
│   │       ├── serializers.py       # ORM → API dicts
│   │       └── slugs.py             # slug validation/normalization
│   ├── scripts/smoke_e2e.py         # live-server end-to-end smoke checks
│   └── tests/                       # pytest suite (isolated temp DB + storage)
└── frontend/
    ├── index.html
    ├── package.json
    ├── vite.config.ts               # React + Tailwind 4 plugins, /api proxy
    ├── tsconfig.json
    ├── public/
    └── src/
        ├── main.tsx
        ├── App.tsx                  # routes, RequireAuth, GuestOnly, ScrollToTop
        ├── index.css                # Tailwind 4 theme tokens + component classes
        ├── lib/
        │   ├── api.ts               # fetch wrapper, ApiError, blob support, 401 event
        │   ├── types.ts
        │   └── format.ts            # labels, dates, categories, role icons
        ├── context/AuthContext.tsx
        ├── components/              # AppShell, ui primitives, Toast, CertificateCard, AuthLayout
        └── pages/                   # Login, Register, Dashboard, Certificates, Upload,
                                     # CertificateDetail, Skills, Career, Portfolio,
                                     # PublicPortfolio, Resume, Profile, Settings, NotFound
```

---

## Testing & verification

Run the automated backend suite (uses an isolated temporary SQLite DB and storage; never touches `proofolio.db`):

```powershell
cd backend
.venv\Scripts\python.exe -m pytest -q -p no:warnings
```

**Latest results**

| Check | Result |
|---|---|
| Backend pytest suite | **38 passed** (~34 s) |
| Frontend TypeScript + production build (`npm run build`) | **Passed** — `tsc` clean, Vite 8.4.6 built `dist/` (only the standard >500 kB chunk-size warning) |
| End-to-end smoke against a live server (`backend/scripts/smoke_e2e.py`) | **61/61 checks passed** |
| Alembic migration (`alembic upgrade head` + `alembic check`) | Clean — "No new upgrade operations detected" |
| Fresh-start verification after cleaning the dev DB | Seeded demo: 7 certificates, 29 skills, public portfolio with 2 visible certificates, SPA deep links served |
| Secret / debug grep over source | No API keys, tokens or `console.log` in `app/` or `frontend/src` |

The live smoke script covers: SPA serving and deep-link fallback, health, demo login + HttpOnly cookie, dashboard, certificate list, skills, all 6 roles, career formula consistency, public portfolio visibility + signed preview download, tampered/missing/deleted token rejection, auth gates, resume generate + PDF export, registration, login failure, upload, SHA-256 duplicate `409`, heuristic extraction fallback, signed file URL owner check, cross-user `404`s, confirmation + skills, private-portfolio `404`, publish flow, slug conflicts, foreign-certificate rejection, profile update + URL validation, password change, logout, deletion and file revocation, duplicate-hash release after delete, `/docs` and API 404 shape.

To run the smoke test against a live server (it **creates smoke-* users/certificates in that database**, so use a dev/test server only):

```powershell
cd backend
.venv\Scripts\python.exe -m uvicorn app.main:app --port 8000   # terminal 1
.venv\Scripts\python.exe scripts\smoke_e2e.py                  # terminal 2 (PROOFOLIO_SMOKE_BASE optional)
```

---

## Security model

- Passwords hashed with bcrypt; session JWT in an HttpOnly cookie (`Secure` controlled by `COOKIE_SECURE`), plus optional `Authorization: Bearer` for API clients. Logout clears the cookie.
- All certificate, dashboard, skill, career, portfolio and resume endpoints require authentication and scope queries to `current_user.id`. Foreign resources return `404`.
- Uploads validated on extension, size, declared MIME **and** file magic bytes; stored under random names outside the frontend bundle.
- Private files are only served through short-lived signed URLs (JWT with `scope=file:read`, `sub=certificate_id`, `exp`). Public file URLs additionally require the portfolio to be published and the certificate to be selected **and** public.
- Pydantic validation for every request body; slugs restricted to `^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$`; URLs reject non-http(s) schemes.
- Uniform error envelope `{"detail": {"code", "message", ...}}`; unhandled errors return a generic 500 without stack traces. Request bodies and secrets are never logged.
- API keys and Supabase service credentials live only in backend environment variables, never in frontend code.
- Uploaded text passed to Gemini is treated as untrusted data and wrapped in a prompt that forbids inventing achievements.

---

## Known limitations

- **No external AI/OCR/storage credentials were exercised live in this environment.** `GEMINI_API_KEY` is empty, Tesseract and `psql` are not on PATH, and no Supabase project was connected. Those code paths are implemented and the fallbacks are tested; live provider calls are the first thing to verify when credentials are added.
- **PostgreSQL was not run against a live server here.** The schema, `psycopg` driver, URL normalization and Alembic migration were verified with SQLite; run `alembic upgrade head` against your Postgres instance before production use.
- **SQLite + local storage + in-process defaults** are intended for development/demo. For production use Postgres, Supabase (or another object store), HTTPS with `COOKIE_SECURE=true`, a strong `JWT_SECRET`, and `AUTO_CREATE_TABLES=false`.
- **UI was verified via TypeScript strict compilation, production build and API/SPA smoke checks, not browser automation.** No Playwright/E2E browser run or manual click-through was performed in this environment.
- **Issuer verification is manual/future work.** Nothing marks a certificate `issuer_verified` automatically. Skills are shown as certificate evidence and are not claimed to be professionally verified.
- **Career coverage is a fixed framework**, not a market-calibrated score: only 6 roles with predefined required skills; coverage is the share of required skills with supporting evidence.
- **No background job queue.** Extraction runs synchronously during the process request; Gemini calls are bounded by `GEMINI_TIMEOUT_SECONDS`.
- **No email delivery** (verification links, password reset) — password change works from Settings while logged in.
- **Demo seed files are generated locally**; demo certificate previews show those generated sample PDFs, not real issuer documents.
- The workspace is **not a git repository**, so there is no commit history.
- Vite reports a >500 kB JS chunk (React, Recharts, router, icons bundled together); acceptable for a hackathon build, code-splitting is the next optimization.

---

## API overview

All endpoints are under `/api`. Interactive docs at `/docs`.

- `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/demo-login`, `POST /api/auth/logout`, `GET /api/auth/me`, `POST /api/auth/change-password`
- `GET /api/dashboard`
- `GET /api/profile`, `PUT /api/profile`
- `POST /api/certificates` (multipart), `GET /api/certificates`, `GET /api/certificates/{id}`, `PUT /api/certificates/{id}`, `DELETE /api/certificates/{id}`
- `POST /api/certificates/{id}/process`, `GET /api/certificates/{id}/file-url`, `PATCH /api/certificates/{id}/visibility`, `POST /api/certificates/{id}/skills`, `DELETE /api/certificates/{id}/skills/{skill_id}`
- `GET /api/files/{id}?token=...` (signed local file delivery)
- `GET /api/skills`
- `GET /api/career/roles`, `POST /api/career/analyze`
- `GET /api/portfolio`, `PUT /api/portfolio`, `GET /api/portfolio/public/{slug}`, `GET /api/portfolio/public/{slug}/certificates/{id}/file-url`
- `POST /api/resume/generate`, `POST /api/resume/export`
- `GET /api/health`
