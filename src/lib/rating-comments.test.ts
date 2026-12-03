import { describe, expect, it } from "vitest";
import { commentBucket, ratingCommentFor } from "./rating-comments";

const comments = [
  { score: 7, votingComment: "Seven", scoringComment: "Seven summary" },
  { score: 8, votingComment: "Eight", scoringComment: "Eight summary" },
  { score: 9, votingComment: "Nine", scoringComment: "Nine summary" },
  { score: 10, votingComment: "Ten", scoringComment: "Ten summary" },
];

describe("rating comments", () => {
  it("uses whole-number buckets without changing 8–10 decimal increments", () => {
    expect(commentBucket(8)).toBe(8);
    expect(commentBucket(8.9)).toBe(8);
    expect(commentBucket(9.4)).toBe(9);
    expect(commentBucket(10)).toBe(10);
  });

  it("returns the selected comment type from database-provided content", () => {
    expect(ratingCommentFor(comments, 8.7, "votingComment")).toBe("Eight");
    expect(ratingCommentFor(comments, 9.2, "scoringComment")).toBe("Nine summary");
    expect(ratingCommentFor(comments, 3, "votingComment")).toBeNull();
  });
});
