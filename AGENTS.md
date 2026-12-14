# AGENTS.md

UCHMS — university club management portal. Two independent apps, no monorepo tooling, **no tests, lint, typecheck, or CI** (`npm test` in either package just exits 1). Verification is manual.

## Layout

- `backend/` — Express 5 + Mongoose API (CommonJS). Entry: `backend/server.js`. Routes in `backend/routes/` mounted at `/api/auth`, `/api/clubs`, `/api/events`, `/api/users`; schemas in `backend/models/` (Club, Event, Membership, Notice, User). **JWT auth** via `backend/utils/requireAuth.js` — mounted as `app.use('/api', requireAuth)` *after* `/api/auth` routes (register/login stay public); accepts `Authorization: Bearer` header OR `?token=` query (for `window.open` PDF link), sets `req.auth_user_id`. Shared executive-role guard in `backend/utils/requireExecutive.js` (write endpoints also take `user_id` in body/query and verify `role === 'executive'` server-side).
- `frontend/` — Capacitor 9 Android app, plain JS + Tailwind (vendored in `frontend/vendor/` — Tailwind, Phosphor icons, flatpickr date/time picker, Chart.js; no CDN/build step). **Multipage**: 8 HTML files (`index.html` = auth; `clubs|notices|events|attendance|club-details|approvals|users.html` = dashboard pages) sharing `app.js`. Each page sets `<body data-page="...">` — `app.js` uses it for auth/exec redirects and to decide which loader to run; sidebar/navbar markup is duplicated per page (active link hardcoded with `side-active`). `attendance.html` shows the student's own record, or the exec tracker (charts) for executives.

## Running

- Backend: `node server.js` **from `backend/`** — `dotenv` loads `.env` from the cwd. Requires `.env` with `MONGO_URI`, `JWT_SECRET`, optional `PORT` (default 5000). On connect it idempotently seeds 5 core clubs.
- Backend listens on `0.0.0.0`, but the URL logged and the frontend's `API_URL` hardcode the LAN IP `192.168.0.44`. If the machine's IP changes, update **both** `backend/server.js` (log line) and `frontend/app.js` (`API_URL`, line 1), or the Android app can't reach the API.
- Frontend: no dev server script. `frontend/backend.code-workspace` uses VS Code Live Server against `frontend/` root.
- Android build: platform is checked in at `frontend/android/`. After changing web assets run `npx cap sync` (or `npx cap copy`) from `frontend/`, then build in Android Studio. From the CLI, set `$env:JAVA_HOME = 'C:\Program Files\Android\Android Studio\jbr'` first — the default `java` on PATH is 8, but AGP 9.4.1 needs 17+ (versions in `android/build.gradle`, `variables.gradle`, and the Gradle wrapper must stay at the Capacitor 9 template's AGP 9.4.1 / compileSdk 37 / Gradle 9.8.2; older combos fail AAR metadata checks).

## Gotchas

- **`frontend/*.html` and `frontend/app.js` are duplicate copies of `frontend/www/`** (which is Capacitor's `webDir`). They are currently byte-identical — keep them that way: edit one file, copy to the other (`www/` is what ships to Android, root is what Live Server serves). After changing web assets run `npx cap copy android` from `frontend/`.
- **JWT is enforced.** Every `/api/*` route except `/api/auth/*` requires a valid token (`Authorization: Bearer` header or `?token=` query) — no/expired/bad token → 401. The frontend's `window.fetch` wrapper in `app.js` attaches the header automatically from `localStorage` (`ucms_token`), strips the session and redirects to `index.html` on 401 (skips `/auth/` URLs so wrong-password 401 still shows a toast). Body/query `user_id` is still used for RBAC (exec checks), but identity now also comes from the verified token.
- Mongoose schemas use `snake_case` fields (`club_name`, `club_id`, `posted_by`) — match that style in both layers.
- `.env` is gitignored via `*.env`; don't commit secrets or invent env vars beyond the three above.

## API surface (frontend expects exactly these)

- `POST /api/auth/register`, `POST /api/auth/login` (rate-limited; 10 wrong passwords locks the account for 10 minutes)
- `GET|POST /api/clubs`, `PATCH /api/clubs/:id`, `POST /api/clubs/apply`, `GET|PATCH /api/clubs/memberships[/:id]`, `GET|POST /api/clubs/notices`, `PATCH|DELETE /api/clubs/notices/:id`
- `GET|POST /api/events`, `POST /api/events/:id/rsvp`, `PATCH /api/events/:id/attendance` (accepts optional `target_user_id` — exec can mark any registrant, defaults to own), `GET /api/events/:id/registrants` (exec-only, populated names/ids/dept), `GET /api/events/portfolio/:user_id` (PDF via pdfkit, usable with `?token=`), `GET /api/events/attendance/overview` (exec-only tracker: totals/clubs/members/timeline), `GET /api/events/attendance/mine/:user_id` (student's own record)
- `GET /api/users`, `PATCH /api/users/:id/role`, `DELETE /api/users/:id` — executive-only (list excludes `password_hash`; can't change/delete your own account; delete cascades memberships + posted notices)
