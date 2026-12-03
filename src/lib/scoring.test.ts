import { describe, expect, it } from "vitest";
import { isValidScore, SCORE_STEP_VALUES, formatHiddenScore, formatScore } from "./scoring";

describe("score scale", () => {
  it.each([0, 1, 7, 8, 8.1, 9.9, 10])("accepts %s", (score) => {
    expect(isValidScore(score)).toBe(true);
  });

  it.each([-1, 7.5, 8.15, 10.1, Number.NaN])("rejects %s", (score) => {
    expect(isValidScore(score)).toBe(false);
  });

  it("exposes all and only supported score steps", () => {
    expect(SCORE_STEP_VALUES).toHaveLength(29);
    expect(SCORE_STEP_VALUES.every(isValidScore)).toBe(true);
  });

  it("formats scores consistently", () => {
    expect(formatScore(8)).toBe("8.0");
    expect(formatScore(null)).toBe("—");
  });

  it("keeps organizer-visible aggregates hidden until reveal", () => {
    expect(formatHiddenScore(8.7, false)).toBe("—");
    expect(formatHiddenScore(8.7, true)).toBe("8.7");
  });
});
