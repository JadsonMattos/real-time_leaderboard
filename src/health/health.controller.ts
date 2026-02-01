import { Controller, Get } from "@nestjs/common";
import { ApiTags, ApiOperation } from "@nestjs/swagger";
import { RedisService } from "../redis/redis.service";
import { PrismaService } from "../prisma/prisma.service";

@ApiTags("health")
@Controller("health")
export class HealthController {
  constructor(
    private readonly redis: RedisService,
    private readonly prisma: PrismaService,
  ) {}

  @Get()
  @ApiOperation({ summary: "Health check (app + Redis + DB)" })
  async check() {
    const redisOk = await this.redis
      .ping()
      .then(() => true)
      .catch(() => false);
    const dbOk = await this.prisma.$queryRaw`SELECT 1`
      .then(() => true)
      .catch(() => false);
    const status = redisOk && dbOk ? "ok" : "degraded";
    return {
      status,
      redis: redisOk ? "up" : "down",
      database: dbOk ? "up" : "down",
    };
  }
}
