# Design decisions

One entry per non-obvious choice: what, why, alternatives considered.

## D1. Shared workspace ships TypeScript source, not a build

**What:** `@campusspace/shared` exports `src/index.ts` directly. The client (Vite), tests (Vitest) and server dev (tsx) compile it in place, and the server production build (tsup) bundles it with `noExternal`.
**Why:** There's no build step or watcher to keep in sync, and no stale `dist`. The server runtime image needs only the server's own npm dependencies.
**Alternatives:** compiling shared to `dist` with project references (an extra build step, and stale-output bugs in dev). Copying types into each app (the copies drift apart).

## D2. Express 5, with an explicit `asyncHandler` anyway

**What:** Express 5 forwards rejected promises to the error middleware natively. Every async controller is still wrapped in `asyncHandler`.
**Why:** It keeps the "no unhandled rejection" guarantee explicit and independent of the Express version. It's also the one place where a handler declares the types of its validated `params`/`body`/`query`. Express infers those from the first middleware (`validate()`), so it can't see them. The wrapper returns a plain `RequestHandler` and narrows the request type internally.
**Alternatives:** relying on Express 5 alone (implicit, and the typing problem stays). A combined `route(schema, handler)` factory (less conventional, and it hides validation from the route definition).

## D3. `validate()` replaces req fields with parsed values

**What:** On success, `req.body`, `req.params` and `req.query` are replaced with Zod's parsed output (coerced, defaulted, unknown keys stripped). `req.query` is a getter in Express 5, so it's shadowed with `Object.defineProperty`. All three locations are checked before responding, so one 400 lists every field error. Each error carries a `location` and a `path` relative to it, which lets the client map errors to inputs by name.
**Alternatives:** storing results in `res.locals` (controllers would read from two places). Failing on the first location (worse form UX).

## D4. One error shape, produced in one place

**What:** `AppError` subclasses carry status, code and optional details. `toAppError()` maps Zod, Mongoose cast/validation, duplicate-key (409 `DUPLICATE_KEY`) and body-parser errors. Anything else becomes a generic 500 `INTERNAL_ERROR`; the real error is logged, never returned. Unknown routes get 404 `ROUTE_NOT_FOUND`. Rate-limit rejections also go through the error middleware, so 429s use the same shape.
**Alternatives:** per-controller `try/catch` and `res.status().json()` (inconsistent, easy to leak internals).

## D5. Config validated with Zod at import time, frozen

**What:** `parseEnv()` is a pure, tested function. `config` is parsed once on startup and fails fast with every invalid variable listed. Empty strings count as unset. `dotenv` is skipped under `NODE_ENV=test`, so a developer's `.env` can never leak into tests.
**Alternatives:** reading `process.env` ad hoc (typos and missing secrets only surface at runtime).

## D6. `createApp(config)` factory, separate from `index.ts`

**What:** The app is built without listening or connecting to the DB. Tests create a fresh app per case with config overrides, for example a tiny rate limit. `index.ts` owns the DB connection, the port and graceful shutdown.

## D7. Rate limiting: in-memory, per IP, health exempt

**What:** `express-rate-limit` with its default memory store, a general `/api` limit (configurable) and `/api/health` mounted before the limiter. `TRUST_PROXY` is configurable because the docker setup sits behind nginx and needs the real client IP. Auth routes get their own, stricter limiter built with the same factory.
**Trade-off:** the memory store is per process. Several API instances would need a shared store (Redis). That's noted as a known limitation.

## D8. Tests: one in-memory replica set per run, one database per test file

**What:** Vitest `globalSetup` starts a single-node `MongoMemoryReplSet` (wiredTiger, MongoDB 7.0.14 pinned in `server/package.json`) and passes its URI to workers with `provide/inject`. Each test file connects to its own randomly named database, syncs indexes, clears collections after each test, and drops the DB at the end.
**Why:** Transactional booking creation needs a replica set. Separate DBs let files run in parallel without interfering. A dedicated test checks that commit and rollback work, so the infrastructure itself is covered.

## D9. Same-origin API behind a proxy in both dev and docker

**What:** The client calls the relative path `/api`. In dev, Vite proxies it to `:4000`. In docker, nginx proxies it to the `server` container. CORS is still restricted to `CLIENT_ORIGIN` with credentials, for direct cross-origin use.
**Why:** The JWT cookie stays first-party with `SameSite=Lax`. No `SameSite=None` and no third-party cookie problems.

## D10. Docker Mongo replica set is initiated by its healthcheck

