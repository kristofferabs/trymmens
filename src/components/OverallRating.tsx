import { useEffect, useMemo, useState } from "react";
import {
  formatScore,
  isValidScore,
  precisionToSlider,
  SCORE_STEP_VALUES,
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
  rehearsal?: boolean;
};

const QUICK_SCORE_VIBES = [
  { score: 0, icon: "💀", label: "Cabin disaster" },
  { score: 1, icon: "🧊", label: "Cold" },
  { score: 2, icon: "😬", label: "Awkward" },
  { score: 3, icon: "🤨", label: "Questionable" },
  { score: 4, icon: "🙂", label: "Okay" },
  { score: 5, icon: "🎄", label: "Cozy" },
  { score: 6, icon: "🔥", label: "Heating up" },
  { score: 7, icon: "🎉", label: "Party" },
];

export default function OverallRating({
  value,
  disabled,
  onSave,
  previouslySubmitted,
  comments,
  rehearsal = false,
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
  const scoreIndex = score === null
    ? 0
    : SCORE_STEP_VALUES.findIndex((value) => value === score);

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

  if (rehearsal) {
    return (
      <div className="overall-rating rehearsal-rating">
        <div className="rehearsal-stars" aria-live="polite">
          <strong>{score === null ? "0.0" : formatScore(score)}</strong>
          <span>/ 10</span>
          <div aria-hidden="true">
            {Array.from({ length: 10 }, (_, index) => (
              <span className={index < Math.round(score ?? 0) ? "filled" : ""} key={index}>★</span>
            ))}
          </div>
        </div>
        <input
          aria-label="Demo score from 0 to 10"
          aria-valuetext={score === null ? "No score selected" : formatScore(score)}
          disabled={disabled || saving}
          max={SCORE_STEP_VALUES.length - 1}
          min={0}
          onChange={(event) => setScore(SCORE_STEP_VALUES[Number(event.target.value)])}
          step={1}
          type="range"
          value={Math.max(0, scoreIndex)}
        />
        {votingComment ? (
          <p className="voting-comment" role="status">“{votingComment}”</p>
        ) : (
          <p className="rehearsal-comment-placeholder">Move the slider to reveal the shout-out.</p>
        )}
        <button
          className="primary-button"
          disabled={disabled || saving || score === null || !isValidScore(score)}
          onClick={save}
          type="button"
        >
          {saving ? "Saving demo score…" : "Submit demo score"}
        </button>
        {message && <p className="status-note" role="status">{message}</p>}
        {error && <p className="form-error" role="alert">{error}</p>}
      </div>
    );
  }

  return (
    <div className="overall-rating">
      <div className="rating-value">
        <span>Your score</span>
        <strong>{score === null ? "—" : formatScore(score)}<small>/10</small></strong>
      </div>
      {votingComment && (
        <p className="voting-comment" role="status">“{votingComment}”</p>
      )}
      <span className="rating-section-label">Pick your vibe</span>
      <div className="score-grid" role="group" aria-label="Overall score from 0 to 7">
        {QUICK_SCORE_VIBES.map(({ score: option, icon, label }) => (
          <button
            aria-label={`${option} out of 10 — ${label}`}
            aria-pressed={score === option}
            className={score === option ? "score-option active" : "score-option"}
            disabled={disabled || saving}
            key={option}
            onClick={() => setScore(option)}
            type="button"
          >
            <span aria-hidden="true">{icon}</span>
            <strong>{option}</strong>
            <small>{label}</small>
          </button>
        ))}
      </div>
      <div className="precision-score">
        <div className="precision-heading">
          <span className="rating-section-label">🔥 Après-ski finale</span>
          <span>8.0–10.0 · 0.1 steps</span>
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
