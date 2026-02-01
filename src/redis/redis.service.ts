import { Injectable, OnModuleDestroy } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import Redis from "ioredis";

@Injectable()
export class RedisService implements OnModuleDestroy {
  private readonly client: Redis;
  /** Separate connection for Pub/Sub (subscriber mode); do not use for commands. */
  private readonly subscriber: Redis;

  constructor(private config: ConfigService) {
    const url = this.config.getOrThrow<string>("REDIS_URL");
    const opts = {
      maxRetriesPerRequest: 3,
      retryStrategy: (times: number) => Math.min(times * 100, 3000),
      lazyConnect: true,
    };
    this.client = new Redis(url, opts);
    this.subscriber = new Redis(url, opts);
    [this.client, this.subscriber].forEach((c) => {
      c.on("error", (err) => console.error("Redis error:", err));
    });
  }

  async onModuleDestroy() {
    await Promise.all([this.client.quit(), this.subscriber.quit()]);
  }

  getClient(): Redis {
    return this.client;
  }

  getSubscriber(): Redis {
    return this.subscriber;
  }

  /** Subscribe to a channel; callback(message). Use subscriber connection. */
  onMessage(channel: string, callback: (message: string) => void): void {
    this.subscriber.subscribe(channel);
    this.subscriber.on("message", (ch, msg) => {
      if (ch === channel) callback(msg);
    });
  }

  async ping(): Promise<string> {
    return this.client.ping();
  }
}
