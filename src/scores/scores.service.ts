import { Injectable, Inject } from "@nestjs/common";
import Redis from "ioredis";
import { RedisService } from "../redis/redis.service";
import { REDIS_KEYS, IDEMPOTENCY_TTL_SEC } from "../config/redis-keys";
import { getTodayDate, getCurrentYearWeek } from "../common/utils/period.utils";
import { ScorePolicy, SCORE_POLICY } from "./policies/score-policy.interface";
import { CurrentUserPayload } from "../auth/decorators/current-user.decorator";

export interface SubmitScoreResult {
  accepted: boolean;
  gameId: string;
  score: number;
  rank?: number;
  previousScore?: number;
}

@Injectable()
export class ScoresService {
  private readonly redis: Redis;

  constructor(
    private readonly redisService: RedisService,
    @Inject(SCORE_POLICY) private readonly policy: ScorePolicy,
  ) {
    this.redis = this.redisService.getClient();
  }

  async submitScore(
    user: CurrentUserPayload,
    gameId: string,
    score: number,
    idempotencyKey?: string,
  ): Promise<SubmitScoreResult> {
    const cacheKey = idempotencyKey
      ? REDIS_KEYS.idempotencyScore(idempotencyKey)
      : null;
    if (cacheKey) {
      const cached = await this.redis.get(cacheKey);
      if (cached) {
        return JSON.parse(cached) as SubmitScoreResult;
      }
    }

    const globalKey = REDIS_KEYS.leaderboardGlobal();
    const gameKey = REDIS_KEYS.leaderboardGame(gameId);
    const [currentGlobalScore, currentGameScore] = await Promise.all([
      this.redis.zscore(globalKey, user.id),
      this.redis.zscore(gameKey, user.id),
    ]);
    const curGlobal =
      currentGlobalScore != null ? Number(currentGlobalScore) : null;
    const curGame = currentGameScore != null ? Number(currentGameScore) : null;

    const updateGlobal = this.policy.shouldUpdate(curGlobal, score);
    const updateGame = this.policy.shouldUpdate(curGame, score);

    if (!updateGlobal && !updateGame) {
      const result: SubmitScoreResult = {
        accepted: false,
        gameId,
        score,
        previousScore: curGlobal ?? curGame ?? undefined,
      };
      if (cacheKey)
        await this.redis.setex(
          cacheKey,
          IDEMPOTENCY_TTL_SEC,
          JSON.stringify(result),
        );
      return result;
    }

    const today = getTodayDate();
    const yearWeek = getCurrentYearWeek();
    const pipeline = this.redis.pipeline();

    if (updateGlobal) {
      pipeline.zadd(globalKey, score, user.id);
      pipeline.zadd(REDIS_KEYS.leaderboardGlobalDaily(today), score, user.id);
      pipeline.zadd(
        REDIS_KEYS.leaderboardGlobalWeekly(yearWeek),
        score,
        user.id,
      );
    }
    if (updateGame) {
      pipeline.zadd(gameKey, score, user.id);
      pipeline.zadd(
        REDIS_KEYS.leaderboardGameDaily(gameId, today),
        score,
        user.id,
      );
      pipeline.zadd(
        REDIS_KEYS.leaderboardGameWeekly(gameId, yearWeek),
        score,
        user.id,
      );
    }
    await pipeline.exec();

    const rank = await this.redis.zrevrank(globalKey, user.id);
    const result: SubmitScoreResult = {
      accepted: true,
      gameId,
      score,
      rank: rank != null ? rank + 1 : undefined,
      previousScore: curGlobal ?? curGame ?? undefined,
    };
    if (cacheKey)
      await this.redis.setex(
        cacheKey,
        IDEMPOTENCY_TTL_SEC,
        JSON.stringify(result),
      );

    await this.publishLeaderboardUpdate({
      gameId,
      userId: user.id,
      username: user.username,
      score,
    });
    return result;
  }

  private async publishLeaderboardUpdate(payload: {
    gameId: string;
    userId: string;
    username: string;
    score: number;
  }) {
    const channel = REDIS_KEYS.channelLeaderboardUpdates();
    await this.redis.publish(channel, JSON.stringify(payload));
  }
}
