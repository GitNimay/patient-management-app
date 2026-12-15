# Ward Register: Patient Admission Management

A web app where hospital staff add, find, edit, discharge and delete admitted patients.

**Live app:** https://ward-register.pages.dev · **API:** https://patient-api.nimesh-kulkarni2004.workers.dev/api/health

The app is behind one admin login. The username and password are shared with the submission email and are not stored in this repo.

![Patient list](screenshots/desktop-list.png)

## Tech stack

| Part      | Technology |
|-----------|------------|
| Frontend  | React 19 (Vite), plain CSS following the [Quartz design system](https://design.how/systems/quartz), Font Awesome solid icons. Hosted on Cloudflare Pages |
| Backend   | Go, standard library `net/http` (no web framework). Compiled to WebAssembly and hosted on Cloudflare Workers with [`workers-go`](https://github.com/syumai/workers-go) |
| Database  | Cloudflare D1 (SQLite in the cloud). Data stays saved across restarts and deploys |
| Tests     | Go `testing` package, Vitest + Testing Library |

## Features

1. Add a patient
2. View all patients (newest admission first)
3. Filter by ward, department and doctor
4. Search by name (partial, ignores case)
5. Edit a patient
6. Delete a patient, after a confirmation dialog
7. Mark a patient as discharged
8. Works on phone, tablet and desktop: a table on wide screens, a stacked list on smaller ones
9. Admin login: every patient API call needs a signed token that is valid for 12 hours

Validation runs in **both** the browser and the Go server, with the same rules and messages:

| Field | Rule |
|-------|------|
| Name | required, letters and single spaces only, up to 100 characters |
| Age | required, whole number from 0 to 120 |
| Gender, Ward, Department, Doctor | required, must be one of the listed options |
| Admission date | required, cannot be in the future |

If you skip the frontend and send bad data straight to the API, the server rejects it with `400` and names each problem:

```json
{ "error": "Please fix the highlighted fields",
  "fields": { "name": "Name can contain letters and spaces only", "age": "Age must be a whole number between 0 and 120" } }
```

## How it works

```
React app (Cloudflare Pages)
      |  fetch JSON + "Authorization: Bearer <token>"
      v
Go API (Cloudflare Workers, Go compiled to WebAssembly)
      |  SQL with ?1 ?2 parameters
      v
Cloudflare D1 database
```

| File | What it does |
|------|--------------|
| `frontend/src/App.jsx` | The page: search, filters, list, row actions, and the switch between login and the app |
| `frontend/src/Login.jsx` | Admin login form |
| `frontend/src/PatientForm.jsx` | Add/edit form in a native `<dialog>` |
| `frontend/src/validate.js` | Browser-side validation rules |
| `frontend/src/api.js` | Every call to the backend, plus token handling |
| `backend/main.go` | Routes, handlers, JSON helpers, settings |
| `backend/patient.go` | The `Patient` type and the server-side validation rules |
| `backend/auth.go` | Login, signed tokens (HMAC-SHA256), and the `requireAdmin` guard |
| `backend/worker.go` | Entry point on Cloudflare Workers |
| `backend/server.go` | Entry point when running as a normal Go server on your machine |
| `backend/d1_binding.go` | Talks to D1 through the Worker's database binding (no API key needed) |
| `backend/d1_http.go` | Talks to D1 through Cloudflare's HTTP API (local runs and tests) |

User input always goes to the database as a parameter (`?1`, `?2`), never pasted into the SQL text, so SQL injection is not possible.

### API

| Method | Path | What it does |
|--------|------|--------------|
| POST   | `/api/login` | Exchange the admin username and password for a token |
| GET    | `/api/patients?search=&ward=&department=&doctor=` | List patients, with optional filters |
| POST   | `/api/patients` | Add a patient |
| PUT    | `/api/patients/{id}` | Edit a patient |
| PATCH  | `/api/patients/{id}/discharge` | Mark a patient as discharged |
| DELETE | `/api/patients/{id}` | Delete a patient |
| GET    | `/api/health` | Health check |

Every `/api/patients` route answers `401 {"error":"Please log in"}` without a valid token.

## Run it locally

You need Go 1.24+, Node 20+, and a Cloudflare account with a D1 database.

**1. Backend** (runs as a normal Go server on port 8080)

```bash
cd backend
cp .env.example .env      # then fill in the values; .env is git-ignored
go run .                  # reads .env and creates the patients table on first start
```

`.env` needs `D1_ACCOUNT_ID` (`npx wrangler whoami`), `D1_DATABASE_ID` (`npx wrangler d1 list`), `D1_API_TOKEN` (a Cloudflare API token with the "D1: Edit" permission) and `ADMIN_PASSWORD`.

**2. Frontend**

```bash
cd frontend
npm install
npm run dev               # http://localhost:5173, calls http://localhost:8080
```

## Deploy

```bash
# Backend: build Go to WebAssembly and deploy the Worker
cd backend
npx wrangler secret put ADMIN_PASSWORD     # once
./deploy.sh

# Frontend: build with the Worker URL and deploy to Pages
cd frontend
VITE_API_URL=https://patient-api.<your-subdomain>.workers.dev npm run build
npx wrangler pages deploy dist --project-name ward-register
```

No secrets live in this repo. `.env` and `.dev.vars` are git-ignored, `.env.example` only has placeholders, and the admin password is a Cloudflare secret.

## Tests

```bash
cd backend  && go test ./...     # validation, login/token and HTTP tests; with a .env it also runs a full CRUD test on D1
cd frontend && npx vitest run    # validation rules, login screen and app behaviour, with the API mocked
```

| Suite | Result |
|-------|--------|
| Backend (`go test ./...`) | 19 tests pass, including the full create/search/update/discharge/delete cycle against D1 |
| Frontend (`npx vitest run`) | 27 tests pass in 3 files |
| Live site, run in Edge | Wrong password rejected, login, add, discharge, delete after confirmation, still logged in after reload |

## Screenshots

| Login | Search and filter |
|---|---|
| ![Login](screenshots/login.png) | ![Filter by ward](screenshots/desktop-filter.png) |
| **Edit** | **Validation** |
| ![Edit form](screenshots/desktop-edit.png) | ![Validation errors](screenshots/desktop-validation.png) |
| **Delete confirmation** | **Tablet** |
| ![Delete confirmation](screenshots/desktop-delete.png) | ![Tablet](screenshots/tablet-list.png) |

<img src="screenshots/mobile-list.png" alt="Phone" width="320">

## Credits

The loading spinner is based on [SpinLoader](https://opensourceui.in/components/spin-loader) from opensourceui (MIT licence) and uses the Lucide `loader` icon (ISC licence).
