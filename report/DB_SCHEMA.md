# Chapter 3 — Database Schema (MongoDB / Mongoose)

UCHMS uses **MongoDB** as its document database, accessed through **Mongoose ODM**.
Five collections (models) store all portal data. IDs are `ObjectId` and referenced
across collections (no SQL foreign keys — references are resolved with `.populate()`).

---

## 1. `users`

| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| `_id` | ObjectId | PK | Auto-generated |
| `student_id` | String | **Unique**, required | University roll number |
| `full_name` | String | required | Display name |
| `email` | String | **Unique**, required, lowercase | Login identifier |
| `password_hash` | String | required | bcrypt hash (cost 10) |
| `department` | String | required | Student's department |
| `role` | String | enum `['student','executive']`, default `'student'` | Authorization role |
| `failed_login_attempts` | Number, default 0 | | Wrong-password counter |
| `locked_until` | Date, default null | | Lockout expiry (10 min after 10 failures) |
| `created_at` | Date, default now | | Registration timestamp |

---

## 2. `clubs`

| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| `_id` | ObjectId | PK | Auto-generated |
| `club_name` | String | **Unique**, required | Club name |
| `category` | String | required | e.g. Technical, Cultural |
| `description` | String | required | Club description |
| `departments` | [String] | default `[]` | Eligible departments; empty = all |
| `executive_ids` | [ObjectId] → `users` | default `[]` | Club executives |
| `created_at` | Date | default now | Creation timestamp |

---

## 3. `memberships`

| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| `_id` | ObjectId | PK | Auto-generated |
| `user_id` | ObjectId → `users` | required | Applicant |
| `club_id` | ObjectId → `clubs` | required | Target club |
| `status` | String | enum `['PENDING','APPROVED','REJECTED']`, default `'PENDING'` | Approval state |
| `role` | String | default `'General Member'` | Role inside the club |
| `joined_date` | Date | default now | Set on approval |
| *(compound unique)* | `user_id + club_id` | **Unique** | Prevents duplicate applications |

---

## 4. `events`

| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| `_id` | ObjectId | PK | Auto-generated |
| `club_id` | ObjectId → `clubs` | required | Host club |
| `title` | String | required | Event name |
| `date_time` | Date | required | Schedule |
| `venue` | String | required | Location |
| `capacity` | Number, default 50 | | Max registrations |
| `registration_records` | [Subdocument] | default `[]` | Embedded RSVPs (see below) |
| `created_at` | Date | default now | Creation timestamp |

**`registration_records[]` subdocument:**

| Field | Type | Description |
|-------|------|-------------|
| `user_id` | ObjectId → `users` | Registrant |
| `registered_at` | Date | RSVP timestamp |
| `attended_status` | Boolean, default `false` | Attendance flag (exec-marked) |
| `role` | String | e.g. `Active Participant` |

---

## 5. `notices`

| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| `_id` | ObjectId | PK | Auto-generated |
| `club_id` | ObjectId → `clubs` | required | Publishing club |
| `title` | String | required | Notice headline |
| `content` | String | required | Body text |
| `is_member_only` | Boolean, default `false` | | Restricts visibility to members |
| `posted_by` | ObjectId → `users` | required | Executive author |
| `created_at` | Date | default now | Publication timestamp |

---

## Entity-Relationship summary

```
User 1 ──── N Membership N ──── 1 Club
Club 1 ──── N Event
Club 1 ──── N Notice
User 1 ──── N Event (via embedded registration_records)
User 1 ──── N Notice (posted_by)
```

> See `design/fig-3.3-er-diagram.jpeg` for the full ER diagram.
