import { LatestScorePolicy } from "./latest-score.policy";

describe("LatestScorePolicy", () => {
  let policy: LatestScorePolicy;

  beforeEach(() => {
    policy = new LatestScorePolicy();
  });

  it("should always update regardless of current score", () => {
    expect(policy.shouldUpdate(null, 100)).toBe(true);
    expect(policy.shouldUpdate(100, 50)).toBe(true);
    expect(policy.shouldUpdate(50, 100)).toBe(true);
    expect(policy.shouldUpdate(100, 100)).toBe(true);
  });
});
