import { describe, expect, it } from "vitest";
import { Clip, Party } from "./types";
import {
  canModifySubmission,
  isPartyRevealed,
  revealLabel,
  submitterLabel,
} from "./party";

const party: Party = {
  id: "party",
  slug: "trymmens",
  name: "Party",
  votingOpen: true,
  revealAt: "2026-12-24T18:00:00.000Z",
  revealed: false,
};

const clip: Clip = {
  id: "clip",
  title: "Clip",
  youtubeId: "dQw4w9WgXcQ",
  position: 1,
  voteCount: 0,
  score: null,
  myRating: null,
  isPublic: true,
  publishedAt: "2026-12-20T18:00:00.000Z",
  submitterName: null,
  submittedByParticipant: true,
  isMine: true,
};

describe("party reveal helpers", () => {
  it("keeps public clips hidden until the configured reveal time", () => {
    const now = new Date("2026-12-24T17:59:00.000Z");
    expect(isPartyRevealed(party, now)).toBe(false);
    expect(revealLabel(party, now)).toBe("Opening in less than a minute");
  });

  it("treats a party without a reveal time as live", () => {
    expect(isPartyRevealed({ ...party, revealAt: null })).toBe(true);
  });

  it("locks public submissions once reveal has passed but leaves drafts editable", () => {
    const now = new Date("2026-12-24T18:01:00.000Z");
    expect(canModifySubmission(clip, party, now)).toBe(false);
    expect(canModifySubmission({ ...clip, isPublic: false }, party, now)).toBe(true);
  });

  it("uses an anonymous label for a missing nickname", () => {
    expect(submitterLabel("")).toBe("Anonymous guest");
    expect(submitterLabel("Sven")).toBe("Sven");
  });
});
