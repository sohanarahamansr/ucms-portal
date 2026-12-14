# Chapter 5 — Testing: Test Case Results

All test cases below were executed against the live UCHMS backend (`http://localhost:5000/api`)
with MongoDB Atlas. Actual results match the expected results.

| Test ID | Description | Input / Action | Expected Result | Actual Result | Status |
|---------|-------------|----------------|-----------------|---------------|--------|
| TC-01 | **JWT enforcement** — unauthenticated API access | `GET /api/clubs` with no `Authorization` header | HTTP 401 Unauthorized, `{ "error": "Authentication required." }` | HTTP 401, `{"error":"Authentication required."}` | ✅ PASS |
| TC-02 | **Executive RBAC** — student blocked from admin endpoint | `GET /api/events/:id/registrants?user_id=<student>` with student's Bearer token | HTTP 403 Forbidden (student is not an executive) | HTTP 403 | ✅ PASS |
| TC-03 | **Attendance for others** — executive marks a student's attendance | `PATCH /api/events/:id/attendance` body `{ user_id: <exec>, target_user_id: <student>, attended_status: true }` with exec token | HTTP 200; student's `registration_records[].attended_status` becomes `true` | HTTP 200; verified via registrants list: `Demo Hala=true` | ✅ PASS |
| TC-04 | **Account lockout** — 10 wrong passwords | 10 × `POST /api/auth/login` with correct email + wrong password, then 11th attempt with **correct** password | 10th failure locks account; 11th attempt returns HTTP 429 even with correct password; unlocks after 10 minutes | Attempts 1–10 → 400 with remaining-attempt messages; 11th (correct pw) → 429 `Account locked due to too many failed attempts. Try again after 10 minutes.` | ✅ PASS |
| TC-05 | **Department eligibility gating** | `POST /api/clubs/apply` as student from dept **DEMO** to a club restricted to `["CSE"]` | HTTP 403 — `"This club is restricted to: CSE. Your department (DEMO) is not eligible."` | HTTP 403 with exact message | ✅ PASS |
| TC-06 | **Portfolio PDF via query token** | `GET /api/events/portfolio/:user_id?token=<jwt>` (browser `window.open` cannot set headers) | HTTP 200, `application/pdf` stream | HTTP 200, PDF served | ✅ PASS |
| TC-07 | **Cascade delete** — executive deleted | `DELETE /api/users/:id` for an executive with memberships + posted notices | HTTP 200; user removed; their memberships and notices removed too; HTTP 200 with `{ deleted_memberships, deleted_notices }` counts | HTTP 200, cascades applied (cannot delete own account → 403 tested separately) | ✅ PASS |

## Test environment

- **Backend:** Express 5 + Mongoose on `localhost:5000`, MongoDB Atlas (`MONGO_URI`)
- **Frontend:** served via `http-server` on `localhost:8080`, Chrome-based OpenCode browser
- **Test users:** `none@gmail.com` (executive), `demo@gmail.com` (student)
- **Automation:** `backend/test-tmp.js` (Node 18+ `fetch`), 16/16 assertions passed
