/**
 * Strategy for updating a user's score in a sorted set.
 * - Best: only update if new score is higher (default for leaderboards).
 * - Latest: always update to the new score.
 */
export const SCORE_POLICY = Symbol("ScorePolicy");

export interface ScorePolicy {
  shouldUpdate(_currentScore: number | null, _newScore: number): boolean;
}
