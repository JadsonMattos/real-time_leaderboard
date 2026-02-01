import { Injectable } from "@nestjs/common";
import { RedisService } from "../redis/redis.service";
import { PrismaService } from "../prisma/prisma.service";
import { REDIS_KEYS } from "../config/redis-keys";
import { getTodayDate, getCurrentYearWeek } from "../common/utils/period.utils";

export type PeriodBucket = "daily" | "weekly";

export interface TopPlayerEntry {
  rank: number;
  userId: string;
  username?: string;
  score: number;
}

export interface TopPlayersQuery {
  gameId?: string;
  period?: PeriodBucket;
  date?: string; // YYYY-MM-DD for daily
  yearWeek?: string; // YYYY-Www for weekly
  limit?: number;
}

const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 100;

@Injectable()
export class ReportsService {
  constructor(
    private readonly redis: RedisService,
    private readonly prisma: PrismaService,
  ) {}

  private getClient() {
    return this.redis.getClient();
  }

  /**
   * Top players for a period using pre-aggregated buckets (daily or weekly).
   * - period=daily: use date (default today) -> leaderboard:global:daily:YYYY-MM-DD or leaderboard:{gameId}:daily:...
   * - period=weekly: use yearWeek (default current week) -> leaderboard:global:weekly:YYYY-Www or leaderboard:{gameId}:weekly:...
   */
  async getTopPlayers(query: TopPlayersQuery): Promise<TopPlayerEntry[]> {
    const limit = Math.min(
      Math.max(1, query.limit ?? DEFAULT_LIMIT),
      MAX_LIMIT,
    );
    const period = query.period ?? "daily";
    const gameId = query.gameId;

    let key: string;
    if (period === "daily") {
      const date = query.date ?? getTodayDate();
      key = gameId
        ? REDIS_KEYS.leaderboardGameDaily(gameId, date)
        : REDIS_KEYS.leaderboardGlobalDaily(date);
    } else {
      const yearWeek = query.yearWeek ?? getCurrentYearWeek();
      key = gameId
        ? REDIS_KEYS.leaderboardGameWeekly(gameId, yearWeek)
        : REDIS_KEYS.leaderboardGlobalWeekly(yearWeek);
    }

    const raw = await this.getClient().zrevrange(
      key,
      0,
      limit - 1,
      "WITHSCORES",
    );
    const entries: TopPlayerEntry[] = [];
    for (let i = 0; i < raw.length; i += 2) {
      const userId = raw[i];
      const scoreStr = raw[i + 1];
      if (userId == null || scoreStr == null) break;
      const score = Number(scoreStr);
      if (Number.isNaN(score)) break;
      entries.push({ rank: entries.length + 1, userId, score });
    }
    return this.enrichWithUsernames(entries);
  }

  private async enrichWithUsernames(
    entries: TopPlayerEntry[],
  ): Promise<TopPlayerEntry[]> {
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
