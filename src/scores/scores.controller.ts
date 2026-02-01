import { Controller, Post, Body, UseGuards } from "@nestjs/common";
import { ApiTags, ApiOperation, ApiBearerAuth } from "@nestjs/swagger";
import { ThrottlerGuard } from "@nestjs/throttler";
import { ScoresService } from "./scores.service";
import { SubmitScoreDto } from "./dto/submit-score.dto";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import {
  CurrentUser,
  CurrentUserPayload,
} from "../auth/decorators/current-user.decorator";

@ApiTags("scores")
@Controller("scores")
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class ScoresController {
  constructor(private readonly scoresService: ScoresService) {}

  @Post()
  @UseGuards(ThrottlerGuard)
  @ApiOperation({
    summary: "Submit a score (rate limited, idempotent with idempotencyKey)",
  })
  async submit(
    @CurrentUser() user: CurrentUserPayload,
    @Body() dto: SubmitScoreDto,
  ) {
    return this.scoresService.submitScore(
      user,
      dto.gameId,
      dto.score,
      dto.idempotencyKey,
    );
  }
}
