import { Injectable } from "@nestjs/common";
import { ScorePolicy } from "./score-policy.interface";

@Injectable()
export class LatestScorePolicy implements ScorePolicy {
  shouldUpdate(_currentScore: number | null, _newScore: number): boolean {
    return true;
  }
}
