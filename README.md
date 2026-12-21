# CampusSpace — Room & Lab Booking

> Work in progress. See [PLAN.md](PLAN.md) for progress and [DECISIONS.md](DECISIONS.md)
> for design decisions. Architecture, API reference and demo accounts will be documented
> here as those parts land.

MERN monorepo (TypeScript everywhere):

| Workspace | What                                                                  |
| --------- | --------------------------------------------------------------------- |
| `server/` | Express 5 + Mongoose API (`routes → controllers → services → models`) |
| `client/` | React 18 + Vite + TanStack Query + Tailwind                           |
| `shared/` | API contract types shared by both                                     |

## Quick start (Docker)

```bash
cp .env.example .env            # set JWT_SECRET
docker compose up --build
```

- Web: http://localhost:8080
- API health: http://localhost:4000/api/health
- Seed: `docker compose exec server node dist/seed.js --force`

## Demo accounts

Created by the seed script. All use the password `Campus123`.

| Role    | Email                  |
| ------- | ---------------------- |
| Admin   | `admin@campus.test`    |
| Faculty | `faculty@campus.test`  |
| Student | `student@campus.test`  |
| Student | `student2@campus.test` |

New sign-ups are always students. Faculty and admin accounts come from the seed data.

The seed also creates 11 rooms and labs across Main Block, Science Block and Engineering
Block. One of them ("Old Drafting Room") is deactivated, to show the soft-delete behaviour.
It also adds a few upcoming bookings (relative to the day you seed), two of them pending
lab requests, so the admin approvals queue has something in it.

## Booking rules

| Role    | Per day | Booking window | Approval                 |
| ------- | ------- | -------------- | ------------------------ |
| Student | 2 h     | 14 days ahead  | Labs need admin approval |
| Faculty | 8 h     | 60 days ahead  | Auto-approved            |
| Admin   | —       | —              | Auto-approved            |

All bookings are on a 15-minute grid, start in the future and last at most 4 hours. A
pending request already holds its slot. "Per day" means a calendar day in the campus time
zone (`CAMPUS_TIMEZONE`, default `Asia/Kolkata`). Every limit can be changed through env
variables (see `server/.env.example`).

Admins can close a room or a whole building with a **blackout** (Admin → Blackouts). The
page first previews the bookings that would be cancelled. Confirming cancels them (reason
`BLACKOUT`) and notifies their owners, and new bookings in that window are refused with
`ROOM_BLACKED_OUT`.

To find a slot, **Find a free room** lists every room that is free for the whole of a chosen
time (no active booking and no blackout), with the same filters as the room list. Each result
links to the booking form with the slot filled in.

Each room page has a **calendar** (day/week/month) of its bookings and blackouts. Drag across
free time to book it, or click a booking to act on it: admins can approve, reject or cancel
from there. **My bookings** has the same calendar for your own bookings. Other people's
bookings show only as "Booked" or "Requested"; admins see who booked and why.

## Known limitations

- Blackouts can be created and lifted but not edited; to change one, lift it and create a
  new one. Lifting doesn't restore the bookings it cancelled.
- A booking already under way when a blackout is confirmed isn't cancelled by it.
- Free-room search checks room availability and the booking rules for the time range, but
  not the searcher's remaining daily hours, so booking a listed room can still be refused
  with `DAILY_LIMIT_EXCEEDED`.
- The blackout form lists at most 100 rooms (one API page). That covers the demo campus;
  a bigger catalogue would need a searchable picker.

## Local development (no Docker for the app)

Requires Node 24 and a MongoDB 7 **replica set** (transactions need one).

1. Start MongoDB. Pick one:
   - `docker compose up -d mongo`, then use
     `MONGODB_URI=mongodb://localhost:27017/campusspace?directConnection=true`
   - a local `mongod --replSet rs0 --dbpath <dir>`, then run once:
     `mongosh --eval "rs.initiate()"`, and use
     `MONGODB_URI=mongodb://localhost:27017/campusspace?replicaSet=rs0`
2. Install and configure:
   ```bash
   npm install
   cp server/.env.example server/.env   # set MONGODB_URI and JWT_SECRET
   ```
3. Run API (:4000) and client (:5173) together: `npm run dev`

## Scripts (repo root)

| Script                               | Does                                                                             |
| ------------------------------------ | -------------------------------------------------------------------------------- |
| `npm run dev`                        | API (tsx watch) + client (Vite) together                                         |
| `npm run build`                      | Server bundle (tsup) + client build (Vite)                                       |
| `npm test`                           | Server (Vitest + Supertest + MongoMemoryReplSet) and client (Vitest + RTL) tests |
| `npm run lint` / `npm run typecheck` | ESLint (type-aware) / `tsc` in every workspace                                   |
| `npm run format`                     | Prettier                                                                         |
| `npm run seed`                       | Reset the configured DB to demo data                                             |

The first server test run downloads a MongoDB 7 binary (~600 MB), once.
