import { Module } from "@nestjs/common";
import { LeaderboardService } from "./leaderboard.service";
import { LeaderboardController } from "./leaderboard.controller";
import { LeaderboardStreamService } from "./leaderboard-stream.service";
import { LeaderboardStreamController } from "./leaderboard-stream.controller";

@Module({
  controllers: [LeaderboardController, LeaderboardStreamController],
  providers: [LeaderboardService, LeaderboardStreamService],
  exports: [LeaderboardService],
})
export class LeaderboardModule {}
