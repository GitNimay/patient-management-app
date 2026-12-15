# <img src="frontend/public/logo.svg" alt="" width="28" height="28" /> Ward Register

Patient admission management app for hospital staff.

**Live:** https://ward-register.pages.dev · **API:** https://patient-api.nimesh-kulkarni2004.workers.dev/api/health

Login credentials are shared separately.

![Patient list](screenshots/desktop-list.png)

## Tech stack

- **Frontend:** React (Vite), Quartz design system, on Cloudflare Pages
- **Backend:** Go (`net/http`), compiled to WebAssembly, on Cloudflare Workers
- **Database:** Cloudflare D1

## Features

- Add, view, edit and delete patients (delete asks for confirmation)
- Search by name; filter by ward, department and doctor
- Mark a patient as discharged
- Validation in both the frontend and the backend
- Admin login
- Works on mobile, tablet and desktop

## Project structure

```
backend/                Go API
  main.go               routes and handlers
  patient.go            patient model and validation
  auth.go               admin login and tokens
  d1_binding.go         database access on Cloudflare Workers
  d1_http.go            database access when run locally
  server.go, worker.go  local and Workers entry points
frontend/src/
  App.jsx               main page
  components/           Login, PatientForm, ConfirmDialog, SpinLoader
  lib/                  API calls and validation
screenshots/
```

## Run locally

```bash
cd backend && cp .env.example .env    # fill in the values
go run .                              # http://localhost:8080

cd frontend && npm install
npm run dev                           # http://localhost:5173
```

## Tests

```bash
cd backend && go test ./...
cd frontend && npx vitest run
```

## Screenshots

| Login | Mobile |
|---|---|
| ![Login](screenshots/login.png) | <img src="screenshots/mobile-list.png" width="280"> |

Spinner based on [SpinLoader](https://opensourceui.in/components/spin-loader) (MIT).
