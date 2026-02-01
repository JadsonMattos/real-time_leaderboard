# Technology Choices and Tradeoffs

This document explains the main technology decisions for the Real-Time Leaderboard backend and the tradeoffs involved.

## Runtime and Framework

### NestJS (TypeScript)

**Choice:** NestJS with TypeScript as the application framework.

**Rationale:**

- **Structure:** Built-in modular architecture (modules, controllers, services, dependency injection) fits a modular monolith and keeps boundaries clear.
- **Ecosystem:** First-class support for Passport (JWT), validation pipes, Swagger, throttling, and async patterns (observables for SSE).
- **TypeScript:** Static typing improves maintainability and refactoring; aligns with many front-end codebases.
- **Conventions:** Consistent patterns (decorators, guards, filters) reduce boilerplate and make the codebase predictable.

**Tradeoffs:**

| Pros | Cons |
|------|------|
| Clear layering and testability (easy to mock services) | Heavier than minimal Express; more concepts to learn |
| DI makes swapping implementations (e.g. score policy) simple | Opinionated structure may feel unnecessary for very small apps |
| Good fit for real-time (SSE, observables) and API docs (Swagger) | |

**Alternatives considered:** Express/Fastify with manual structure — would require more custom wiring for auth, validation, and modules; NestJS was chosen for faster development and consistency.

---

## Data Stores

### Redis (Leaderboards and Real-Time)

**Choice:** Redis for all leaderboard and score-ranking data, plus Pub/Sub for real-time updates and a key-value cache for idempotency.

**Rationale:**

- **Sorted sets (ZSET):** Native support for “score + member” with O(log N) add/update and range queries. Ideal for rankings: ZADD for submit, ZREVRANGE for top-N, ZREVRANK/ZSCORE for a user’s rank. No need to sort in application code or in a relational DB.
- **Pub/Sub:** Simple broadcast channel for “score submitted” events; one subscriber in the app forwards to SSE clients. No extra message broker for this scale.
- **Idempotency:** SETEX with TTL for score submission results; avoids duplicate processing on client retries.

**Tradeoffs:**

| Pros | Cons |
|------|------|
| Very fast rank updates and top-N reads | Data is volatile unless you add persistence (AOF/RDB); we accept this for leaderboards |
| Single component for rankings and real-time | Redis becomes a critical dependency; downtime affects leaderboards and SSE |
| No schema migrations for leaderboard “tables” | Complex ad-hoc analytics (e.g. arbitrary date ranges) are harder; we use pre-aggregated buckets instead |

**Alternatives considered:** PostgreSQL only — ranking queries and frequent updates would be heavier and harder to scale; Redis ZSET is the right tool for this workload. Dedicated message queue (e.g. RabbitMQ) — overkill for a single consumer (SSE); Redis Pub/Sub is sufficient.

### PostgreSQL + Prisma (Users)

**Choice:** PostgreSQL for user storage, with Prisma as the ORM.

**Rationale:**

- **Durability and consistency:** User accounts need durable storage, unique constraints (email, username), and transactional behavior. A relational DB is a good fit.
- **Prisma:** Type-safe schema, migrations, and client; integrates cleanly with NestJS; good DX for CRUD and small queries.
- **Separation of concerns:** Users are written/read less often than leaderboard entries; keeping them in PostgreSQL avoids overloading Redis and keeps a clear “source of truth” for identity.

**Tradeoffs:**

| Pros | Cons |
|------|------|
| Strong consistency and constraints for users | Extra dependency and operational surface (migrations, backups) |
| Prisma simplifies schema evolution and type safety | Enriching leaderboard responses with usernames requires a DB round-trip (we accept this for simplicity) |
| Familiar model for auth (register, login, profile) | |

**Alternatives considered:** Redis hashes for users — possible but no native uniqueness across keys, weaker querying; PostgreSQL is the standard choice. MongoDB — could work, but we had no need for document flexibility; Prisma + PostgreSQL was enough.

---

## Authentication

### JWT (Passport + passport-jwt)

**Choice:** Stateless JWT in `Authorization: Bearer <token>` for protecting routes (e.g. score submit, `/auth/me`).

**Rationale:**

- **Stateless:** No server-side session store; easy to scale horizontally and to reason about.
- **Passport integration:** NestJS and Passport have first-class JWT support; JwtStrategy validates the token and loads user from DB once per request (we keep a lightweight DB lookup to ensure user still exists).
- **Expiry:** Tokens expire (e.g. 24h); optional refresh flow can be added later if needed.

**Tradeoffs:**

| Pros | Cons |
|------|------|
| Simple for APIs and SSE (send token in header or query if needed) | Revocation before expiry requires a blocklist or short TTL; we rely on TTL for now |
| No session storage to manage | Payload size grows with claims; we keep it minimal (sub, username, email) |

**Alternatives considered:** Session cookies — would require session store (e.g. Redis) and more setup for cross-origin/SSE; JWT was chosen for simplicity. API keys — less suitable for end-user auth; JWT is standard for user identity.

---

## Validation and API Contract

### class-validator + class-transformer

**Choice:** DTOs with class-validator decorators; class-transformer for query/param coercion (e.g. string to number for limit/offset).

**Rationale:**

- **Declarative rules:** Min/max, format (email, regex for gameId), type checks in one place; ValidationPipe runs automatically.
- **Consistency:** Same mechanism for body, query, and params when using DTOs.
- **Swagger:** Decorators can feed OpenAPI schema (e.g. @ApiProperty) for clear docs.

