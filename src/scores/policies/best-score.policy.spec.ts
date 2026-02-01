import { BestScorePolicy } from "./best-score.policy";

describe("BestScorePolicy", () => {
  let policy: BestScorePolicy;

  beforeEach(() => {
    policy = new BestScorePolicy();
  });

  it("should update when no current score", () => {
    expect(policy.shouldUpdate(null, 100)).toBe(true);
  });

  it("should update when new score is higher", () => {
    expect(policy.shouldUpdate(50, 100)).toBe(true);
    expect(policy.shouldUpdate(99, 100)).toBe(true);
  });

  it("should not update when new score is lower", () => {
    expect(policy.shouldUpdate(100, 50)).toBe(false);
    expect(policy.shouldUpdate(100, 99)).toBe(false);
  });

  it("should not update when new score is equal", () => {
    expect(policy.shouldUpdate(100, 100)).toBe(false);
  });
});
