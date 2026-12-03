import { FormEvent, useMemo, useState } from "react";
import { canChangePublication, canEditSubmission, revealLabel } from "../lib/party";
import { supabase } from "../lib/supabase";
import { Clip, PartyState } from "../lib/types";
import { parseYouTubeId } from "../lib/youtube";

type SubmissionManagerProps = {
  partySlug: string;
  state: PartyState;
  onState: (state: PartyState) => void;
};

function asError(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === "object" && error !== null && "message" in error) {
    return String(error.message);
  }
  return "Something went wrong. Please try again.";
}

export default function SubmissionManager({
  partySlug,
  state,
  onState,
}: SubmissionManagerProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [youtubeUrl, setYoutubeUrl] = useState("");
  const [nickname, setNickname] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const youtubeId = useMemo(() => parseYouTubeId(youtubeUrl), [youtubeUrl]);

  const resetForm = () => {
    setEditingId(null);
    setTitle("");
    setDescription("");
    setYoutubeUrl("");
    setNickname("");
  };

  const edit = (clip: Clip) => {
    setEditingId(clip.id);
    setTitle(clip.title);
    setDescription(clip.description ?? "");
    setYoutubeUrl(`https://youtu.be/${clip.youtubeId}`);
    setNickname(clip.submitterName ?? "");
    setError("");
    setMessage("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const updateState = async (
    functionName: string,
    args: Record<string, unknown>,
  ) => {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const { data, error: rpcError } = await supabase.rpc(functionName, args);
      if (rpcError) throw rpcError;
      onState(data as PartyState);
      return true;
    } catch (cause) {
      setError(asError(cause));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!youtubeId) {
      setError("Enter a valid YouTube URL or 11-character video ID.");
      return;
    }

    const original = state.mySubmissions.find((clip) => clip.id === editingId);
    const videoChanged = Boolean(original && original.youtubeId !== youtubeId);
    if (videoChanged
        && original!.voteCount > 0
        && !window.confirm("Changing this YouTube video will reset every score currently on the clip. Continue?")) {
      return;
    }

    const saved = await updateState("save_my_clip", {
      p_slug: partySlug,
      p_clip_id: editingId,
      p_title: title,
      p_youtube_id: youtubeId,
      p_submitter_name: nickname,
      p_reset_ratings: videoChanged && original!.voteCount > 0,
      p_description: description,
    });
    if (saved) {
      resetForm();
      setMessage(editingId ? "Draft updated." : "Saved privately. Make it public when it is ready.");
    }
  };

  const setPublic = async (clip: Clip, isPublic: boolean) => {
    const changed = await updateState("set_my_clip_public", {
      p_slug: partySlug,
      p_clip_id: clip.id,
      p_is_public: isPublic,
      p_submitter_name: clip.submitterName || "",
    });
    if (changed) {
      setMessage(isPublic ? "Your clip is public and waiting for the reveal." : "Your clip is private again.");
    }
  };

  const remove = async (clip: Clip) => {
    if (!window.confirm(`Delete “${clip.title}”? This cannot be undone.`)) return;
    const changed = await updateState("delete_my_clip", {
      p_slug: partySlug,
      p_clip_id: clip.id,
    });
    if (changed) setMessage("Clip deleted.");
  };

  return (
    <section className="submissions-view">
      <div className="cabin-card submission-intro">
        <span className="card-kicker">Bring a clip to the lodge</span>
        <h2>My clips</h2>
        <p>
          Save privately, check the preview, then make it public. Everyone sees it
          when the organizer opens the party curtain.
        </p>
        {!state.party.revealed && (
          <span className="reveal-pill">{revealLabel(state.party)}</span>
        )}
      </div>

      <form className="cabin-card submission-form" onSubmit={save}>
        <div className="form-heading">
          <div>
            <span className="card-kicker">{editingId ? "Editing your clip" : "New submission"}</span>
            <h2>{editingId ? "Tune up your clip" : "Add something festive"}</h2>
          </div>
          {editingId && (
            <button className="text-button" onClick={resetForm} type="button">Cancel</button>
          )}
        </div>
        <label htmlFor="submission-title">Clip title</label>
        <input
          id="submission-title"
          maxLength={100}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="The office après-ski anthem"
          required
          value={title}
        />
        <label htmlFor="submission-nickname">Your nickname <span className="optional">(optional)</span></label>
        <input
          id="submission-nickname"
          maxLength={40}
          onChange={(event) => setNickname(event.target.value)}
          placeholder="Sven from accounting"
          value={nickname}
        />
        <label htmlFor="submission-description">Intro text <span className="optional">(optional)</span></label>
        <textarea
          id="submission-description"
          maxLength={500}
          onChange={(event) => setDescription(event.target.value)}
          placeholder="Set the scene before the clip starts…"
          rows={3}
          value={description}
        />
        <label htmlFor="submission-url">YouTube URL or video ID</label>
        <input
          id="submission-url"
          onChange={(event) => setYoutubeUrl(event.target.value)}
          placeholder="https://youtu.be/…"
          required
          value={youtubeUrl}
        />
        {youtubeId ? (
          <div className="submission-preview">
            <span className="preview-label">Preview · private to you</span>
            <div className="video-wrap">
              <iframe
                allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                loading="lazy"
                referrerPolicy="strict-origin-when-cross-origin"
                src={`https://www.youtube-nocookie.com/embed/${youtubeId}`}
                title={`Preview of ${title || "your clip"}`}
              />
            </div>
          </div>
        ) : youtubeUrl ? (
          <p className="form-hint">That does not look like a YouTube video yet.</p>
        ) : null}
        <button className="primary-button" disabled={busy || !youtubeId} type="submit">
          {busy ? "Saving…" : editingId ? "Save changes" : "Save private draft"}
        </button>
      </form>

      <div className="submission-list">
        <div className="list-heading">
          <h2>Your lineup</h2>
          <span>{state.mySubmissions.length} submitted</span>
        </div>
        {state.mySubmissions.length === 0 ? (
          <div className="cabin-card empty-state">
            <span aria-hidden="true">🪵</span>
            <p>No clips warming by the fire yet.</p>
          </div>
        ) : state.mySubmissions.map((clip) => {
          const canEdit = canEditSubmission(state.party);
          const canChange = canChangePublication(clip, state.party);
          const status = !clip.isPublic
            ? "Private draft"
            : state.party.revealed
              ? "Live at the party"
              : "Public · waiting for reveal";

          return (
            <article className="cabin-card submission-card" key={clip.id}>
              <img
                alt=""
                loading="lazy"
                src={`https://i.ytimg.com/vi/${clip.youtubeId}/mqdefault.jpg`}
              />
              <div className="submission-card-copy">
                <span className={clip.isPublic ? "submission-status public" : "submission-status"}>
                  {status}
                </span>
                <h3>{clip.title}</h3>
                {clip.description && <p className="submission-description">{clip.description}</p>}
                <span className="submission-meta">
                  {clip.submitterName ? `By ${clip.submitterName}` : "Anonymous guest"}
                  {clip.isPublic && state.party.revealed ? ` · ${clip.voteCount} votes` : ""}
                </span>
                <div className="submission-actions">
                  {canEdit && (
                    <button disabled={busy} onClick={() => edit(clip)} type="button">Edit</button>
                  )}
                  {canChange && (
                    <button
                      className={clip.isPublic ? "" : "publish-action"}
                      disabled={busy}
                      onClick={() => void setPublic(clip, !clip.isPublic)}
                      type="button"
                    >
                      {clip.isPublic ? "Make private" : "Make public"}
                    </button>
                  )}
                  {canChange && (
                    <button className="delete-action" disabled={busy} onClick={() => void remove(clip)} type="button">
                      Delete
                    </button>
                  )}
                </div>
                {!canEdit && <p className="locked-note">Editing is locked after the final score reveal.</p>}
              </div>
            </article>
          );
        })}
      </div>
      {error && <p className="form-error" role="alert">{error}</p>}
      {message && <p className="success-note" role="status">{message}</p>}
    </section>
  );
}
