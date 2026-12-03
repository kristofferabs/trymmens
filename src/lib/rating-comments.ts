import { RatingComment } from "./types";

export function commentBucket(score: number): number {
  return Math.min(10, Math.max(0, Math.floor(score)));
}

export function ratingCommentFor(
  comments: RatingComment[],
  score: number,
  kind: "votingComment" | "scoringComment",
): string | null {
  return comments.find((comment) => comment.score === commentBucket(score))?.[kind] ?? null;
}
