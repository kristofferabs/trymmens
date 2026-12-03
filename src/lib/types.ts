export type Clip = {
  id: string;
  title: string;
  description: string;
  youtubeId: string;
  position: number;
  voteCount: number;
  score: number | null;
  isTopTen: boolean;
  myRating: number | null;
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
  mode: "async" | "showroom";
  activeClipId: string | null;
  showroomVotingOpen: boolean;
  scoresRevealed: boolean;
};

export type PartyState = {
  party: Party;
  clips: Clip[];
  mySubmissions: Clip[];
  publisherStats: PublisherStat[];
};

export type PublisherStat = {
  name: string;
  clipCount: number;
};

export type RatingComment = {
  score: number;
  votingComment: string;
  scoringComment: string;
};

export type Tab = "clips" | "leaderboard" | "submissions" | "publishers" | "guide";
