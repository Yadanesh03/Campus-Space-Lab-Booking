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
**Open point:** what happens to a deactivated room's future bookings is decided together with bookings.

## D21. Pagination helper and list query conventions

**What:** Every list takes `page` (≥1) and `limit` (1–100, default 20) and returns `{ items, meta: { page, limit, total, totalPages } }`. The page and the count run in parallel, and `_id` is appended to every sort so pages never overlap or skip documents. List parameters accept both `?features=A,B` and repeated keys; the client sends repeated keys. Name search escapes regex metacharacters, so user input is matched literally.
**Trade-off:** skip/limit gets slower on very deep pages. That's fine at campus scale; cursor pagination would be the upgrade.

## D22. Room filters live in the URL

**What:** The rooms page reads filters and page number from the query string and writes them back on Apply. The filter form edits a local draft, so typing doesn't fire a request per keystroke. The previous page stays on screen while the next loads (`keepPreviousData`).
**Why:** Filtered views can be bookmarked and shared, and back/forward behave as expected.
