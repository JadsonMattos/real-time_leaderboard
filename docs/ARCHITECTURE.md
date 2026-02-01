# Architecture

This document describes the architecture of the Real-Time Leaderboard backend: how it is structured, how data flows, and how components interact.

## High-Level Overview

The system is a **modular monolith**: a single deployable application where functionality is split into **modules** (Auth, Scores, Leaderboard, Reports, Health). Each module owns its controllers, services, and DTOs. Shared infrastructure (Redis, PostgreSQL, config) is provided by global modules.

```
┌─────────────────────────────────────────────────────────────────────────┐
│                           NestJS Application                             │
│  ┌──────────┐ ┌──────────┐ ┌──────────────┐ ┌─────────┐ ┌──────────┐  │
│  │   Auth   │ │  Scores  │ │  Leaderboard │ │ Reports │ │  Health  │  │
│  │ Module   │ │  Module  │ │    Module    │ │ Module  │ │  Module  │  │
│  └────┬─────┘ └────┬─────┘ └──────┬───────┘ └────┬────┘ └────┬─────┘  │
│       │            │              │              │           │        │
│       └────────────┴──────────────┴──────────────┴───────────┘        │
│                                    │                                    │
│  ┌─────────────────────────────────┼─────────────────────────────────┐  │
│  │         Shared / Global        │  Redis · Prisma · Config ·       │  │
│  │         Throttler · Pino       │  AllExceptionsFilter · Validation│  │
│  └────────────────────────────────┴─────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────────────────┘
                                    │
              ┌─────────────────────┼─────────────────────┐
              ▼                     ▼                     ▼
        ┌──────────┐         ┌──────────┐         ┌──────────┐
        │  Redis   │         │PostgreSQL│         │  Clients │
        │ ZSET +   │         │  (Users) │         │ HTTP/SSE │
        │ Pub/Sub  │         │  Prisma  │         │          │
        └──────────┘         └──────────┘         └──────────┘
```

## Layering (Clean-ish)

Within each module we follow a simple layered style:

- **Controller** — HTTP: parse request, validate (DTOs), call service, return response. No business logic.
- **Service** — Business logic: orchestrate Redis and Prisma, apply policies (e.g. best score), publish events.
- **Infrastructure** — Redis (leaderboards, Pub/Sub, idempotency) and Prisma (users). Accessed only via services or dedicated modules (RedisService, PrismaService).

DTOs and guards (e.g. JWT) live at the edge; strategy/policy objects (e.g. score policy) are injectable to keep behavior swappable.

## Data Strategy: Redis-First for Leaderboards

- **Leaderboard and score data** — Stored and queried from **Redis sorted sets (ZSET)**. Writes and reads for rankings go to Redis only. This gives O(log N) rank updates and top-N queries, and keeps the leaderboard path fast and predictable.
- **User data** — Stored in **PostgreSQL** via Prisma (id, username, email, password hash). Used for authentication and for enriching leaderboard entries with usernames when returning top-N or rank responses.
- **Idempotency** — Score submission results are cached in Redis by `idempotencyKey` with a TTL (e.g. 24h) to avoid duplicate processing on retries.

So: **cache-first / Redis-first for leaderboards**; **PostgreSQL as source of truth for users**.

## Module Responsibilities

| Module      | Responsibility |
|------------|----------------|
| **Auth**   | Register, login (JWT), `GET /auth/me`. Uses Prisma for users, bcrypt for passwords, JwtStrategy for protected routes. |
| **Scores** | Submit score (protected). Validates `gameId` and `score`, applies score policy (e.g. best-only), updates Redis ZSETs (global, per-game, daily/weekly buckets), publishes to Pub/Sub, handles idempotency. |
| **Leaderboard** | Read: global/game top-N, user rank (by userId or current user `/me`). Uses ZREVRANGE/ZREVRANK/ZSCORE; enriches with usernames from Prisma. |
| **Leaderboard (stream)** | SSE endpoint: subscribes to Redis Pub/Sub channel, forwards leaderboard-update events to clients. |
| **Reports** | Top players for a period: queries pre-aggregated Redis keys (daily/weekly buckets). No ad-hoc aggregation over raw history. |
| **Health**  | Liveness/readiness: ping Redis and PostgreSQL, return status. |
| **Redis**   | Single Redis client for commands; separate subscriber client for Pub/Sub (subscriber connection is not used for ZADD/ZREVRANGE etc.). |
| **Prisma**  | PostgreSQL connection and User model. |

## Real-Time: Event-Driven (Pub/Sub + SSE)

- **On score submit** — After updating ZSETs, the Scores service **publishes** a message to the Redis channel `leaderboard:updates` (e.g. `gameId`, `userId`, `username`, `score`).
- **SSE endpoint** — A dedicated service subscribes to `leaderboard:updates` with the Redis **subscriber** connection and pushes each message to an internal observable/subject. The controller exposes this as **Server-Sent Events** at `GET /api/leaderboard/global/stream`. Clients receive real-time updates without polling.

So real-time is **event-driven**: one publisher (scores), one channel, N SSE subscribers.

## Redis Key Layout

- **Rankings:** `leaderboard:global`, `leaderboard:{gameId}` (sorted sets; score = user’s score, member = userId).
- **Period buckets:** `leaderboard:global:daily:YYYY-MM-DD`, `leaderboard:global:weekly:YYYY-Www`, and per-game variants. Filled on score submit; read by Reports.
- **Pub/Sub:** Channel `leaderboard:updates`.
- **Idempotency:** `idempotency:scores:{idempotencyKey}` (string value, TTL 24h).

All key builders and TTLs are centralized in `src/config/redis-keys.ts`.

## Request Flows (Summary)

1. **Register / Login** — Controller → AuthService → Prisma (read/write User), JWT issued; no Redis.
2. **Submit score** — Controller (JWT guard, throttler) → ScoresService → Redis (ZSCORE for policy, then ZADD for global, game, buckets; SETEX for idempotency), then PUBLISH to `leaderboard:updates`. Optional: enrich rank with ZREVRANK.
3. **Get leaderboard / rank** — Controller → LeaderboardService → Redis (ZREVRANGE or ZREVRANK/ZSCORE), then Prisma to resolve usernames by userId.
4. **Top players report** — Controller → ReportsService → Redis (ZREVRANGE on the chosen bucket key), then Prisma for usernames.
5. **SSE stream** — Client connects to `/api/leaderboard/global/stream`; server subscribes to Redis channel and streams each message as an SSE event.

## Cross-Cutting Concerns

- **Validation** — Global ValidationPipe (class-validator) on body/query/params; DTOs define rules (e.g. score cap, gameId format).
- **Errors** — AllExceptionsFilter: maps exceptions to HTTP status (401, 404, 409, 500); in production, 500 responses do not expose stack traces.
- **Auth** — JwtAuthGuard and JwtStrategy; protected routes require `Authorization: Bearer <token>`.
- **Rate limiting** — Throttler applied on score submission to reduce abuse.
- **Logging** — Pino (nestjs-pino) with structured request/response serializers; configurable per environment.

## Deployment View

- **Single process** — One Node process serves HTTP (REST + SSE) and runs the Redis subscriber in-process.
- **Dependencies** — Redis (required for leaderboards, Pub/Sub, idempotency); PostgreSQL (required for users). Both can be run via Docker Compose (see README).

For more on **why** we chose these technologies and the tradeoffs, see [TECHNOLOGY_CHOICES.md](./TECHNOLOGY_CHOICES.md).
