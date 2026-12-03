import { useEffect, useMemo, useState } from "react";
import {
  formatScore,
  isValidScore,
  precisionToSlider,
  sliderToPrecision,
} from "../lib/scoring";
import { ratingCommentFor } from "../lib/rating-comments";
import { RatingComment } from "../lib/types";

type OverallRatingProps = {
  value: number | null;
  disabled: boolean;
  onSave: (score: number) => Promise<void>;
  previouslySubmitted: boolean;
  comments: RatingComment[];
};

export default function OverallRating({
  value,
  disabled,
  onSave,
  previouslySubmitted,
  comments,
}: OverallRatingProps) {
  const [score, setScore] = useState<number | null>(value);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => setScore(value), [value]);

  const sliderValue = useMemo(
    () => precisionToSlider(score !== null && score >= 8 ? score : 8),
    [score],
  );
  const votingComment =
    score === null ? null : ratingCommentFor(comments, score, "votingComment");

  const save = async () => {
    if (score === null || !isValidScore(score)) return;
    setSaving(true);
    setMessage("");
    setError("");
    try {
      await onSave(score);
      setMessage("Score saved!");
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : typeof cause === "object" && cause !== null && "message" in cause
            ? String(cause.message)
            : "Could not save the score.",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="overall-rating">
      <div className="rating-value">
        <span>Your score</span>
        <strong>{score === null ? "—" : formatScore(score)}<small>/10</small></strong>
      </div>
      {votingComment && (
        <p className="voting-comment" role="status">“{votingComment}”</p>
      )}
      <span className="rating-section-label">Quick score</span>
      <div className="score-grid" role="group" aria-label="Overall score from 0 to 7">
        {[0, 1, 2, 3, 4, 5, 6, 7].map((option) => (
          <button
            aria-pressed={score === option}
            className={score === option ? "score-option active" : "score-option"}
            disabled={disabled || saving}
            key={option}
            onClick={() => setScore(option)}
            type="button"
          >
            {option}
          </button>
        ))}
      </div>
      <div className="precision-score">
        <div className="precision-heading">
          <span className="rating-section-label">The good stuff</span>
          <span>8.0–10.0</span>
        </div>
        <input
          aria-label="Precision score from 8.0 to 10.0"
          aria-valuetext={formatScore(sliderToPrecision(sliderValue))}
          disabled={disabled || saving}
          max={100}
          min={80}
          onChange={(event) => setScore(sliderToPrecision(Number(event.target.value)))}
          step={1}
          type="range"
          value={sliderValue}
        />
        <div className="precision-controls">
          <button
            aria-label="Decrease score by 0.1"
            disabled={disabled || saving || sliderValue <= 80}
            onClick={() => setScore(sliderToPrecision(sliderValue - 1))}
            type="button"
          >−</button>
          <output>{formatScore(sliderToPrecision(sliderValue))}</output>
          <button
            aria-label="Increase score by 0.1"
            disabled={disabled || saving || sliderValue >= 100}
            onClick={() => setScore(sliderToPrecision(sliderValue + 1))}
            type="button"
          >+</button>
        </div>
      </div>
      <button
        className="primary-button"
        disabled={disabled || saving || score === null || !isValidScore(score)}
        onClick={save}
        type="button"
      >
        {saving ? "Saving…" : previouslySubmitted ? "Update my score" : "Submit score"}
      </button>
      {message && <p className="status-note" role="status">{message}</p>}
      {error && <p className="form-error" role="alert">{error}</p>}
    </div>
  );
}
