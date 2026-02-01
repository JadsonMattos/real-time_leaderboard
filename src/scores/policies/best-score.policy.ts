import { Injectable } from "@nestjs/common";
import { ScorePolicy } from "./score-policy.interface";

@Injectable()
export class BestScorePolicy implements ScorePolicy {
  shouldUpdate(currentScore: number | null, newScore: number): boolean {
    return currentScore === null || newScore > currentScore;
  }
}
