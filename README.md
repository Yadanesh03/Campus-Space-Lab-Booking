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
