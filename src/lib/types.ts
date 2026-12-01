export type Rating = {
  funny: number;
  creative: number;
  christmas: number;
};

export type Clip = {
  id: string;
  title: string;
  youtubeId: string;
  position: number;
  voteCount: number;
  score: number | null;
  myRating: Rating | null;
  isPublic: boolean;
  publishedAt: string | null;
  submitterName: string | null;
  submittedByParticipant: boolean;
  isMine: boolean;
};

export type Party = {
  id: string;
  slug: string;
  name: string;
  votingOpen: boolean;
  revealAt: string | null;
  revealed: boolean;
};

export type PartyState = {
  party: Party;
  clips: Clip[];
  mySubmissions: Clip[];
};

export type Tab = "clips" | "leaderboard" | "submissions";
