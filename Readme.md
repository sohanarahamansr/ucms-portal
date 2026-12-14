# UCHMS — University Clubs Management System (UCMS Portal)

A portal for university students and club executives to manage club memberships, notices, and events — with a web frontend and an Android app built from the same code.

## Features

**Students**
- Register / login (password show-hide toggle, separated login & register views)
- Browse the 5 core clubs and apply for membership (tracked status: PENDING → APPROVED/REJECTED)
- Read public and member-only notices
- Browse upcoming events and RSVP / register
- Download a PDF portfolio of club participation

**Executives** (role promoted server-side in the database)
- Approve or reject pending membership applications
- Full CRUD on notices (create, inline edit, delete) — students are read-only
- Create events and mark attendance
- Executive-only sidebar entry: Approval Panel

**Security**
- Login lockout: 10 wrong passwords locks the account for 10 minutes (correct password also rejected during the lock)
- `express-rate-limit` on `/api/auth` (100 requests / 15 min / IP)
- Role checks enforced **server-side** on all notice writes (403 for non-executives)

**UI**
- Sidebar dashboard layout (one section panel at a time), hamburger menu on mobile
- Phosphor icons + Tailwind vendored locally — the Android APK works fully offline

## Tech Stack

| Layer     | Technology |
|-----------|------------|
| Backend   | Node.js, Express 5, Mongoose (MongoDB Atlas), JWT, bcryptjs |
| Frontend  | Vanilla JS, Tailwind (local vendored build), Phosphor icons |
| Android   | Capacitor 9 (web assets served from `frontend/www/`) |
| PDF       | pdfkit |

## Project Structure

```
clubproject/
├── backend/                 # Express API (run from here — dotenv loads .env from cwd)
│   ├── server.js            # Entry point, seeds 5 core clubs on connect
│   ├── models/              # Club, Event, Membership, Notice, User
│   └── routes/              # authRoutes, clubRoutes, eventRoutes
├── frontend/
│   ├── index.html            # Auth page (login/register)
│   ├── clubs|notices|events|club-details|approvals|users.html  # dashboard pages
│   ├── app.js               # Shared logic for all pages (duplicated below — keep identical)
│   ├── www/                 # Capacitor webDir — what ships to Android
│   ├── vendor/              # Local Tailwind + Phosphor fonts (no CDN)
│   └── android/             # Checked-in Capacitor Android project
├── AGENTS.md                # Repo conventions & gotchas for AI agents
└── LICENSE                  # GNU GPLv3
```

## Getting Started

### Backend

```bash
cd backend
npm install
```

Create `backend/.env` (gitignored via `*.env`):

```
MONGO_URI=your-mongodb-atlas-connection-string
JWT_SECRET=your-secret
PORT=5000          # optional, default 5000
```

```bash
node server.js
```

> **Note:** the server logs and the frontend's `API_URL` hardcode the LAN IP `192.168.0.44`. If your machine's IP changes, update **both** `backend/server.js` (log line) and `frontend/app.js` (`API_URL`, line 1).

### Frontend (web)

No build step. Use VS Code Live Server against the `frontend/` folder (workspace file: `frontend/backend.code-workspace`).

### Android

After changing web assets:

```bash
cd frontend
npx cap sync        # or: npx cap copy
```

Then build in Android Studio. From the CLI, set JAVA_HOME first (AGP 9.4.1 needs JDK 17+):

```powershell
$env:JAVA_HOME = 'C:\Program Files\Android\Android Studio\jbr'
```

## Promoting a User to Executive

There is no admin UI for this — run once in MongoDB Atlas → Browse Collections → `users`:

```javascript
db.users.updateOne(
  { email: "user@university.edu" },
  { $set: { role: "executive" } }
)
```

Then log out and log back in (the role is cached in `localStorage`).

## API Surface

- `POST /api/auth/register`, `POST /api/auth/login` (rate-limited; 10 wrong passwords → 10-minute account lockout)
- `GET|POST /api/clubs`, `PATCH /api/clubs/:id`, `POST /api/clubs/apply`, `GET|PATCH /api/clubs/memberships[/:id]`, `GET|POST /api/clubs/notices`, `PATCH|DELETE /api/clubs/notices/:id`
- `GET|POST /api/events`, `POST /api/events/:id/rsvp`, `PATCH /api/events/:id/attendance` (optional `target_user_id` — exec marks any registrant), `GET /api/events/:id/registrants` (exec-only), `GET /api/events/portfolio/:user_id` (PDF, supports `?token=`), `GET /api/events/attendance/overview` (exec-only), `GET /api/events/attendance/mine/:user_id`
- `GET /api/users`, `PATCH /api/users/:id/role`, `DELETE /api/users/:id` (executive-only)

> **Authentication:** every `/api/*` route except `/api/auth/*` requires a valid JWT (`Authorization: Bearer` header or `?token=` query for browser file downloads). Missing/invalid/expired token → `401`. The frontend attaches it automatically from `localStorage`.

## License

Licensed under the [GNU General Public License v3.0](LICENSE).
