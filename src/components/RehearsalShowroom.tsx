import { useMemo, useState } from "react";
import { formatScore } from "../lib/scoring";
import { PartyState } from "../lib/types";
import { submitterLabel } from "../lib/party";
import { ratingCommentFor } from "../lib/rating-comments";
import { RatingComment } from "../lib/types";

type RehearsalShowroomProps = {
  state: PartyState;
  onExit: () => void;
  comments: RatingComment[];
};

const SAMPLE_SCORES = [0, 4, 6, 7, 8, 8.5, 9, 9.5, 10];

export default function RehearsalShowroom({
  state,
  onExit,
  comments,
}: RehearsalShowroomProps) {
  const clips = useMemo(() => state.clips.filter((clip) => clip.isPublic), [state.clips]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [votingOpen, setVotingOpen] = useState(false);
  const [scoresRevealed, setScoresRevealed] = useState(false);
  const [ratings, setRatings] = useState<Record<string, number[]>>({});
  const activeClip = clips[activeIndex];
  const activeScores = activeClip ? ratings[activeClip.id] ?? [] : [];
  const average = (scores: number[]) =>
    scores.length ? scores.reduce((sum, score) => sum + score, 0) / scores.length : null;

  const addScore = (score: number) => {
    if (!activeClip || !votingOpen) return;
    setRatings((current) => ({
      ...current,
      [activeClip.id]: [...(current[activeClip.id] ?? []), score],
    }));
  };

  const restart = () => {
    if (Object.values(ratings).some((scores) => scores.length)
        && !window.confirm("Restart the rehearsal and clear only its demo scores? Real scores will not be changed.")) {
      return;
    }
    setRatings({});
    setActiveIndex(0);
    setVotingOpen(false);
    setScoresRevealed(false);
  };

  const move = (direction: 1 | -1) => {
    setVotingOpen(false);
    setActiveIndex((current) => Math.min(
      Math.max(current + direction, 0),
      Math.max(clips.length - 1, 0),
    ));
  };

  const ranked = clips
    .map((clip) => ({
      clip,
      scores: ratings[clip.id] ?? [],
      score: average(ratings[clip.id] ?? []),
    }))
    .sort((a, b) => (b.score ?? -1) - (a.score ?? -1) || b.scores.length - a.scores.length);

  return (
    <main className="showroom rehearsal">
      <header className="showroom-header">
        <div>
          <span className="eyebrow">Private rehearsal · no data is saved</span>
          <strong>{state.party.name}</strong>
        </div>
        <div className="showroom-header-actions">
          <button className="secondary-button" onClick={restart} type="button">Restart rehearsal</button>
          <button className="secondary-button" onClick={onExit} type="button">Exit rehearsal</button>
        </div>
      </header>

      {scoresRevealed ? (
        <section className="showroom-reveal">
          <div className="showroom-reveal-heading">
            <span className="card-kicker">Demo ranking only</span>
            <h1>Rehearsal reveal</h1>
            <p>This animation and every score below exist only in this browser.</p>
          </div>
          <div className="showroom-leaderboard">
            {ranked.map(({ clip, scores, score }, index) => (
              <article
                className={index < 3 ? `showroom-leader-row place-${index + 1}` : "showroom-leader-row"}
                key={clip.id}
                style={{ animationDelay: `${Math.max(0, ranked.length - index - 1) * 130}ms` }}
              >
                <strong className="showroom-rank">{index === 0 ? "👑" : index + 1}</strong>
                <img src={`https://i.ytimg.com/vi/${clip.youtubeId}/mqdefault.jpg`} alt="" />
                <div>
                  <h2>{clip.title}</h2>
                  <span>{scores.length} demo {scores.length === 1 ? "score" : "scores"}</span>
                  {score !== null && (
                    <p>{ratingCommentFor(comments, score, "scoringComment")}</p>
                  )}
                </div>
                <strong className="showroom-final-score">{formatScore(score)}</strong>
              </article>
            ))}
          </div>
          <button className="secondary-button showroom-return" onClick={() => setScoresRevealed(false)} type="button">
            Return to rehearsal
          </button>
        </section>
      ) : activeClip ? (
        <section className="showroom-stage">
          <div className="showroom-video">
            <iframe
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin"
              src={`https://www.youtube-nocookie.com/embed/${activeClip.youtubeId}?rel=0`}
              title={activeClip.title}
            />
          </div>
          <div className="showroom-sidebar">
            <span className="card-kicker">Rehearsal clip {activeIndex + 1} of {clips.length}</span>
            <h1>{activeClip.title}</h1>
            <p className="showroom-byline">
              {activeClip.submittedByParticipant
                ? `Submitted by ${submitterLabel(activeClip.submitterName)}`
                : "Curated by the organizer"}
            </p>
            <div className={votingOpen ? "rating-status open" : "rating-status"}>
              <span>{votingOpen ? "Demo phones are open" : "Demo rating is closed"}</span>
              <strong>{activeScores.length}</strong>
              <small>practice scores submitted</small>
            </div>
            {!votingOpen && (
              <div className="showroom-score">
                <span>Rehearsal average</span>
                <strong>{formatScore(average(activeScores))}</strong>
                {average(activeScores) !== null && (
                  <small>{ratingCommentFor(comments, average(activeScores)!, "scoringComment")}</small>
                )}
              </div>
            )}
            <button
              className={votingOpen ? "danger-button" : "primary-button"}
              onClick={() => setVotingOpen((current) => !current)}
              type="button"
            >
              {votingOpen ? "Close demo rating" : "Open demo rating"}
            </button>
            <div className="demo-vote-panel">
              <span>Pretend a guest scores this clip</span>
              <div className="demo-score-grid">
                {SAMPLE_SCORES.map((score) => (
                  <button disabled={!votingOpen} key={score} onClick={() => addScore(score)} type="button">
                    {formatScore(score)}
                  </button>
                ))}
              </div>
            </div>
            <div className="showroom-navigation">
              <button className="secondary-button" disabled={activeIndex === 0} onClick={() => move(-1)} type="button">
                ← Previous
              </button>
              <button className="secondary-button" disabled={activeIndex >= clips.length - 1} onClick={() => move(1)} type="button">
                Close & next →
              </button>
            </div>
            <button className="secondary-button" onClick={() => setScoresRevealed(true)} type="button">
              Reveal rehearsal ranking
            </button>
          </div>
        </section>
      ) : (
        <section className="reveal-curtain cabin-card showroom-empty">
          <span className="fireplace">🎬</span>
          <h1>No public clips to rehearse</h1>
          <p>Add and publish a clip, then return to rehearsal mode.</p>
        </section>
      )}
    </main>
  );
}
