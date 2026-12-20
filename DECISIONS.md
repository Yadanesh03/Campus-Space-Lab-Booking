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
