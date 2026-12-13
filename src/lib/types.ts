export type Reaction = 'fire' | 'rocket' | 'tree' | 'skull';

export interface KudosCounts {
  fire: number;
  rocket: number;
  tree: number;
  skull: number;
}

export interface LanguageStat {
  name: string;
  pct: number;
  count: number;
}

export interface TopRepo {
  name: string;
  description: string;
  stars: number;
  forks: number;
  language: string;
  url: string;
}

export interface SlideHighlight {
  kicker: string;
  headline: string;
  body: string;
  statLabel: string;
  statValue: string;
}

export interface WrapRequest {
  mode: 'github' | 'notes';
  username?: string | null;
  notes?: string | null;
  displayName?: string | null;
}

export interface WrappedProfile {
  slug: string;
  mode: 'github' | 'notes';
  username: string | null;
  displayName: string;
  avatarUrl?: string | null;
  createdAt: string;
  request?: WrapRequest;
  archetypeTitle: string;
  archetypeEmoji: string;
  archetypeTagline: string;
  hypeSummary: string;
  roastSummary: string;
  topMoment2026: string;
  signatureTrait: string;
  soundtrackVibe: string;
  prediction2027: string;
  holidayGift: string;
  slides: SlideHighlight[];
  aiSource?: 'netlify-ai-gateway' | 'local-fallback' | string;
  dbSource?: 'netlify-database' | 'local-memory' | string;
  topLanguage: string;
  languages: LanguageStat[];
  totalStars: number;
  activeRepos: number;
  repoCount: number;
  eventsCount: number;
  followers?: number;
  chronotype: string;
  chronotypeDetail: string;
  topRepos: TopRepo[];
  kudos: KudosCounts;
  kudosCount: number;
}

export interface WallRecent {
  slug: string;
  displayName: string;
  username?: string | null;
  archetypeTitle: string;
  archetypeEmoji: string;
  topLanguage: string;
  kudosCount: number;
  createdAt: string;
}

export interface WallData {
  totalWrapped: number;
  totalKudos: number;
  topLanguages: { name: string; count: number }[];
  topArchetypes: { emoji: string; title: string; count: number }[];
  recent: WallRecent[];
  dbSource?: string;
}
