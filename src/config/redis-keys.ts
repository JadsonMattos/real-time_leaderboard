/**
 * Redis key naming conventions for leaderboards (sorted sets).
 * - Global: one sorted set, score = best/latest per user.
 * - Per-game: one sorted set per gameId.
 * - Period buckets: daily/weekly for reports (more efficient).
 */

export const REDIS_KEYS = {
  /** Global leaderboard (all games). */
  leaderboardGlobal: () => "leaderboard:global",

  /** Per-game leaderboard. */
  leaderboardGame: (gameId: string) => `leaderboard:${gameId}`,

  /** Daily bucket: leaderboard:global:daily:YYYY-MM-DD */
  leaderboardGlobalDaily: (date: string) => `leaderboard:global:daily:${date}`,

  /** Weekly bucket: leaderboard:global:weekly:YYYY-Www (ISO week). */
  leaderboardGlobalWeekly: (yearWeek: string) =>
    `leaderboard:global:weekly:${yearWeek}`,

  /** Per-game daily bucket. */
  leaderboardGameDaily: (gameId: string, date: string) =>
    `leaderboard:${gameId}:daily:${date}`,

  /** Per-game weekly bucket. */
  leaderboardGameWeekly: (gameId: string, yearWeek: string) =>
    `leaderboard:${gameId}:weekly:${yearWeek}`,

  /** Pub/Sub channel for leaderboard updates (SSE). */
  channelLeaderboardUpdates: () => "leaderboard:updates",

  /** Idempotency: store result for score submit (TTL 24h). */
  idempotencyScore: (key: string) => `idempotency:scores:${key}`,
} as const;

/** TTL in seconds for idempotency keys. */
export const IDEMPOTENCY_TTL_SEC = 24 * 60 * 60;
