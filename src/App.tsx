import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import OverallRating from "./components/OverallRating";
import GuidePage from "./components/GuidePage";
import RehearsalShowroom from "./components/RehearsalShowroom";
import ShowroomPresenter from "./components/ShowroomPresenter";
import SubmissionManager from "./components/SubmissionManager";
import { canRateClip, localDateTimeValue, revealLabel, submitterLabel } from "./lib/party";
import { formatHiddenScore, formatScore } from "./lib/scoring";
import { ratingCommentFor } from "./lib/rating-comments";
import { supabase, supabaseConfigured } from "./lib/supabase";
import { Clip, PartyState, RatingComment, Tab } from "./lib/types";
import { parseYouTubeId } from "./lib/youtube";

const PARTY_SLUG = import.meta.env.VITE_PARTY_SLUG || "trymmens";
const SESSION_KEY = "clip-party-joined";

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === "object" && error !== null && "message" in error) {
    return String(error.message);
  }
  return "Something went wrong. Please try again.";
}

async function getAnonymousSession() {
  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;
  if (data.session) return;
  const signIn = await supabase.auth.signInAnonymously();
  if (signIn.error) throw signIn.error;
}

function ClipCard({
  clip,
  ratingOpen,
  presentationMode,
  onRated,
  comments,
}: {
  clip: Clip;
  ratingOpen: boolean;
  presentationMode: boolean;
  onRated: (id: string, score: number) => Promise<void>;
  comments: RatingComment[];
}) {
  return (
    <article className="clip-card">
      <div className={presentationMode ? "video-wrap big-screen-poster" : "video-wrap"}>
        {presentationMode ? (
          <>
            <img
              alt=""
              src={`https://i.ytimg.com/vi/${clip.youtubeId}/maxresdefault.jpg`}
            />
            <div className="big-screen-message">
              <span aria-hidden="true">📺</span>
              <strong>On the big screen</strong>
            </div>
          </>
        ) : (
          <iframe
            allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowFullScreen
            loading="lazy"
            referrerPolicy="strict-origin-when-cross-origin"
            src={`https://www.youtube-nocookie.com/embed/${clip.youtubeId}`}
            title={clip.title}
          />
        )}
      </div>
      <div className="clip-content" id={presentationMode ? "active-rating" : undefined}>
        <div className="clip-heading">
          <div>
            <span className="eyebrow">Clip {clip.position}</span>
            <h2>{clip.title}</h2>
            {clip.description && <p className="clip-description">{clip.description}</p>}
            <span className="submitter">
              {clip.submittedByParticipant
                ? `Submitted by ${submitterLabel(clip.submitterName)}`
                : "Curated by the organizer"}
            </span>
            {clip.isTopTen && (
              <span className="top-ten-badge">Top 10</span>
            )}
          </div>
          <div className="score-badge" aria-label={clip.score === null ? `${clip.voteCount} scores submitted` : `Score ${formatScore(clip.score)} out of 10`}>
            {clip.score !== null && <strong>{formatScore(clip.score)}</strong>}
            <span>{clip.voteCount} {clip.voteCount === 1 ? "vote" : "votes"}</span>
          </div>
        </div>
        {clip.score !== null && (
          <p className="score-comment">
            {ratingCommentFor(comments, clip.score, "scoringComment")}
          </p>
        )}
        <OverallRating
          disabled={!ratingOpen}
          onSave={(score) => onRated(clip.id, score)}
          previouslySubmitted={clip.myRating !== null}
          rehearsal
          value={clip.myRating}
          comments={comments}
        />
        {!ratingOpen && (
          <p className="status-note">
            {presentationMode ? "The organizer has not opened rating for this clip." : "Voting has closed."}
          </p>
        )}
      </div>
    </article>
  );
}

