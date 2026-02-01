import { Injectable, NotFoundException } from "@nestjs/common";
import { RedisService } from "../redis/redis.service";
import { PrismaService } from "../prisma/prisma.service";
import { REDIS_KEYS } from "../config/redis-keys";

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  username?: string;
  score: number;
}

export interface LeaderboardQuery {
  limit?: number;
  offset?: number;
}

const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 100;

@Injectable()
export class LeaderboardService {
  constructor(
    private readonly redis: RedisService,
    private readonly prisma: PrismaService,
  ) {}

  private getClient() {
    return this.redis.getClient();
  }

  async getGlobalLeaderboard(
    limit = DEFAULT_LIMIT,
    offset = 0,
  ): Promise<LeaderboardEntry[]> {
    const cappedLimit = Math.min(Math.max(1, limit), MAX_LIMIT);
    const start = offset;
    const stop = offset + cappedLimit - 1;
    const key = REDIS_KEYS.leaderboardGlobal();
    const raw = await this.getClient().zrevrange(
      key,
      start,
      stop,
      "WITHSCORES",
    );
    const entries = this.parseRankEntries(raw, offset);
    return this.enrichWithUsernames(entries);
  }

  async getGameLeaderboard(
    gameId: string,
    limit = DEFAULT_LIMIT,
    offset = 0,
  ): Promise<LeaderboardEntry[]> {
    const cappedLimit = Math.min(Math.max(1, limit), MAX_LIMIT);
    const start = offset;
    const stop = offset + cappedLimit - 1;
    const key = REDIS_KEYS.leaderboardGame(gameId);
    const raw = await this.getClient().zrevrange(
      key,
      start,
      stop,
      "WITHSCORES",
    );
    const entries = this.parseRankEntries(raw, offset);
    return this.enrichWithUsernames(entries);
  }

  async getGlobalRank(userId: string): Promise<{
    rank: number;
    userId: string;
    score: number;
    username?: string;
  }> {
    const key = REDIS_KEYS.leaderboardGlobal();
    const [rank, score] = await Promise.all([
      this.getClient().zrevrank(key, userId),
      this.getClient().zscore(key, userId),
    ]);
    if (rank == null || score == null)
      throw new NotFoundException("User not found on global leaderboard");
    const entry = { rank: rank + 1, userId, score: Number(score) };
    const [enriched] = await this.enrichWithUsernames([entry]);
    return enriched as {
      rank: number;
      userId: string;
      score: number;
      username?: string;
    };
  }

  async getGameRank(
    gameId: string,
    userId: string,
  ): Promise<{
    rank: number;
    userId: string;
    score: number;
    username?: string;
  }> {
    const key = REDIS_KEYS.leaderboardGame(gameId);
    const [rank, score] = await Promise.all([
      this.getClient().zrevrank(key, userId),
      this.getClient().zscore(key, userId),
    ]);
    if (rank == null || score == null)
      throw new NotFoundException("User not found on game leaderboard");
    const entry = { rank: rank + 1, userId, score: Number(score) };
    const [enriched] = await this.enrichWithUsernames([entry]);
    return enriched as {
      rank: number;
      userId: string;
      score: number;
      username?: string;
    };
  }

  private parseRankEntries(raw: string[], offset: number): LeaderboardEntry[] {
    const entries: LeaderboardEntry[] = [];
    for (let i = 0; i < raw.length; i += 2) {
      const userId = raw[i];
      const scoreStr = raw[i + 1];
      if (userId == null || scoreStr == null) break;
      const score = Number(scoreStr);
      if (Number.isNaN(score)) break;
      entries.push({ rank: offset + entries.length + 1, userId, score });
    }
    return entries;
  }

  private async enrichWithUsernames(
    entries: LeaderboardEntry[],
  ): Promise<LeaderboardEntry[]> {
    if (entries.length === 0) return entries;
    const ids = [...new Set(entries.map((e) => e.userId))];
    const users = await this.prisma.user.findMany({
      where: { id: { in: ids } },
      select: { id: true, username: true },
    });
    const map = new Map(users.map((u) => [u.id, u.username]));
    return entries.map((e) => ({ ...e, username: map.get(e.userId) }));
  }
}
