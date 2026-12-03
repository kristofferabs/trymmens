import { Clip, Party } from "./types";

export function isPartyRevealed(party: Party, now = new Date()): boolean {
  return party.revealAt === null || new Date(party.revealAt).getTime() <= now.getTime();
}

export function canModifySubmission(
  clip: Clip,
  party: Party,
  now = new Date(),
): boolean {
  return !clip.isPublic || !party.revealAt || !isPartyRevealed(party, now);
}

export function canEditSubmission(party: Party): boolean {
  return !party.scoresRevealed;
}

export function canChangePublication(
  clip: Clip,
  party: Party,
  now = new Date(),
): boolean {
  return !party.scoresRevealed && canModifySubmission(clip, party, now);
}

export function canRateClip(party: Party, clipId: string, now = new Date()): boolean {
  if (!party.votingOpen || !isPartyRevealed(party, now)) return false;
  if (party.mode === "async") return true;
  return party.activeClipId === clipId && party.showroomVotingOpen;
}

export function revealLabel(party: Party, now = new Date()): string {
  if (isPartyRevealed(party, now)) return "The clips are live";
  const revealAt = new Date(party.revealAt!);
  const difference = revealAt.getTime() - now.getTime();
  if (difference <= 60_000) return "Opening in less than a minute";

  const minutes = Math.ceil(difference / 60_000);
  if (minutes < 60) return `Opening in ${minutes} minute${minutes === 1 ? "" : "s"}`;

  const hours = Math.ceil(minutes / 60);
  if (hours < 24) return `Opening in ${hours} hour${hours === 1 ? "" : "s"}`;

  return `Opens ${revealAt.toLocaleString([], {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  })}`;
}

export function localDateTimeValue(value: string | null): string {
  if (!value) return "";
  const date = new Date(value);
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

export function submitterLabel(name: string | null): string {
  return name?.trim() || "Anonymous guest";
}
