import { Injectable, OnModuleInit } from "@nestjs/common";
import { Observable, Subject } from "rxjs";
import { RedisService } from "../redis/redis.service";
import { REDIS_KEYS } from "../config/redis-keys";

export interface LeaderboardUpdateEvent {
  gameId: string;
  userId: string;
  username: string;
  score: number;
}

@Injectable()
export class LeaderboardStreamService implements OnModuleInit {
  private readonly subject = new Subject<LeaderboardUpdateEvent>();

  constructor(private readonly redis: RedisService) {}

  onModuleInit() {
    const channel = REDIS_KEYS.channelLeaderboardUpdates();
    this.redis.onMessage(channel, (message: string) => {
      try {
        const payload = JSON.parse(message) as LeaderboardUpdateEvent;
        this.subject.next(payload);
      } catch {
        // ignore malformed
      }
    });
  }

  getUpdates(): Observable<LeaderboardUpdateEvent> {
    return this.subject.asObservable();
  }
}
