# Real-Time Leaderboard Backend

Backend for a real-time leaderboard service: users compete in games, submit scores, and see rankings. Built with **NestJS**, **Redis sorted sets**, and **PostgreSQL** (Prisma).

## Features

- **User authentication** — Register and login (JWT, Passport)
- **Score submission** — Submit scores per game/activity (rate limited, idempotent)
- **Global & per-game leaderboards** — Top users, pagination, user rank
- **Top players report** — Daily/weekly buckets
- **Real-time updates** — SSE + Redis Pub/Sub
- **Validation** — class-validator, score cap, gameId format
- **Observability** — Pino logger, structured logs
- **Docker Compose** — app + Redis + PostgreSQL

## Tech Stack

- **NestJS** (TypeScript), **Redis** (ioredis, ZSET + Pub/Sub), **PostgreSQL** (Prisma)
- **Auth:** JWT (passport-jwt), bcrypt
- **Validation:** class-validator, class-transformer
- **API docs:** Swagger at `/api/docs`
- **Rate limit:** @nestjs/throttler (score submit)
- **Tests:** Jest, Supertest (unit: policy; e2e: endpoints)

## Documentation

- **[Architecture](docs/ARCHITECTURE.md)** — High-level design, modules, data flow, Redis layout, real-time (Pub/Sub + SSE)
- **[Technology choices & tradeoffs](docs/TECHNOLOGY_CHOICES.md)** — Why NestJS, Redis, PostgreSQL, JWT, SSE, etc., and their tradeoffs
- **[Build prompt](BUILD_PROMPT.md)** — Step-by-step build instructions (phases 0–7)

## Quick Start

### Local (Redis + DB via Docker)

```bash
cp .env.example .env
# Edit .env: REDIS_URL, DATABASE_URL, JWT_SECRET

docker compose -f docker-compose.dev.yml up -d
npm install
npx prisma migrate deploy
npm run start:dev
```

- **API base:** `http://localhost:3000/api`
- **Swagger:** `http://localhost:3000/api/docs`

### Full stack with Docker

```bash
cp .env.example .env
export JWT_SECRET=your-secret
docker compose up -d
```

App and Swagger URLs are the same as above (port 3000).

### Tests

```bash
# Unit (score policies)
npm test

# E2E (requires Redis + PostgreSQL, e.g. docker compose -f docker-compose.dev.yml up -d)
npm run test:e2e
```

## API Overview

| Area        | Endpoints |
|------------|-----------|
| **Health** | `GET /api/health` |
| **Auth**  | `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me` (Bearer) |
| **Scores** | `POST /api/scores` (Bearer; body: `gameId`, `score`, optional `idempotencyKey`) |
| **Leaderboard** | `GET /api/leaderboard/global`, `GET /api/leaderboard/:gameId`, `GET /api/leaderboard/global/rank/:userId`, `GET /api/leaderboard/:gameId/rank/:userId`, `GET /api/leaderboard/global/me`, `GET /api/leaderboard/:gameId/me` |
| **Reports** | `GET /api/reports/top-players` — query: `period` (daily or weekly), `date`, `yearWeek`, `gameId`, `limit` |
| **Real-time** | `GET /api/leaderboard/global/stream` (SSE) |

Details and request/response shapes are in Swagger (`/api/docs`).

## Redis Keys

| Key pattern | Purpose |
|-------------|---------|
| `leaderboard:global` | Global sorted set (all games) |
| `leaderboard:{gameId}` | Per-game sorted set |
| `leaderboard:global:daily:YYYY-MM-DD`, `leaderboard:global:weekly:YYYY-Www` | Period buckets (reports) |
| `leaderboard:updates` | Pub/Sub channel for SSE |
| `idempotency:scores:{key}` | Idempotency cache for score submit (TTL 24h) |

## License

https://roadmap.sh/projects/realtime-leaderboard-system

Private / unlicensed unless otherwise stated.