function Leaderboard({ clips, comments }: { clips: Clip[]; comments: RatingComment[] }) {
  const ranked = useMemo(
    () =>
      [...clips].sort(
        (a, b) => (b.score ?? -1) - (a.score ?? -1) || b.voteCount - a.voteCount,
      ),
    [clips],
  );

  if (!ranked.length) return <p className="empty-state">No clips have been added yet.</p>;

  return (
    <div className="leaderboard-list">
      {ranked.map((clip, index) => (
        <div
          className={index < 3 ? `leader-card place-${index + 1}` : "leader-card"}
          key={clip.id}
          style={{ animationDelay: `${Math.max(0, ranked.length - index - 1) * 90}ms` }}
        >
          <span className="rank">{index === 0 ? "👑" : index + 1}</span>
          <img
            alt=""
            loading="lazy"
            src={`https://i.ytimg.com/vi/${clip.youtubeId}/mqdefault.jpg`}
          />
          <div className="leader-title">
            <h2>{clip.title}</h2>
            <span>{clip.voteCount} {clip.voteCount === 1 ? "vote" : "votes"}</span>
            {clip.score !== null && (
              <p>{ratingCommentFor(comments, clip.score, "scoringComment")}</p>
            )}
          </div>
          <strong className="leader-score">{formatScore(clip.score)}</strong>
        </div>
      ))}
    </div>
  );
}

function PublisherLeaderboard({ state }: { state: PartyState }) {
  const publishers = state.publisherStats ?? [];
  const total = publishers.reduce((sum, publisher) => sum + publisher.clipCount, 0);

  return (
    <section className="publisher-view">
      <div className="cabin-card publisher-hero">
        <span className="card-kicker">Cabin contributors</span>
        <h2>{total} {total === 1 ? "clip" : "clips"} brought to the lodge</h2>
        <p>Public contributions are counted. Drafts stay private and do not appear here.</p>
      </div>
      {publishers.length ? (
        <div className="publisher-list">
          {publishers.map((publisher, index) => (
            <article className={index < 3 ? `publisher-card top-${index + 1}` : "publisher-card"} key={publisher.name}>
              <span className="publisher-rank">{index === 0 ? "🏔️" : index + 1}</span>
              <div>
                <h2>{publisher.name}</h2>
                <span>{publisher.clipCount} {publisher.clipCount === 1 ? "video published" : "videos published"}</span>
              </div>
              <strong>{publisher.clipCount}</strong>
            </article>
          ))}
        </div>
      ) : (
        <p className="empty-state">No public participant clips yet. Be the first to bring one.</p>
      )}
    </section>
  );
}

