# CampusSpace — Build Plan

Built incrementally, one phase at a time. A phase is done when lint, type-check and all
tests pass.

- [x] **Phase 0 — Scaffolding & tooling**
      Monorepo, TS configs, ESLint/Prettier, docker-compose (Mongo replica set + server + client),
      Zod-validated env config, pino logger, helmet/cors/rate-limit, error-handling skeleton,
      async handler wrapper, health endpoint, test setup with MongoMemoryReplSet, client shell
      (routing, layout, Tailwind, TanStack Query provider, toaster), seed script skeleton.
- [x] **Phase 1 — Auth & roles**
      Register/login/logout/me, bcrypt, JWT httpOnly cookie, `requireAuth`/`requireRole`,
      auth rate limiting. Client login/register, auth state via TanStack Query, protected
      routes, role-aware navigation. Tests for flows, invalid input, protected/wrong-role
      access, rate limit.
- [x] **Phase 2 — Rooms**
      Room model, admin CRUD (soft delete), list/detail with filters and pagination. Client
      room list/detail and admin forms. Seed ~10 rooms/labs across 3 buildings + demo users.
- [x] **Phase 3 — Core booking, policies, approvals, audit log, notifications**
      Transactional booking creation (per-room lock), overlap logic, state machine, role
      policies, approvals, cancellation, `bookingEvents` audit log, notifications. Client
      booking form, my bookings, booking detail with history, approvals queue, bell.
      Tests incl. the 20-parallel-request double-booking test.
- [x] **Phase 4 — Blackouts**
      Model, admin CRUD, preview-then-confirm, cascading cancellations with notifications,
      booking blocked inside blackouts.
- [x] **Phase 5 — Availability search**
      Endpoint + search page; filter tests, partial overlaps, touching ranges, blackouts,
      `explain()` index-usage check.
- [ ] **Phase 6 — Calendar view & UI polish**
      FullCalendar per-room and "my bookings" views, select-to-book, admin actions from the
      calendar, inline server field errors, responsive layout, consistent states. RTL tests
      for the booking form and approvals queue.
- [ ] **Phase 7 — E2E tests, hardening & docs**
      Playwright flows (search+book, lab approval+notification, blackout cancellation,
      conflict error), hardening review, full README.