**What:** `mongod --replSet rs0`. The healthcheck runs `rs.initiate()` if the set isn't initiated yet, and reports healthy only once the node is a writable primary. The API waits for `service_healthy`. The member host is `mongo:27017`, so tools on the host machine must connect with `directConnection=true`.
**Alternatives:** a one-shot init container (one more service to explain). A keyfile/auth setup (out of scope for a local demo).

## D11. Toolchain versions

**What:** TypeScript 6.0 (typescript-eslint doesn't support TS 7 yet), React 18 as specified, React Router 7 (v8 requires React 19), Vite 8, Vitest 5, Tailwind 4, ESLint 10 with type-aware `recommendedTypeChecked` (catches floating promises and `any` leaks).

## D12. Session = short JWT in an httpOnly cookie, user re-loaded on every request

**What:** The token carries only `sub` (the user id), is signed HS256 (the algorithm is pinned when verifying, so `alg=none` is rejected), and expires after `JWT_TTL_MINUTES` (default 8 h). It lives in the `cs_session` cookie: `HttpOnly`, `SameSite=Lax`, `Secure` by default in production. `requireAuth` loads the user from MongoDB on each request.
**Why:** JavaScript can never read the token (XSS can't steal it). Because the user is re-loaded, role changes and deleted accounts take effect immediately instead of when the token expires. The cost is one indexed `findById` per authenticated request.
**Alternatives:** role claims inside the JWT (stale until expiry). A token in localStorage plus an `Authorization` header (readable by any injected script). Server-side sessions in MongoDB (more moving parts, and no real benefit at this scale).

## D13. CSRF: SameSite=Lax plus a JSON-only API

**What:** No CSRF token. Cross-site POSTs never carry a Lax cookie. The API only parses `application/json` bodies, which a cross-site page can't send without a CORS preflight, and CORS only allows `CLIENT_ORIGIN`.
**Alternatives:** double-submit CSRF tokens (needed for cookie auth with `SameSite=None` or form posts, neither of which applies here).

## D14. Self-registration always creates a STUDENT

**What:** `POST /auth/register` has a strict schema, so a `role` field is rejected with 400 rather than silently ignored. Faculty and admin accounts come from the seed script (or would come from an admin tool).
**Why:** Letting users pick FACULTY would hand out larger booking limits and auto-approval to anyone. There's no institutional identity provider to verify a role against.
**Alternatives:** choosing a role at sign-up with admin verification (needs a user-management workflow that's out of scope).

## D15. Login doesn't reveal which emails exist

**What:** A wrong password and an unknown email return the same 401 `INVALID_CREDENTIALS`. Both paths do one bcrypt comparison (against a fixed dummy hash when the email is unknown), so response time doesn't leak the difference either. Registration does reveal a taken email (409 `EMAIL_TAKEN` on the `email` field), which a sign-up form can't avoid. It's rate limited together with login.

## D16. Password rules

**What:** 8-72 bytes, at least one letter and one number. The 72-byte cap is bcrypt's input limit; longer passwords are refused so the extra characters aren't silently ignored. Login only checks the password is non-empty, so it gives no hints about the policy. Emails are trimmed and lowercased before validation and storage, and a unique index (not just a pre-check) guarantees one account per email under concurrent sign-ups.

## D17. Client auth state lives in the TanStack Query cache

**What:** `['auth','me']` holds `undefined` (still loading), `null` (signed out) or the user. `/auth/me` answering 401 resolves to `null`, not an error. Login and register write the returned user into the cache. Logout and session expiry clear every other cached query, since that data may belong to the previous user. A global `QueryCache`/`MutationCache` error hook treats any 401 `UNAUTHORIZED` as an expired session; a 401 `INVALID_CREDENTIALS` from the login form doesn't count. Route guards redirect to `/login` and remember where the user was headed, but only same-app paths are honoured, so there's no open redirect.
**Alternatives:** a separate React context or store for auth (a second source of truth that has to be kept in sync with the server).

## D18. Rooms: fixed feature catalogue, free-text lab equipment

**What:** Features (`PROJECTOR`, `AC`, `WHITEBOARD`, …) are an enum shared by server and client. Equipment is a free-text list and is only allowed on labs: a `ROOM` with equipment is a 400 on the `equipment` field. The rule is checked against the room as it will be after an update, so turning a lab into a room requires clearing its equipment.
**Why:** Search filters need exact, predictable feature values. Lab apparatus varies too much to enumerate, and it's displayed rather than filtered on.
**Alternatives:** free-text features (typos break filtering). A separate equipment collection (overkill for a display list).

## D19. Room names are unique per building, case-insensitively

**What:** A unique index on `{ building, name }` with collation `{ locale: 'en', strength: 2 }`. The service pre-checks with the same collation, so the error lands on the `name` field as 409 `ROOM_NAME_TAKEN`. A duplicate-key error from a concurrent create is mapped to the same response.
**Why:** "Lab 1" and "lab 1" in the same building would confuse people booking. Different buildings legitimately reuse names ("Seminar Room 101").

## D20. Soft delete, with inactive rooms visible only to admins

**What:** `DELETE /rooms/:id` sets `isActive=false` and is idempotent (204). `PATCH { isActive: true }` restores the room. Non-admins never see inactive rooms: they're filtered out of lists, and detail returns 404. Admins see them only when they ask for them (`includeInactive=true`); a non-admin passing that flag simply gets active rooms.
**Why:** Bookings and audit history reference rooms, so hard deletes would orphan them.
**Bookings:** see D27. New bookings on an inactive room are refused; existing ones are left alone.

## D21. Pagination helper and list query conventions

**What:** Every list takes `page` (≥1) and `limit` (1–100, default 20) and returns `{ items, meta: { page, limit, total, totalPages } }`. The page and the count run in parallel, and `_id` is appended to every sort so pages never overlap or skip documents. List parameters accept both `?features=A,B` and repeated keys; the client sends repeated keys. Name search escapes regex metacharacters, so user input is matched literally.
**Trade-off:** skip/limit gets slower on very deep pages. That's fine at campus scale; cursor pagination would be the upgrade.

## D22. Room filters live in the URL

**What:** The rooms page reads filters and page number from the query string and writes them back on Apply. The filter form edits a local draft, so typing doesn't fire a request per keystroke. The previous page stays on screen while the next loads (`keepPreviousData`).
**Why:** Filtered views can be bookmarked and shared, and back/forward behave as expected.

## D23. No double bookings: a transaction plus a per-room lock document

**What:** Booking creation runs in `session.withTransaction`. Its first write is `$inc: { lockVersion: 1 }` on the room document. Only after that does it check for overlaps and insert. Two transactions booking the same room both write that one document, so the second hits a write conflict. `withTransaction` retries it once the first has committed; the retry sees the new booking and fails with 409 `BOOKING_CONFLICT`. Overlap is `existing.start < new.end && existing.end > new.start` over PENDING/APPROVED bookings, so touching ranges are fine. The `{ room, status, start, end }` index serves that query.
**Why:** "Check, then insert" on its own is a race: both requests can see a free slot. The test suite fires 20 parallel requests at one slot and expects exactly one 201 and 19 × 409. With the lock write removed, all 20 succeed.
**Alternatives:** a unique index on discrete slot documents (one per 15 minutes per room: many writes, awkward for variable lengths). An application-level mutex (breaks with more than one server process). Optimistic retry with a version check (the same idea, done by hand).

## D24. The same lock on the user keeps the daily limit honest

**What:** Inside the same transaction the user's own document also gets a `$inc lockVersion`. That serialises one user's concurrent requests even when they target different rooms, so three parallel 1.5 h requests from a student (limit 2 h) give one 201 and two 403s. `lockVersion` is `select: false` on both models and never leaves the API.
**Why:** Without it, each request counts the user's existing hours before the others commit, and all of them pass. A test shows exactly that failure when the lock is removed.

## D25. Policy rules are pure functions in `policies/`

**What:** `rolePolicy(role)` returns the limits (STUDENT: 2 h/day, 14 days ahead, labs need approval; FACULTY: 8 h/day, 60 days, auto-approved; ADMIN: no daily or advance limit). Timing, advance-window and daily-limit checks and the status state machine are plain functions, unit-tested without a database. All the limits come from env. Error codes:

- 400 `VALIDATION_ERROR` on `start`/`end`: 15-minute grid, start in the future, end after start, max duration. These are field errors the form shows inline.
- 403 `ADVANCE_LIMIT_EXCEEDED` and 403 `DAILY_LIMIT_EXCEEDED`: the request is well-formed, but this user isn't allowed to make it.
- 409 `BOOKING_CONFLICT` and 409 `ROOM_INACTIVE`: they depend on the current state of the data.

A "day" for the daily limit is a campus-time-zone calendar day (Luxon). A booking that crosses midnight counts towards each day for the part that falls on it. PENDING bookings count, because they hold the slot.

## D26. Status changes: one state machine, one transaction each

**What:** PENDING → APPROVED | REJECTED | CANCELLED, APPROVED → CANCELLED; REJECTED and CANCELLED are terminal. Anything else is 409 `INVALID_STATUS_TRANSITION`, and a change to a booking that has already started is 409 `BOOKING_ALREADY_STARTED`. Each change saves the booking, its `bookingEvents` entry and (for approve/reject) the owner's notification in one transaction, so the audit log and notifications can never disagree with the booking. Two admins deciding the same request at once write-conflict, and the loser gets the 409. Rejecting requires a reason; approving and cancelling take an optional one. Owners cancel their own bookings (reason optional, no notification). Admins can cancel anyone's: for someone else's booking a reason is required and the owner gets a `BOOKING_CANCELLED` notification. To any other user, someone else's booking is a 404, as on the detail view.
**Alternatives:** status history embedded in the booking document (grows without bound and is harder to query across bookings).

## D27. Deactivated rooms refuse new bookings; existing ones stay

**What:** Booking an inactive room is 409 `ROOM_INACTIVE`. Deactivating a room doesn't touch its existing bookings.
**Why:** Deactivation is a catalogue change (the room is closing or being renovated), and the admin may still honour what's already booked. Cancelling bookings in bulk, with notifications, is what blackouts are for, and they come with a preview-and-confirm step.

## D28. The client works in campus time, whatever the browser's zone

**What:** The booking form picks a date plus start/end times from 15-minute selects, which are interpreted in the campus zone from `GET /bookings/policy` and converted to UTC with Luxon before sending. All booking times are displayed in that zone too. The same endpoint gives the form its hints (daily hours, advance window, whether this room type needs approval), and the client pre-checks only the obvious things (end after start, max duration). Every rule is enforced on the server.
**Why:** A visitor whose laptop is set to another zone would otherwise book the wrong hour.

## D29. Blackouts target a room or a building, matched at booking time

**What:** A blackout has `scope` ROOM (with `room`) or BUILDING (with `building`), plus `start`, `end` and a reason. Booking creation, inside its transaction and after the room lock, looks for a blackout matching either the room's id or (for BUILDING scope) the room's building, overlapping the requested range. If one exists the response is 409 `ROOM_BLACKED_OUT`, and the message says when and why. Touching ranges are allowed, as with bookings. Blackouts use the same 15-minute grid and "start in the future" rule, with no maximum length.
**Why:** Matching a building by name when booking, rather than expanding the blackout into one record per room, means a room added to that building later is covered too. Two small indexes (`{ room, start, end }` and `{ scope, building, start, end }`) keep the check cheap.

## D30. Preview, then confirm, in one transaction with room locks

**What:** `POST /blackouts/preview` takes the same body as create and returns the bookings that would be cancelled, without writing anything. `POST /blackouts` then does everything in one transaction:

- bumps `lockVersion` on every room in scope;
- inserts the blackout;
- cancels the affected bookings with reason `BLACKOUT`;
- writes one `bookingEvents` entry per booking (actor = the admin);
- sends each owner a `BOOKING_CANCELLED_BY_BLACKOUT` notification.

Because a booking transaction bumps the same room field, a booking racing a blackout either commits first and is cancelled by it, or retries afterwards and gets `ROOM_BLACKED_OUT`. A test fires parallel bookings at a room while the blackout is created and checks that no active booking is left inside it. With the room lock removed, that test fails.
**Trade-off:** confirm cancels whatever overlaps at commit time, which can include a booking made between preview and confirm. The response reports the actual count (`cancelled`) and the UI shows it. Any edit to the form throws the preview away, so the admin always confirms what they last previewed.
**Alternatives:** have the client send back the previewed booking ids and refuse on mismatch (strict, but an extra round trip for a very rare case).

## D31. Bookings already in progress are not cancelled by a blackout

**What:** Affected bookings are the active ones that overlap and haven't started yet. Bookings already under way are left alone, as the state machine forbids cancelling a started booking (D26).
**Why:** A meeting already happening can't be undone retroactively, and changing history for it would be misleading. Since blackouts must start in the future, this only affects a booking that is running when the admin confirms and overlaps the blackout's start.

## D32. Blackouts are created and lifted, not edited

**What:** The admin API is list, preview, create and delete ("lift"). There is no update. Lifting reopens the slot but doesn't restore bookings it cancelled.
**Why:** Changing a blackout's time range would need its own preview/cascade and an "un-cancel" story. Lift-and-recreate covers it with the existing, tested paths. Owners whose bookings were cancelled were already told, and may have booked elsewhere.

## D33. Availability search: exclude busy rooms, then filter the catalogue

**What:** `GET /api/rooms/available?start&end` plus the room-list filters (`type`, `building`, `minCapacity`, `features`, `q`, paging) returns active rooms free for the whole range. It runs three indexed queries:

1. `distinct('room')` over active bookings overlapping the range, using `{ status, start, end }`.
2. Blackouts overlapping the range, using `{ end, start }`.
3. The room query with the usual filters plus `_id $nin` (busy rooms and ROOM blackouts) and `building $nin` (BUILDING blackouts), using the room indexes.

Overlap uses the same rule as bookings, so touching ranges count as free, and the catalogue filters are the same code as the room list. Tests run `explain()` on each step and check the expected index is used, not a collection scan.
**Why:** Campus scale means the busy set is small (rooms × overlapping bookings), so a `$nin` list is cheap and the room query stays a plain, paginated find.
**Alternatives:** an aggregation with `$lookup` into bookings per room (one round trip, but harder to index and paginate). Precomputed slot documents (fast reads, many writes, awkward with variable lengths and blackouts).

## D34. A search range follows the booking rules

**What:** The searched range must pass the same checks as a booking: 15-minute grid, future start, maximum duration, and the caller's advance window (403 `ADVANCE_LIMIT_EXCEEDED`). The caller's daily hours aren't checked, because they depend on which room the user then picks and what else they book. Results link to the booking form with room, date and times filled in.
**Why:** Every listed room should be bookable by the person searching. Showing a student rooms they can't book 30 days ahead would only lead to a refusal later.

## D35. FullCalendar 6.1 with the Luxon plugin, loaded on demand

**What:** The calendars use FullCalendar 6.1 (`timegrid`, `daygrid`, `interaction`, `luxon3`) with `timeZone` set to the campus zone, so the grid shows campus time in any browser, matching the booking form. They're loaded with `React.lazy`, which keeps the main bundle about 260 kB smaller; pages without a calendar never download it.
**Why 6.1 and not 7:** FullCalendar 7 has no Luxon plugin yet and depends on a Temporal polyfill. Without a named-zone plugin, events would be drawn in the browser's zone.

## D36. Room calendars show other people's bookings only as busy time

**What:** `GET /api/rooms/:id/schedule?from&to` (at most 42 days, a six-week month view) returns the room's active bookings and the blackouts covering it. Each entry carries its time and status. The full booking (who, purpose) is included only for its owner and for admins; for everyone else `booking` is `null` and the calendar says "Booked" or "Requested".
**Why:** People need to see when a room is taken to pick a free slot, but who booked it and why is personal.

## D37. Calendar interactions reuse the existing flows

**What:** The calendar fetches only the visible range, with TanStack Query keyed under `bookings`, so any booking, approval or blackout refreshes open calendars. Dragging over free time opens the normal booking form with the room, date and times filled in, and the form and server then apply every rule. Selections across midnight or in the past are refused straight away. Clicking a booking opens a panel under the calendar with the same `BookingActions` component as the detail page (approve/reject for admins, cancel for the owner or an admin).
**Why:** One path for each action means one set of rules and tests. The calendar is only another way into it.

## D38. Responsive header

**What:** Below the `lg` breakpoint the navigation and user menu fold behind a Menu button (`aria-expanded`/`aria-controls`), and following a link closes the menu. The calendar switches to a single-day view with a compact toolbar on narrow screens, and wide tables scroll horizontally inside their card.

## D39. End-to-end tests run against their own throwaway stack

**What:** `npm run e2e` (Playwright, Chromium) starts the real API from `server/test/e2eServer.ts` on an in-memory MongoDB replica set with the demo data, plus the Vite dev server proxying to it. Before each test, a fixture calls `POST /reset` on a second port bound to `127.0.0.1`, which restores the demo data. Tests run one at a time against that shared database. Each user in a multi-user flow (student and admin) gets their own browser context.
**Why:** The tests exercise the same code that ships (real cookies, transactions, the proxy) without touching anyone's database or the Docker stack, and every test starts from known data. The reset lives on a separate test-only server, so the app has no test routes that could be left enabled in production.
**Alternatives:** Running against the Docker stack would be slower to reset and would depend on its state. Mocking the API in the browser would skip what these tests exist to check. A reset route inside the app, guarded by `NODE_ENV`, is one misconfiguration away from wiping data.

## D40. What the end-to-end suite covers

**What:** It covers the flows that cross the client–server boundary or involve two users: search → book, a lab request → admin approval → the student's notification, a blackout cancelling a booking and notifying its owner, a conflicting booking shown as a form error, drag-to-book on the room calendar, and the phone layout. Edge cases stay in the much faster API and component tests.
**Why:** Each browser test costs seconds and is the most brittle kind, so the suite proves the pieces work together and leaves the rules to the API and component tests.