function Admin({ onBack }: { onBack: () => void }) {
  const [secret, setSecret] = useState("");
  const [state, setState] = useState<PartyState | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [youtubeUrl, setYoutubeUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [revealAt, setRevealAt] = useState("");
  const [showroomOpen, setShowroomOpen] = useState(false);
  const [rehearsalOpen, setRehearsalOpen] = useState(false);
  const [editingClipId, setEditingClipId] = useState<string | null>(null);
  const [contributorName, setContributorName] = useState("");
  const [ratingComments, setRatingComments] = useState<RatingComment[]>([]);

  const loadRatingComments = async () => {
    const { data, error: commentsError } = await supabase.rpc("admin_get_rating_comments", {
      p_slug: PARTY_SLUG,
      p_secret: secret,
    });
    if (commentsError) throw commentsError;
    setRatingComments(data as RatingComment[]);
  };

  const manage = async (
    action: string,
    payload: Record<string, unknown> = {},
    silent = false,
  ): Promise<boolean> => {
    if (!secret) {
      setError("Enter the organizer password.");
      return false;
    }
    if (!silent) setBusy(true);
    setError("");
    try {
      await getAnonymousSession();
      const { data, error: rpcError } = await supabase.rpc("admin_manage_party", {
        p_slug: PARTY_SLUG,
        p_secret: secret,
        p_action: action,
        p_payload: payload,
      });
      if (rpcError) throw rpcError;
      const nextState = data as PartyState;
      setState(nextState);
      if (action === "get_state") {
        setRevealAt(localDateTimeValue(nextState.party.revealAt));
        await loadRatingComments();
      }
      return true;
    } catch (cause) {
      setError(errorMessage(cause));
      return false;
    } finally {
      if (!silent) setBusy(false);
    }
  };

  const addClip = async (event: FormEvent) => {
    event.preventDefault();
    const youtubeId = parseYouTubeId(youtubeUrl);
    if (!youtubeId) {
      setError("Enter a valid YouTube URL or 11-character video ID.");
      return;
    }
    const original = state?.clips.find((clip) => clip.id === editingClipId);
    const videoChanged = Boolean(original && original.youtubeId !== youtubeId);
    if (videoChanged
        && original!.voteCount > 0
        && !window.confirm("Changing this YouTube video will reset every score on the clip. Continue?")) {
      return;
    }
    setBusy(true);
    setError("");
    try {
      await getAnonymousSession();
      const { data, error: rpcError } = await supabase.rpc("admin_save_contribution", {
        p_slug: PARTY_SLUG,
        p_secret: secret,
        p_clip_id: editingClipId,
        p_title: title.trim(),
        p_youtube_id: youtubeId,
        p_submitter_name: contributorName,
        p_description: description,
        p_reset_ratings: videoChanged && original!.voteCount > 0,
      });
      if (rpcError) throw rpcError;
      setState(data as PartyState);
      setEditingClipId(null);
      setTitle("");
      setDescription("");
      setYoutubeUrl("");
      setContributorName("");
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  };

  const editClip = (clip: Clip) => {
    setEditingClipId(clip.id);
    setTitle(clip.title);
    setDescription(clip.description ?? "");
    setYoutubeUrl(`https://youtu.be/${clip.youtubeId}`);
    setContributorName(clip.submitterName ?? "");
    setError("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const saveRevealTime = async (event: FormEvent) => {
    event.preventDefault();
    await manage("set_reveal_at", {
      revealAt: revealAt ? new Date(revealAt).toISOString() : null,
    });
  };

  if (!state) {
    return (
      <main className="join-screen">
        <button className="text-button" onClick={onBack} type="button">← Back to party</button>
        <section className="join-card">
          <span className="hero-icon">🛠️</span>
          <span className="eyebrow">Organizer room</span>
          <h1>Manage the party</h1>
          <form onSubmit={(event) => { event.preventDefault(); void manage("get_state"); }}>
            <label htmlFor="admin-secret">Organizer password</label>
            <input
              autoComplete="current-password"
              id="admin-secret"
              onChange={(event) => setSecret(event.target.value)}
              required
              type="password"
              value={secret}
            />
            <button className="primary-button" disabled={busy} type="submit">
              {busy ? "Opening…" : "Open organizer room"}
            </button>
          </form>
          {error && <p className="form-error" role="alert">{error}</p>}
        </section>
      </main>
    );
  }

  const publicCount = state.clips.filter((clip) => clip.isPublic).length;
  const draftCount = state.clips.length - publicCount;
  const activeClip = state.clips.find((clip) => clip.id === state.party.activeClipId);
  const removeClip = async (clip: Clip) => {
    if (!window.confirm(`Delete “${clip.title}”? Its ratings will also be removed.`)) return;
    await manage("delete_clip", { id: clip.id });
  };
  const resetClipRatings = async (clip: Clip) => {
    if (clip.voteCount === 0) return;
    if (!window.confirm(`Reset all ${clip.voteCount} score${clip.voteCount === 1 ? "" : "s"} for “${clip.title}”? This cannot be undone.`)) return;
    await manage("reset_clip_ratings", { clipId: clip.id });
  };
  const resetAllRatings = async () => {
    const totalVotes = state.clips.reduce((sum, clip) => sum + clip.voteCount, 0);
    if (!window.confirm(`Reset all ${totalVotes} scores in this party? This cannot be undone.`)) return;
    if (!window.confirm("This is the final confirmation. Delete every party score?")) return;
    await manage("reset_all_ratings");
  };
  const saveRatingComment = async (comment: RatingComment) => {
    setBusy(true);
    setError("");
    try {
      const { data, error: rpcError } = await supabase.rpc("admin_save_rating_comment", {
        p_slug: PARTY_SLUG,
        p_secret: secret,
        p_score: comment.score,
        p_voting_comment: comment.votingComment,
        p_scoring_comment: comment.scoringComment,
      });
      if (rpcError) throw rpcError;
      setRatingComments(data as RatingComment[]);
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  };

  if (showroomOpen) {
    return (
      <ShowroomPresenter
        busy={busy}
        comments={ratingComments}
        onAction={(action, payload) => manage(action, payload)}
        onExit={() => setShowroomOpen(false)}
        onRefresh={() => void manage("get_state", {}, true)}
        state={state}
      />
    );
  }
  if (rehearsalOpen) {
    return (
      <RehearsalShowroom
        comments={ratingComments}
        onExit={() => setRehearsalOpen(false)}
        state={state}
      />
    );
  }

  return (
    <div className="app-shell admin-shell">
      <header className="topbar">
        <div><span className="eyebrow">Cabin control room</span><h1>{state.party.name}</h1></div>
        <button className="text-button" onClick={onBack} type="button">Exit</button>
      </header>
      <main>
        <section className="admin-panel party-mode-panel">
          <div>
            <span className="card-kicker">Party mode</span>
            <h2>{state.party.mode === "showroom" ? "Organizer-led showroom" : "Async party browsing"}</h2>
            <p>
              {state.party.mode === "showroom"
                ? `One active clip at a time. ${activeClip ? `Now showing: ${activeClip.title}` : "No public clip is active."}`
                : "Guests can watch and score all revealed public clips independently."}
            </p>
          </div>
          <div className="mode-switch" role="group" aria-label="Party mode">
            <button
              className={state.party.mode === "async" ? "active" : ""}
              disabled={busy}
              onClick={() => void manage("set_mode", { mode: "async" })}
              type="button"
            >Async</button>
            <button
              className={state.party.mode === "showroom" ? "active" : ""}
              disabled={busy}
              onClick={() => void manage("set_mode", { mode: "showroom" })}
              type="button"
            >Showroom</button>
          </div>
          {state.party.mode === "showroom" && (
            <button
              className="primary-button"
              disabled={busy || !activeClip}
              onClick={() => setShowroomOpen(true)}
              type="button"
            >Open big-screen showroom</button>
          )}
          <button
            className="secondary-button"
            disabled={busy || publicCount === 0}
            onClick={() => setRehearsalOpen(true)}
            type="button"
          >Run private rehearsal</button>
          <p className="rehearsal-note">
            Rehearsal uses this video lineup locally. Demo votes and restarts never touch real scores.
          </p>
        </section>
        <section className="admin-panel reveal-control">
          <div>
            <span className="card-kicker">The party curtain</span>
            <h2>{state.party.revealed ? "All public clips are live" : revealLabel(state.party)}</h2>
            <p>
              {state.party.revealAt
                ? "Participants can submit now, but videos stay hidden until this time."
                : "No reveal time is set, so published clips are immediately available."}
            </p>
          </div>
          <form className="stacked-form" onSubmit={saveRevealTime}>
            <label htmlFor="reveal-at">Reveal public clips at</label>
            <input
              id="reveal-at"
              onChange={(event) => setRevealAt(event.target.value)}
              type="datetime-local"
              value={revealAt}
            />
            <div className="admin-form-actions">
              <button className="primary-button" disabled={busy} type="submit">
                {busy ? "Saving…" : "Save reveal time"}
              </button>
              <button
                className="secondary-button"
                disabled={busy || !state.party.revealAt}
                onClick={() => {
                  setRevealAt("");
                  void manage("set_reveal_at", { revealAt: null });
                }}
                type="button"
              >
                Open now
              </button>
            </div>
          </form>
          <div className="reveal-stats">
            <span><strong>{publicCount}</strong> public</span>
            <span><strong>{draftCount}</strong> private drafts</span>
            <span><strong>{state.party.revealed ? publicCount : 0}</strong> visible now</span>
          </div>
        </section>
        <section className="admin-panel score-reveal-panel">
          <div>
            <span className="card-kicker">Score curtain</span>
            <h2>{state.party.scoresRevealed ? "Scores and rankings are public" : "Scores are hidden from everyone"}</h2>
            <p>
              Organizer and guest screens see vote counts and a Top 10 badge, but no averages or
              placing. Reveal scores and rankings together when the party is ready.
            </p>
          </div>
          <button
            className={state.party.scoresRevealed ? "secondary-button" : "primary-button"}
            disabled={busy}
            onClick={() => {
              if (!state.party.scoresRevealed
                  && !window.confirm("Reveal the ranking and close voting for everyone?")) return;
              void manage("set_scores_revealed", { revealed: !state.party.scoresRevealed });
            }}
            type="button"
          >
            {state.party.scoresRevealed ? "Hide scores again" : "Reveal leaderboard"}
          </button>
        </section>
        <section className="admin-panel voting-panel">
          <div>
            <h2>Voting is {state.party.votingOpen ? "open" : "closed"}</h2>
            <p>Participants can update ratings while voting is open.</p>
          </div>
          <button
            className={state.party.votingOpen ? "danger-button" : "primary-button"}
            disabled={busy}
            onClick={() => void manage("toggle_voting")}
            type="button"
          >
            {state.party.votingOpen ? "Close voting" : "Reopen voting"}
          </button>
        </section>
        <section className="admin-panel">
          <div className="form-heading">
            <div>
              <span className="card-kicker">{editingClipId ? "Editing contribution" : "Organizer pick"}</span>
              <h2>{editingClipId ? "Update clip" : "Add a clip"}</h2>
            </div>
            {editingClipId && (
              <button
                className="text-button"
                onClick={() => {
                  setEditingClipId(null);
                  setTitle("");
                  setDescription("");
                  setYoutubeUrl("");
                  setContributorName("");
                }}
                type="button"
              >Cancel</button>
            )}
          </div>
          <form className="stacked-form" onSubmit={addClip}>
            <label htmlFor="clip-title">Clip title</label>
            <input id="clip-title" maxLength={100} onChange={(event) => setTitle(event.target.value)} required value={title} />
            <label htmlFor="clip-description">Intro text <span className="optional">(optional)</span></label>
            <textarea
              id="clip-description"
              maxLength={500}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="Introduce the clip before the big-screen playback…"
              rows={3}
              value={description}
            />
            {editingClipId && (
              <>
                <label htmlFor="clip-contributor">Contributor name <span className="optional">(optional)</span></label>
                <input
                  id="clip-contributor"
                  maxLength={40}
                  onChange={(event) => setContributorName(event.target.value)}
                  placeholder="Anonymous guest"
                  value={contributorName}
                />
              </>
            )}
            <label htmlFor="clip-url">YouTube URL or video ID</label>
            <input id="clip-url" onChange={(event) => setYoutubeUrl(event.target.value)} placeholder="https://youtu.be/…" required value={youtubeUrl} />
            <button className="primary-button" disabled={busy} type="submit">
              {editingClipId ? "Save contribution" : "Add clip"}
            </button>
          </form>
        </section>
        <section className="admin-panel">
          <div className="list-heading admin-list-heading">
            <div>
              <span className="card-kicker">Run of show</span>
              <h2>{state.clips.length} clips</h2>
            </div>
            <span>{publicCount} can enter showroom</span>
          </div>
          <div className="admin-clips">
            {state.clips.map((clip, index) => (
              <div className={clip.id === state.party.activeClipId ? "admin-clip active-clip" : "admin-clip"} key={clip.id}>
                <div className="admin-clip-copy">
                  <span>{clip.position}. {clip.title}</span>
                  {clip.description && <small className="admin-description">{clip.description}</small>}
                  <small>
                    {clip.isPublic ? "Public" : "Private draft"}
                    {" · "}
                    {clip.submittedByParticipant
                      ? `Submitted by ${submitterLabel(clip.submitterName)}`
                      : "Organizer clip"}
                  </small>
                  <small>
                    {clip.voteCount} {clip.voteCount === 1 ? "score" : "scores"}
                    {" · "}
                    Average {formatHiddenScore(clip.score, state.party.scoresRevealed)}
                  </small>
                </div>
                <div className="admin-clip-actions">
                  <button
                    disabled={busy}
                    onClick={() => editClip(clip)}
                    type="button"
                  >Edit</button>
                  {clip.isPublic && state.party.mode === "showroom" && (
                    <button
                      className={clip.id === state.party.activeClipId ? "present-button active" : "present-button"}
                      disabled={busy}
                      onClick={() => void manage("activate_clip", { clipId: clip.id })}
                      type="button"
                    >
                      {clip.id === state.party.activeClipId ? "Active" : "Present"}
                    </button>
                  )}
                  <button
                    aria-label={`Move ${clip.title} up`}
                    disabled={busy || !clip.isPublic || !state.clips.some((other) => other.isPublic && other.position < clip.position)}
                    onClick={() => void manage("reorder_clip", { clipId: clip.id, direction: "up" })}
                    type="button"
                  >↑</button>
                  <button
                    aria-label={`Move ${clip.title} down`}
                    disabled={busy || !clip.isPublic || !state.clips.some((other) => other.isPublic && other.position > clip.position)}
                    onClick={() => void manage("reorder_clip", { clipId: clip.id, direction: "down" })}
                    type="button"
                  >↓</button>
                  <button
                    disabled={busy || clip.voteCount === 0}
                    onClick={() => void resetClipRatings(clip)}
                    type="button"
                  >Reset scores</button>
                  <button
                    aria-label={`Delete ${clip.title}`}
                    className="icon-button"
                    disabled={busy}
                    onClick={() => void removeClip(clip)}
                    type="button"
                  >×</button>
                </div>
              </div>
            ))}
          </div>
        </section>
        <section className="admin-panel rating-comments-panel">
          <span className="card-kicker">Words for every score</span>
          <h2>Voting shouts & score summaries</h2>
          <p>
            Decimal scores use their whole-number comment: 8.1–8.9 use 8,
            and 9.1–9.9 use 9.
          </p>
          <div className="rating-comment-list">
            {ratingComments.map((comment) => (
              <article className="rating-comment-row" key={comment.score}>
                <strong>{comment.score}</strong>
                <label>
                  <span>When voting</span>
                  <input
                    maxLength={160}
                    onChange={(event) => setRatingComments((current) =>
                      current.map((item) => item.score === comment.score
                        ? { ...item, votingComment: event.target.value }
                        : item)
                    )}
                    value={comment.votingComment}
                  />
                </label>
                <label>
                  <span>For the average</span>
                  <input
                    maxLength={160}
                    onChange={(event) => setRatingComments((current) =>
                      current.map((item) => item.score === comment.score
                        ? { ...item, scoringComment: event.target.value }
                        : item)
                    )}
                    value={comment.scoringComment}
                  />
                </label>
                <button
                  className="secondary-button"
                  disabled={busy}
                  onClick={() => void saveRatingComment(comment)}
                  type="button"
                >Save {comment.score}</button>
              </article>
            ))}
          </div>
        </section>
        <section className="admin-panel danger-zone">
          <div>
            <span className="card-kicker">Danger zone</span>
            <h2>Clear the whole score table</h2>
            <p>Removes every participant score from every clip. Clips and submissions stay in place.</p>
          </div>
          <button className="danger-button" disabled={busy} onClick={() => void resetAllRatings()} type="button">
            Reset all scores
          </button>
        </section>
        {error && <p className="form-error" role="alert">{error}</p>}
      </main>
    </div>
  );
}

export default function App() {
  const [state, setState] = useState<PartyState | null>(null);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<Tab>("clips");
  const [admin, setAdmin] = useState(false);
  const [guideBeforeJoin, setGuideBeforeJoin] = useState(false);
  const [ratingComments, setRatingComments] = useState<RatingComment[]>([]);

  const loadState = useCallback(async (silent = false) => {
    if (!silent) setRefreshing(true);
    try {
      const { data, error: rpcError } = await supabase.rpc("get_party_state", {
        p_slug: PARTY_SLUG,
      });
      if (rpcError) throw rpcError;
      setState(data as PartyState);
      setError("");
    } catch (cause) {
      if (!silent) setError(errorMessage(cause));
      localStorage.removeItem(SESSION_KEY);
    } finally {
      setRefreshing(false);
    }
  }, []);

  const loadRatingComments = useCallback(async () => {
    const { data, error: commentsError } = await supabase.rpc("get_rating_comments", {
      p_slug: PARTY_SLUG,
    });
    if (commentsError) throw commentsError;
    setRatingComments(data as RatingComment[]);
  }, []);

  useEffect(() => {
    if (!supabaseConfigured || !localStorage.getItem(SESSION_KEY)) return;
    void loadState(true);
  }, [loadState]);

  useEffect(() => {
    if (!state) return;
    void loadRatingComments().catch((cause) => setError(errorMessage(cause)));
    const interval = state.party.mode === "showroom" ? 3000 : 10000;
    const timer = window.setInterval(() => void loadState(true), interval);
    return () => window.clearInterval(timer);
  }, [loadRatingComments, loadState, state]);

  const join = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await getAnonymousSession();
      const { data, error: rpcError } = await supabase.rpc("join_party", {
        p_slug: PARTY_SLUG,
        p_password: password,
      });
      if (rpcError) throw rpcError;
      localStorage.setItem(SESSION_KEY, "joined");
      setState(data as PartyState);
      setPassword("");
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  };

  const submitRating = async (clipId: string, score: number) => {
    const { error: rpcError } = await supabase.rpc("rate_clip", {
      p_clip_id: clipId,
      p_score: score,
    });
    if (rpcError) throw rpcError;
    await loadState(true);
  };

  if (!supabaseConfigured) {
    return (
      <main className="join-screen">
        <section className="join-card">
          <span className="hero-icon">🎄</span>
          <h1>One setup step left</h1>
          <p>The Supabase public key is missing. Add <code>VITE_SUPABASE_ANON_KEY</code> to the environment, then reload.</p>
        </section>
      </main>
    );
  }

  if (admin) return <Admin onBack={() => setAdmin(false)} />;

  if (guideBeforeJoin) {
    const backToJoin = () => setGuideBeforeJoin(false);
    return <GuidePage backLabel="Back to join" onBack={backToJoin} />;
  }

  if (!state) {
    return (
      <main className="join-screen">
        <div className="snow snow-one" /><div className="snow snow-two" />
        <section className="join-card">
          <span className="hero-icon">🔥</span>
          <span className="eyebrow">Après-ski clip lodge</span>
          <h1>Ready to warm up the holiday hits?</h1>
          <p className="intro">Bring a clip, settle by the fire, and help crown tonight’s cabin favorite.</p>
          <form onSubmit={join}>
            <label htmlFor="party-password">Party password</label>
            <input
              autoCapitalize="none"
              autoComplete="current-password"
              id="party-password"
              minLength={4}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Enter the secret word"
              required
              type="password"
              value={password}
            />
            <button className="primary-button" disabled={busy || !password} type="submit">
              {busy ? "Joining…" : "Join the party 🎉"}
            </button>
          </form>
          {error && <p className="form-error" role="alert">{error}</p>}
        </section>
        <button className="text-button admin-link" onClick={() => setAdmin(true)} type="button">
          Organizer? Open controls
        </button>
        <button className="text-button guide-link" onClick={() => setGuideBeforeJoin(true)} type="button">
          How the party works →
        </button>
      </main>
    );
  }

  const ratedCount = state.clips.filter((clip) => clip.myRating !== null).length;
  const activeClip = state.clips.find((clip) => clip.id === state.party.activeClipId);
  const canRateAsync = canRateClip(state.party, state.party.activeClipId ?? "async");
  const canRateShowroom = activeClip ? canRateClip(state.party, activeClip.id) : false;

  return (
    <div className="app-shell">
      <header className="topbar">
        <div><span className="eyebrow">🌲 Après-ski clip lodge</span><h1>{state.party.name}</h1></div>
        <div className="header-actions">
          <button
            aria-label="How it works"
            className="text-button help-button"
            onClick={() => setTab("guide")}
            type="button"
          >?</button>
          <button
            aria-label="Organizer controls"
            className="text-button"
            onClick={() => setAdmin(true)}
            type="button"
          >⚙</button>
        </div>
      </header>
      <main>
        <section className="party-progress">
          <div className="progress-copy">
            <div>
              <strong>{state.party.revealed ? `${ratedCount} of ${state.clips.length} rated` : revealLabel(state.party)}</strong>
              <span>
                {state.party.revealed
                  ? state.party.votingOpen ? "Voting is open" : "Final results"
                  : "The lodge opens soon"}
              </span>
            </div>
            <button aria-label="Refresh scores" className="refresh-button" disabled={refreshing} onClick={() => void loadState()} type="button">↻</button>
          </div>
          <div className="progress-track">
            <span style={{ width: `${state.clips.length ? (ratedCount / state.clips.length) * 100 : 0}%` }} />
          </div>
        </section>
        <nav className="tabs" aria-label="Party views">
          <button className={tab === "clips" ? "active" : ""} onClick={() => setTab("clips")} type="button">🎬 Watch & rate</button>
          <button className={tab === "leaderboard" ? "active" : ""} onClick={() => setTab("leaderboard")} type="button">🏆 Leaderboard</button>
          <button className={tab === "submissions" ? "active" : ""} onClick={() => setTab("submissions")} type="button">➕ My clips</button>
          <button className={tab === "publishers" ? "active" : ""} onClick={() => setTab("publishers")} type="button">🛷 Contributors</button>
          <button className={tab === "guide" ? "active" : ""} onClick={() => setTab("guide")} type="button">❔ How it works</button>
        </nav>
        {tab === "clips" ? (
          <section className="clip-list">
            {!state.party.revealed ? (
              <div className="reveal-curtain cabin-card">
                <span className="fireplace" aria-hidden="true">🔥</span>
                <span className="card-kicker">The cabin door is still closed</span>
                <h2>{revealLabel(state.party)}</h2>
                <p>
                  Add your clip from <strong>My clips</strong> while you wait.
                  All public videos appear here together at reveal.
                </p>
                <div className="countdown-trees" aria-hidden="true">🌲 🌲 🌲</div>
              </div>
            ) : state.party.mode === "showroom" ? (
              activeClip ? (
                <div className="showroom-active-mobile">
                  <div className={state.party.showroomVotingOpen ? "now-showing-label rating-open" : "now-showing-label"}>
                    <span>🔴 Now showing on the big screen</span>
                    <strong>{state.party.showroomVotingOpen ? "Tap below to vote now" : "Watch first · voting opens shortly"}</strong>
                  </div>
                  <ClipCard
                    clip={activeClip}
                    onRated={submitRating}
                    presentationMode
                    ratingOpen={canRateShowroom}
                    comments={ratingComments}
                  />
                  <a className="jump-to-vote" href="#active-rating">
                    {state.party.showroomVotingOpen ? "↓ Go to your score" : "↓ Your score control"}
                  </a>
                  <p className="showroom-lineup-hint">
                    This is the only clip accepting votes right now.
                  </p>
                </div>
              ) : <p className="empty-state">The organizer is choosing the next clip.</p>
            ) : state.clips.length ? state.clips.map((clip) => (
              <ClipCard
                clip={clip}
                key={clip.id}
                onRated={submitRating}
                presentationMode={false}
                ratingOpen={canRateClip(state.party, clip.id)}
                comments={ratingComments}
              />
            )) : <p className="empty-state">The organizer hasn’t added any clips yet.</p>}
          </section>
        ) : tab === "leaderboard" ? (
          !state.party.revealed
            ? (
              <div className="reveal-curtain cabin-card">
                <span className="fireplace" aria-hidden="true">🏆</span>
                <span className="card-kicker">Scores stay by the fire</span>
                <h2>{revealLabel(state.party)}</h2>
                <p>The leaderboard appears after the video reveal.</p>
              </div>
            )
            : state.party.scoresRevealed
            ? <Leaderboard clips={state.clips} comments={ratingComments} />
            : (
              <div className="reveal-curtain cabin-card">
                <span className="fireplace" aria-hidden="true">🏆</span>
                <span className="card-kicker">The final envelope is sealed</span>
                <h2>The scores are still secret</h2>
                <p>Vote counts are visible, and Top 10 clips are marked. The organizer will reveal the full ranking together.</p>
              </div>
            )
        ) : tab === "submissions" ? (
          <SubmissionManager
            onState={setState}
            partySlug={PARTY_SLUG}
            state={state}
          />
        ) : tab === "publishers" ? (
          <PublisherLeaderboard state={state} />
        ) : (
          <GuidePage />
        )}
        {error && <p className="form-error" role="alert">{error}</p>}
      </main>
      <footer>Pour a cocoa, pick your winner, stay cozy ✦</footer>
    </div>
  );
}
