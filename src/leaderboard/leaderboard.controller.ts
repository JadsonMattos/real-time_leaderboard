import { Controller, Get, Param, Query, UseGuards } from "@nestjs/common";
import { ApiTags, ApiOperation, ApiBearerAuth } from "@nestjs/swagger";
import { LeaderboardService } from "./leaderboard.service";
import { LeaderboardQueryDto } from "./dto/leaderboard-query.dto";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import {
  CurrentUser,
  CurrentUserPayload,
} from "../auth/decorators/current-user.decorator";

@ApiTags("leaderboard")
@Controller("leaderboard")
export class LeaderboardController {
  constructor(private readonly leaderboardService: LeaderboardService) {}

  @Get("global")
  @ApiOperation({ summary: "Get global leaderboard (top users)" })
  async getGlobal(@Query() query: LeaderboardQueryDto) {
    return this.leaderboardService.getGlobalLeaderboard(
      query.limit,
      query.offset,
    );
  }

  @Get("global/rank/:userId")
  @ApiOperation({ summary: "Get a user rank on global leaderboard" })
  async getGlobalRank(@Param("userId") userId: string) {
    return this.leaderboardService.getGlobalRank(userId);
  }

  @Get("global/me")
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Get current user rank on global leaderboard" })
  async getGlobalMe(@CurrentUser() user: CurrentUserPayload) {
    return this.leaderboardService.getGlobalRank(user.id);
  }

  @Get(":gameId")
  @ApiOperation({ summary: "Get game leaderboard" })
  async getGame(
    @Param("gameId") gameId: string,
    @Query() query: LeaderboardQueryDto,
  ) {
    return this.leaderboardService.getGameLeaderboard(
      gameId,
      query.limit,
      query.offset,
    );
  }

  @Get(":gameId/rank/:userId")
  @ApiOperation({ summary: "Get a user rank on game leaderboard" })
  async getGameRank(
    @Param("gameId") gameId: string,
    @Param("userId") userId: string,
  ) {
    return this.leaderboardService.getGameRank(gameId, userId);
  }

  @Get(":gameId/me")
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Get current user rank on game leaderboard" })
  async getGameMe(
    @Param("gameId") gameId: string,
    @CurrentUser() user: CurrentUserPayload,
  ) {
    return this.leaderboardService.getGameRank(gameId, user.id);
  }
}