**Tradeoffs:**

| Pros | Cons |
|------|------|
| Less manual validation code; clear error messages | Reflection/decorators add a bit of startup and learning curve |
| Strong validation (score cap, gameId pattern) reduces invalid data in Redis | |

**Alternatives considered:** Zod — could be used in a more functional style; class-validator aligns with Nest’s pipe and Swagger ecosystem. Manual checks — more boilerplate and easier to forget.

---

## API Documentation and Rate Limiting

### Swagger (OpenAPI)

**Choice:** @nestjs/swagger to expose OpenAPI docs at `/api/docs` and Bearer auth in the UI.

**Rationale:** Single source of truth for endpoints, request/response shapes, and auth; helps front-end and integration work. Minimal extra code when DTOs are already decorated.

**Tradeoff:** Docs stay in sync as long as decorators are maintained; little downside for this project size.

### Throttler (Rate Limit)

**Choice:** @nestjs/throttler applied on the score-submission endpoint.

**Rationale:** Prevents a single client from flooding the server with score submissions (anti-spam, simple DoS mitigation). Global limits (e.g. 10/s, 50/10s) are configured; only the score route needs stricter control for this use case.

**Tradeoff:** In-memory throttling is per-instance; for multiple app instances, a Redis-backed store would be needed for a global limit.

---

## Real-Time: SSE vs WebSocket

**Choice:** Server-Sent Events (SSE) for streaming leaderboard updates to clients.

**Rationale:**

- **One-way:** Server pushes updates; client only subscribes. No need for client-to-server messages on the same channel.
- **Simplicity:** Plain HTTP, auto-reconnect in browsers, no extra protocol or socket handling. NestJS supports SSE via observables and @Sse().
- **Compatibility:** Works with standard HTTP infra (proxies, load balancers) and fits the “subscribe to updates” model.

**Tradeoffs:**

| Pros | Cons |
|------|------|
| Simple to implement and operate | Not suitable for high-frequency bidirectional messaging |
| Fits “broadcast leaderboard changes” well | One connection per client; for huge fan-out, consider scaling/connection limits |
| No extra WebSocket server or protocol | |

**Alternatives considered:** WebSockets — better for bidirectional or very high-frequency messaging; for “notify on score submit,” SSE is simpler and robust. Long polling — works but more latency and load; SSE is the preferred HTTP-based push mechanism.

---

## Observability and Operations

### Pino (nestjs-pino)

**Choice:** Pino for structured JSON logging (and pino-pretty in development for readability).

**Rationale:** Fast, low-overhead logger with structured fields; easy to ship logs to aggregators (e.g. ELK, Datadog). nestjs-pino wires request/response into the log context.

**Tradeoff:** In production, logs are JSON; readability depends on tooling. For this project, no custom metrics are implemented yet; logs are the main observability signal.

### Docker Compose

**Choice:** docker-compose.yml for app + Redis + PostgreSQL; docker-compose.dev.yml for Redis + PostgreSQL only (app runs locally).

**Rationale:** Reproducible local and “full stack” runs; single command to bring up dependencies; aligns with common deployment practices.

**Tradeoff:** Compose is for development and simple deployments; production may use Kubernetes or a PaaS with managed Redis and DB.

---

## Testing

### Jest + Supertest

**Choice:** Jest for unit tests (e.g. score policies); Supertest for HTTP-level e2e tests against the real app module.

**Rationale:** Jest is the default in NestJS; Supertest integrates well with INestApplication. Unit tests cover policy logic in isolation; e2e tests cover auth, score submit, leaderboard, and reports with real Redis and DB (services must be running).

**Tradeoffs:**

| Pros | Cons |
|------|------|
| Policy behavior is easy to test without Redis | E2E depends on external services (or Testcontainers if added later) |
| E2E gives confidence in full request/response and status codes | E2E suite is slower and needs a prepared environment |

**Alternatives considered:** Testcontainers for Redis/PostgreSQL in CI — would remove the “start services manually” step; not implemented here but documented as an optional improvement.

---

## Summary Table

| Area           | Choice              | Main rationale                          | Main tradeoff                    |
|----------------|---------------------|-----------------------------------------|----------------------------------|
| Framework      | NestJS (TS)         | Structure, DI, auth, validation, SSE   | Heavier than minimal Express     |
| Leaderboards   | Redis ZSET          | O(log N) ranks, top-N, no app-side sort | Volatile; critical dependency   |
| Users          | PostgreSQL + Prisma | Durable, consistent, type-safe         | Extra dependency; enrichment hop |
| Real-time      | Redis Pub/Sub + SSE | Simple, one-way, HTTP-friendly          | One-way only; connection per client |
| Auth           | JWT (Passport)      | Stateless, standard for APIs            | Revocation before expiry limited |
| Validation     | class-validator    | Declarative, Swagger-friendly           | Decorator/reflection usage      |
| Rate limit     | Throttler           | Built-in, per-route                     | In-memory only (per instance)    |
| Observability  | Pino                | Structured, fast                        | No custom metrics in this repo   |
| Deployment     | Docker Compose      | Reproducible deps                       | Not a full production story      |

For how these pieces fit together in the system, see [ARCHITECTURE.md](./ARCHITECTURE.md).
