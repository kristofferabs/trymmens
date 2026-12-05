import { useEffect, useState } from "react";
import { formatHiddenScore, formatScore } from "../lib/scoring";
import { PartyState } from "../lib/types";
import { submitterLabel } from "../lib/party";
import { ratingCommentFor } from "../lib/rating-comments";
import { RatingComment } from "../lib/types";

type ShowroomPresenterProps = {
  state: PartyState;
  busy: boolean;
  onAction: (action: string, payload?: Record<string, unknown>) => Promise<boolean>;
  onRefresh: () => void;
  onExit: () => void;
  comments: RatingComment[];
};

export default function ShowroomPresenter({
  state,
  busy,
  onAction,
  onRefresh,
  onExit,
  comments,
}: ShowroomPresenterProps) {
  const activeClip = state.clips.find((clip) => clip.id === state.party.activeClipId);
  const [videoStarted, setVideoStarted] = useState(false);
  const publicClips = state.clips.filter((clip) => clip.isPublic);
  const activeIndex = activeClip ? publicClips.findIndex((clip) => clip.id === activeClip.id) : -1;
  const rankedClips = [...publicClips].sort(
    (a, b) => (b.score ?? -1) - (a.score ?? -1) || b.voteCount - a.voteCount,
  );

  useEffect(() => {
    setVideoStarted(false);
  }, [activeClip?.id]);

  useEffect(() => {
    const timer = window.setInterval(onRefresh, 3000);
    return () => window.clearInterval(timer);
  }, [onRefresh]);

  const openFullscreen = async () => {
    try {
      if (!document.fullscreenElement) await document.documentElement.requestFullscreen();
    } catch {
      // Fullscreen can be denied by browser policy; the showroom still works inline.
    }
  };

  const move = (direction: "next" | "previous") => {
    void onAction("advance_showroom", { direction });
  };

  return (
    <main className="showroom">
      <header className="showroom-header">
        <div>
          <span className="eyebrow">Après-ski showroom</span>
          <strong>{state.party.name}</strong>
        </div>
        <div className="showroom-header-actions">
          <button className="secondary-button" onClick={openFullscreen} type="button">Full screen</button>
          <button className="secondary-button" onClick={onExit} type="button">Exit showroom</button>
        </div>
      </header>

      {state.party.scoresRevealed ? (
        <section className="showroom-reveal">
          <div className="showroom-reveal-heading">
            <span className="card-kicker">The official cabin ranking</span>
            <h1>From the slopes… to the stars</h1>
            <p>The leaderboard is sliding in from last to first.</p>
          </div>
          <div className="showroom-leaderboard">
            {rankedClips.map((clip, index) => (
              <article
                className={index < 3 ? `showroom-leader-row place-${index + 1}` : "showroom-leader-row"}
                key={clip.id}
                style={{ animationDelay: `${Math.max(0, rankedClips.length - index - 1) * 130}ms` }}
              >
                <strong className="showroom-rank">{index === 0 ? "👑" : index + 1}</strong>
                <img src={`https://i.ytimg.com/vi/${clip.youtubeId}/mqdefault.jpg`} alt="" />
                <div>
                  <h2>{clip.title}</h2>
                  <span>{clip.voteCount} {clip.voteCount === 1 ? "score" : "scores"}</span>
                  {clip.score !== null && (
                    <p>{ratingCommentFor(comments, clip.score, "scoringComment")}</p>
                  )}
                </div>
                <strong className="showroom-final-score">{formatScore(clip.score)}</strong>
              </article>
            ))}
          </div>
          <button
            className="secondary-button showroom-return"
            disabled={busy}
            onClick={() => void onAction("set_scores_revealed", { revealed: false })}
            type="button"
          >Hide ranking and return to video</button>
        </section>
      ) : activeClip ? (
        <section className="showroom-stage">
          <div className="showroom-video">
            {videoStarted ? (
              <iframe
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                allowFullScreen
                referrerPolicy="strict-origin-when-cross-origin"
                src={`https://www.youtube-nocookie.com/embed/${activeClip.youtubeId}?autoplay=1&rel=0`}
                title={activeClip.title}
              />
            ) : (
              <div className="showroom-clip-intro">
                <span className="card-kicker">Up next in the lodge</span>
                <h1>{activeClip.title}</h1>
                {activeClip.description && <p>{activeClip.description}</p>}
                <div className="intro-pines" aria-hidden="true">🌲 🔥 🌲</div>
                <button className="primary-button" onClick={() => setVideoStarted(true)} type="button">
                  ▶ Start the clip
                </button>
              </div>
            )}
          </div>
          <div className="showroom-sidebar">
            <span className="card-kicker">
              Clip {activeIndex + 1} of {publicClips.length}
            </span>
            <h1>{activeClip.title}</h1>
            <p className="showroom-byline">
              {activeClip.submittedByParticipant
                ? `Submitted by ${submitterLabel(activeClip.submitterName)}`
                : "Curated by the organizer"}
            </p>
            <div className={state.party.showroomVotingOpen ? "rating-status open" : "rating-status"}>
              <span>{state.party.showroomVotingOpen ? "Phones are open" : "Rating is closed"}</span>
              <strong>{activeClip.voteCount}</strong>
              <small>{activeClip.voteCount === 1 ? "score submitted" : "scores submitted"}</small>
            </div>
            <button
              className={videoStarted ? "secondary-button" : "primary-button"}
              disabled={busy}
              onClick={() => setVideoStarted((current) => !current)}
              type="button"
            >
              {videoStarted ? "↩ Show title intro again" : "▶ Start clip on big screen"}
            </button>
            {!state.party.showroomVotingOpen && (
              <div className="showroom-score">
                <span>Current average</span>
                <strong>{formatHiddenScore(activeClip.score, state.party.scoresRevealed)}</strong>
                {activeClip.score !== null && (
                  <small>{ratingCommentFor(comments, activeClip.score, "scoringComment")}</small>
                )}
              </div>
            )}
            <button
              className={state.party.showroomVotingOpen ? "danger-button" : "primary-button"}
              disabled={busy || !state.party.votingOpen || !videoStarted}
              onClick={() => void onAction(
                state.party.showroomVotingOpen
                  ? "close_showroom_rating"
                  : "open_showroom_rating",
              )}
              type="button"
            >
              {state.party.showroomVotingOpen ? "Close rating" : "Open rating"}
            </button>
            <button
              className="secondary-button"
              disabled={busy}
              onClick={() => {
                if (!window.confirm("Reveal the final ranking and close voting for everyone?")) return;
                void onAction("set_scores_revealed", { revealed: true });
              }}
              type="button"
            >
              Reveal full ranking
            </button>
            {!state.party.votingOpen && (
              <p className="locked-note">Party voting is currently closed.</p>
            )}
            <div className="showroom-navigation">
              <button
                className="secondary-button"
                disabled={busy || activeIndex <= 0}
                onClick={() => move("previous")}
                type="button"
              >← Previous</button>
              <button
                className="secondary-button"
                disabled={busy || activeIndex < 0 || activeIndex >= publicClips.length - 1}
                onClick={() => move("next")}
                type="button"
              >Close & next →</button>
            </div>
          </div>
        </section>
      ) : (
        <section className="reveal-curtain cabin-card showroom-empty">
          <span className="fireplace">🎬</span>
          <h1>No public clip is active</h1>
          <p>Exit the showroom and add or publish a clip first.</p>
        </section>
      )}
    </main>
  );
}
