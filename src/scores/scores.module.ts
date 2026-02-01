import { Module } from "@nestjs/common";
import { ScoresService } from "./scores.service";
import { ScoresController } from "./scores.controller";
import { SCORE_POLICY } from "./policies/score-policy.interface";
import { BestScorePolicy } from "./policies/best-score.policy";

@Module({
  controllers: [ScoresController],
  providers: [
    ScoresService,
    { provide: SCORE_POLICY, useClass: BestScorePolicy },
  ],
  exports: [ScoresService],
})
export class ScoresModule {}
