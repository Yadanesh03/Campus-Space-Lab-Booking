# CampusSpace — Room & Lab Booking

CampusSpace lets students and faculty find and book campus rooms and labs, and lets
administrators manage the room catalogue, approve lab requests and close rooms for
maintenance or exams. It is a TypeScript MERN monorepo: MongoDB, Express 5, React 18 and
Node 24.

- [Quick start](#quick-start-docker)
- [Demo accounts](#demo-accounts)
- [What it does](#what-it-does)
- [Architecture](#architecture)
- [API reference](#api-reference)
- [Testing](#testing)
- [Local development](#local-development)
- [Configuration](#configuration)
- [Security](#security)
- [Known limitations](#known-limitations)

Design decisions, with their reasons and the alternatives considered, are logged in
[DECISIONS.md](DECISIONS.md). [PLAN.md](PLAN.md) tracks the build order.

## Quick start (Docker)

```bash
cp .env.example .env            # then set JWT_SECRET (a generator command is in the file)
docker compose up --build
docker compose exec server node dist/seed.js --force   # load the demo data
```

- Web app: http://localhost:8080 (nginx serves the client and proxies `/api`)
- API health: http://localhost:4000/api/health

The stack is MongoDB 7 as a single-node replica set (transactions need one), the API, and
the client behind nginx. `--force` is needed because the container runs with
`NODE_ENV=production`, and the seed script refuses to wipe a production database without it.

## Demo accounts

All use the password `Campus123`.

| Role    | Email                  | Name           |
| ------- | ---------------------- | -------------- |
| Admin   | `admin@campus.test`    | Asha Admin     |
| Faculty | `faculty@campus.test`  | Farhan Faculty |
| Student | `student@campus.test`  | Sara Student   |
| Student | `student2@campus.test` | Sam Student    |

New sign-ups are always students; faculty and admin accounts come from the seed data.

The seed creates 11 rooms and labs across Main Block, Science Block and Engineering Block.
One of them, "Old Drafting Room", is deactivated to show soft deletion. It also adds four
upcoming bookings, relative to the day you seed. Two of them are pending lab requests, so the
approvals queue has something in it.

## What it does

**Everyone (signed in)**

- Browse rooms and labs, filtering by name, type, building, minimum capacity and features.
- **Find a free room**: pick a date and time to list every room free for the whole slot,
  with the same filters. Each result links to the booking form with the slot filled in.
- **Book** from a room page. The form shows the rules that apply to you, and server
  validation errors appear next to the field they concern.
- **Room calendar** (day/week/month) on each room page shows bookings and blackouts. Drag
  across free time to book it. Other people's bookings show only as "Booked" or "Requested".
- **My bookings**: upcoming and past lists plus a calendar. Cancel a booking that hasn't
  started, and see each booking's full status history.
- **Notifications** (the bell in the header) when a request is approved or rejected, or a
  booking is cancelled by an administrator or a blackout.

**Administrators**

- **Approvals**: pending requests, soonest first. Approve with an optional note, or reject
  with a required reason. The same actions are available from the room calendar.
- **All bookings**: every booking, filterable by status, room and date range.
- **Manage rooms**: create, edit and deactivate rooms. Deactivated rooms keep their history
  and can be reactivated, but take no new bookings.
- **Blackouts**: close one room or a whole building for a time range. A preview lists the
  bookings that would be cancelled. Confirming cancels them and notifies their owners.
- Cancel anyone's booking, with a reason that is sent to the owner.

### Booking rules

| Role    | Hours per day | Booking window | Approval                 |
| ------- | ------------- | -------------- | ------------------------ |
| Student | 2 h           | 14 days ahead  | Labs need admin approval |
| Faculty | 8 h           | 60 days ahead  | Auto-approved            |
| Admin   | —             | —              | Auto-approved            |

- Bookings are on a 15-minute grid, start in the future and last at most 4 hours.
- A pending request already holds its slot: nobody else can book over it.
- "Per day" is a calendar day in the campus time zone (`CAMPUS_TIMEZONE`, default
  `Asia/Kolkata`). All times in the UI are campus times, whatever the browser's zone.
- Limits are environment variables, listed under [Configuration](#configuration).

### Booking lifecycle

```
            ┌─ approve (admin) ─► APPROVED ─┐
PENDING ────┤                               ├─ cancel (owner/admin, before start) ─► CANCELLED
            ├─ reject (admin) ──► REJECTED  │
            └───────────────────────────────┘
```

Rooms that need no approval go straight to `APPROVED`. A blackout cancels with the reason
`BLACKOUT`. Every transition is recorded as a booking event (who, when, from, to, reason),
which the booking page shows as its history.

## Architecture

```
shared/   API contract: DTOs, request/response types, error codes, enums
server/   Express API      routes → controllers → services → models
client/   React SPA        feature folders: api.ts → hooks.ts (TanStack Query) → pages
e2e/      Playwright tests against the real client and API
```

**Server** (`server/src`)

| Layer                    | Responsibility                                                                                                      |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------- |
| `routes/`                | URL, auth and role guards, request validation (Zod schemas in `schemas/`)                                           |
| `controllers/`           | HTTP in/out only: read validated input, call a service, send the DTO                                                |
| `services/`              | Use cases and transactions; no `req`/`res`                                                                          |
| `policies/`              | Pure booking rules (time grid, role limits, the status state machine), unit-tested without a database               |
| `models/`                | Mongoose schemas, indexes, and the DTO mappers (`toBookingDto` etc.) that decide exactly which fields leave the API |
| `middleware/`, `errors/` | Auth, validation, rate limits, and one error handler that shapes every error response                               |

**Errors** all have one shape:

```json
{
  "error": {
    "code": "BOOKING_CONFLICT",
    "message": "This room is already booked for part of that time",
    "details": []
  }
}
```

`details` lists field errors (`{ path, message, location }`) for validation failures; the
client maps them onto form fields. Codes are shared with the client (`shared/src/api.ts`).

**Double booking** is prevented inside a MongoDB transaction. Creating a booking first
increments a `lockVersion` counter on the room document. Two concurrent bookings for the same
room therefore write-conflict, and the transaction driver retries the loser, which then sees
the winner's booking. Daily-hour limits lock the user the same way, and creating a blackout
locks every room it covers. Tests fire concurrent requests and check that exactly one wins;
they fail if the lock is removed. See D23, D24 and D30 in DECISIONS.md.

**Time** is stored in UTC. Per-day rules, the booking form and the calendars work in the
campus time zone using Luxon, so a browser in another zone still books campus wall-clock
times.

**Client** state is server state: TanStack Query caches each resource under hierarchical
keys, so any booking change refreshes lists, calendars and counts. Every page has explicit
loading, empty and error states. FullCalendar is loaded lazily, only on pages with a calendar.

**Auth** uses a JWT in an httpOnly, SameSite=Lax cookie. The client never touches the token,
and the API is same-origin through the Vite proxy or nginx.

## API reference

All routes are under `/api`. All but health and auth need a session cookie; **A** marks
admin-only routes. List endpoints take `page` and `limit` (max 100) and return
`{ items, meta: { page, limit, total, totalPages } }`.

| Method & path                     |     | Purpose                                                                              |
| --------------------------------- | --- | ------------------------------------------------------------------------------------ |
| `GET /health`                     |     | Liveness and database status                                                         |
| `POST /auth/register`             |     | Create a student account and sign in                                                 |
| `POST /auth/login`                |     | Sign in (sets the cookie)                                                            |
| `POST /auth/logout`               |     | Sign out (clears the cookie)                                                         |
| `GET /auth/me`                    |     | The signed-in user                                                                   |
| `GET /rooms`                      |     | Rooms; `q`, `type`, `building`, `minCapacity`, `features`, `includeInactive` (A)     |
| `GET /rooms/buildings`            |     | Building names                                                                       |
| `GET /rooms/available`            |     | Rooms free for `start`–`end`, with the same filters                                  |
| `GET /rooms/:id`                  |     | One room                                                                             |
| `GET /rooms/:id/schedule`         |     | Bookings and blackouts for `from`–`to` (≤ 42 days); others' bookings without details |
| `POST /rooms`                     | A   | Create a room                                                                        |
| `PATCH /rooms/:id`                | A   | Update a room (including reactivating it)                                            |
| `DELETE /rooms/:id`               | A   | Deactivate a room (soft delete)                                                      |
| `GET /bookings/policy`            |     | The rules for the signed-in user (limits, approval, grid, time zone)                 |
| `POST /bookings`                  |     | Book `{ roomId, start, end, purpose }`                                               |
| `GET /bookings/mine`              |     | Own bookings; `scope=upcoming\|past\|all`, optional `from`/`to`                      |
| `GET /bookings`                   | A   | All bookings; `status`, `roomId`, `userId`, `from`, `to`                             |
| `GET /bookings/:id`               |     | A booking and its history (owner or admin)                                           |
| `POST /bookings/:id/approve`      | A   | Approve, optional `reason` (note)                                                    |
| `POST /bookings/:id/reject`       | A   | Reject, `reason` required                                                            |
| `POST /bookings/:id/cancel`       |     | Cancel (owner or admin; `reason` required when cancelling someone else's)            |
| `GET /notifications`              |     | Own notifications, newest first                                                      |
| `GET /notifications/unread-count` |     | Unread count                                                                         |
| `POST /notifications/:id/read`    |     | Mark one read                                                                        |
| `POST /notifications/read-all`    |     | Mark all read                                                                        |
| `GET /blackouts`                  | A   | Blackouts (`upcoming=true` by default)                                               |
| `POST /blackouts/preview`         | A   | Bookings a blackout would cancel                                                     |
| `POST /blackouts`                 | A   | Create a blackout and cancel what it covers                                          |
| `DELETE /blackouts/:id`           | A   | Lift a blackout                                                                      |

Status codes: `400` validation, `401` not signed in, `403` role or ownership (and booking
limits), `404` unknown or hidden resource, `409` conflicts (`BOOKING_CONFLICT`,
`ROOM_BLACKED_OUT`, `INVALID_STATUS_TRANSITION`, …), `429` rate limited.

## Testing

```bash
npm test               # server + client unit/integration tests
npm run e2e:install    # once: download Chromium for Playwright
npm run e2e            # browser end-to-end tests
```

| Suite                      | Tools                                    | Covers                                                                                                                                            |
| -------------------------- | ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `server/test/unit`         | Vitest                                   | Booking rules, state machine, time handling                                                                                                       |
| `server/test/api`          | Vitest, Supertest, in-memory replica set | Every endpoint, including auth, validation, permissions, error shapes, concurrency races and index use (`explain()`)                              |
| `client/src/**/*.test.tsx` | Vitest, React Testing Library            | Forms (client and server errors), approvals queue, blackouts, availability search, calendars, notifications, navigation                           |
| `e2e/tests`                | Playwright (Chromium)                    | Search and book; lab request → admin approval → notification; blackout cancellation; booking conflict; drag-to-book on the calendar; phone layout |

The end-to-end suite starts its own API (`server/test/e2eServer.ts`) on an in-memory MongoDB
seeded with the demo data, plus the Vite dev server, and resets the data before each test.
It doesn't touch your database or the Docker stack. Locally it reuses servers that are
already running on its ports (4100, 4101, 5174); on CI (`CI=1`) it always starts fresh.

The first server test run downloads a MongoDB 7 binary (~600 MB), once.

## Local development

Requires Node 24 and a MongoDB 7 **replica set**.

1. Start MongoDB, either:
   - `docker compose up -d mongo`, with
     `MONGODB_URI=mongodb://localhost:27017/campusspace?directConnection=true`, or
   - a local `mongod --replSet rs0 --dbpath <dir>`, then once
     `mongosh --eval "rs.initiate()"`, with
     `MONGODB_URI=mongodb://localhost:27017/campusspace?replicaSet=rs0`.
2. Install and configure:
   ```bash
   npm install
   cp server/.env.example server/.env   # set MONGODB_URI and JWT_SECRET
   npm run seed
   ```
3. `npm run dev` runs the API on :4000 and the client on http://localhost:5173.

| Script                               | Does                                       |
| ------------------------------------ | ------------------------------------------ |
| `npm run dev`                        | API (tsx watch) and client (Vite) together |
| `npm run build`                      | Server bundle (tsup) and client build      |
| `npm test`                           | Server and client tests                    |
| `npm run e2e`                        | Playwright end-to-end tests                |
| `npm run lint` / `npm run typecheck` | ESLint (type-aware) / `tsc` everywhere     |
| `npm run format` / `format:check`    | Prettier                                   |
| `npm run seed`                       | Reset the configured database to demo data |

## Configuration

Server variables (see `server/.env.example`). Everything is validated at startup, and the
server refuses to start with a missing or weak `JWT_SECRET`.

| Variable                                                 | Default                 | Meaning                                                        |
| -------------------------------------------------------- | ----------------------- | -------------------------------------------------------------- |
| `MONGODB_URI`                                            | —                       | MongoDB connection (must be a replica set)                     |
| `JWT_SECRET`                                             | —                       | At least 32 characters                                         |
| `JWT_TTL_MINUTES`                                        | `480`                   | Session length                                                 |
| `CLIENT_ORIGIN`                                          | `http://localhost:5173` | The only origin CORS allows                                    |
| `CAMPUS_TIMEZONE`                                        | `Asia/Kolkata`          | Zone for per-day rules and display                             |
| `COOKIE_SECURE`                                          | on in production        | `Secure` cookie flag; the Docker demo sets it off (plain http) |
| `TRUST_PROXY`                                            | `0`                     | Proxy hops to trust (`1` behind nginx)                         |
| `API_RATE_LIMIT_MAX` / `_WINDOW_MS`                      | `300` / 15 min          | General limit per IP                                           |
| `AUTH_RATE_LIMIT_MAX` / `_WINDOW_MS`                     | `20` / 15 min           | Login and register limit per IP                                |
| `MAX_BOOKING_DURATION_MINUTES`                           | `240`                   | Longest booking                                                |
| `STUDENT_MAX_HOURS_PER_DAY` / `STUDENT_MAX_ADVANCE_DAYS` | `2` / `14`              | Student limits                                                 |
| `FACULTY_MAX_HOURS_PER_DAY` / `FACULTY_MAX_ADVANCE_DAYS` | `8` / `60`              | Faculty limits                                                 |
| `BCRYPT_ROUNDS`, `LOG_LEVEL`, `PORT`                     | `12`, `info`, `4000`    |                                                                |

## Security

- `helmet` on every response. CORS allows only `CLIENT_ORIGIN`, with credentials.
- Rate limits: a strict one on login and register, and a general one on the whole API.
- Passwords are hashed with bcrypt, and inputs over bcrypt's 72-byte limit are refused.
  Unknown emails cost the same bcrypt comparison, so response times don't reveal which
  accounts exist.
- JWTs are signed and verified with a pinned algorithm, and live in an httpOnly,
  SameSite=Lax cookie (`Secure` in production).
- Responses are built by explicit DTO mappers, so password hashes, lock counters and other
  internal fields never leave the API. Other users' bookings on a room calendar carry no
  name or purpose.
- Every request input (body, query string, route params) is validated with Zod; create and
  update bodies reject unknown keys, and search text is regex-escaped. Unknown errors become a generic 500 with no stack trace.
- Secrets come only from the environment. Logs record method, URL and status, never
  headers, cookies or bodies.

## Known limitations

- Notifications are fetched by polling every 30 seconds, not pushed over a WebSocket, so a
  new one can take up to half a minute to appear.
- Blackouts can be created and lifted but not edited; to change one, lift it and create a
  new one. Lifting a blackout doesn't restore the bookings it cancelled.
- A booking already under way when a blackout is confirmed isn't cancelled by it.
- Free-room search checks room availability and the booking rules for the time range, but
  not the searcher's remaining daily hours, so booking a listed room can still be refused
  with `DAILY_LIMIT_EXCEEDED`.
- The blackout form lists at most 100 rooms (one API page). That covers the demo campus; a
  bigger catalogue would need a searchable picker.
- Calendar selections must fall within one campus day; a booking can't span midnight.
- End-to-end tests run in Chromium only.
- Rate limits are kept in memory per API process; running several instances would need a
  shared store such as Redis.
