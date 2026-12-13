import type { KudosCounts, Reaction, WallData, WrappedProfile } from './types';

export class ApiError extends Error {
  status: number;
  code?: string;
  constructor(message: string, status = 0, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const ct = res.headers.get('content-type') || '';
  if (!ct.includes('application/json')) {
    // Vite dev without Netlify Functions returns the SPA shell here.
    throw new ApiError('__no_api__', 0, 'no_api');
  }
  const data = (await res.json()) as T & { message?: string; error?: string };
  if (!res.ok) {
    throw new ApiError(data.message || data.error || `Request failed (${res.status})`, res.status, data.error);
  }
  return data;
}

// ------------------------------------------------------- local fallback ----
// Used only when Netlify Functions are unreachable (plain `vite dev`).
// On Netlify the real functions + AI Gateway + Database serve everything.

const LS_KEY = 'commitwrapped_local_profiles_v1';

function loadLocal(): Record<string, WrappedProfile> {
  try {
    return JSON.parse(localStorage.getItem(LS_KEY) || '{}') as Record<string, WrappedProfile>;
  } catch {
    return {};
  }
}

function saveLocal(p: WrappedProfile) {
  const all = loadLocal();
  all[p.slug] = p;
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(all));
  } catch {
    /* storage full/blocked — generation still works in-memory */
  }
}

function slugify(raw: string) {
  return (
    raw
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 32) || 'dev'
  );
}

function hashStr(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + i) | 0;
  return Math.abs(h);
}

const LANG_COLORS_FALLBACK: [string, string[]][] = [
  ['Go', ['golang', 'gin']],
  ['TypeScript', ['typescript', 'react', 'next', 'vue', 'node']],
  ['Python', ['python', 'django', 'flask']],
  ['PHP', ['php', 'laravel']],
  ['Rust', ['rust', 'cargo']],
];

function localProfileFromNotes(notes: string, displayName?: string): WrappedProfile {
  const lower = ` ${notes.toLowerCase()} `;
  const scored = LANG_COLORS_FALLBACK.map(([name, keys]) => ({
    name,
    hits: keys.filter((k) => lower.includes(k)).length,
  })).filter((x) => x.hits > 0);
  const chosen = scored.length ? scored : [{ name: 'TypeScript', hits: 1 }];
  const total = chosen.reduce((s, x) => s + x.hits, 0);
  const languages = chosen.map((x) => ({ name: x.name, pct: Math.round((x.hits / total) * 100), count: x.hits }));
  const chronotype = /midnight|night|lembur/.test(lower)
    ? 'Night Owl'
    : /weekend|sabtu|minggu/.test(lower)
      ? 'Weekend Shipper'
      : /morning|early|subuh/.test(lower)
        ? 'Early Bird'
        : 'Steady Builder';
  const name = displayName?.trim() || 'Anonymous Dev';
  const h = hashStr(name + (languages[0]?.name || 'TS'));
  const sentences = notes.split(/(?<=[.!?])\s+/).filter((s) => s.trim().length > 12).slice(0, 5);
  return {
    slug: `${slugify(name)}-${Math.random().toString(36).slice(2, 8)}`,
    mode: 'notes',
    username: null,
    displayName: name,
    createdAt: new Date().toISOString(),
    request: { mode: 'notes', notes, displayName: name },
    archetypeTitle: chronotype === 'Night Owl' ? 'The Midnight Merge Sorcerer' : chronotype === 'Weekend Shipper' ? 'The Weekend Deploy Daredevil' : chronotype === 'Early Bird' ? 'The Sunrise Shipwright' : 'The Steady Shipwright',
    archetypeEmoji: chronotype === 'Night Owl' ? '🦉' : chronotype === 'Weekend Shipper' ? '🚀' : chronotype === 'Early Bird' ? '🌅' : '⚓',
    archetypeTagline: 'Local preview mode — deploy on Netlify for the full AI Gateway roast.',
    hypeSummary: `${name} had a year worth wrapping: real wins, shipped work, and a story told in their own words.`,
    roastSummary: `Local fallback roast: ${name} has ${(h % 40) + 4} "quick fixes" in the notes and exactly zero regrets. The commit messages remain a mystery novel. (Deploy on Netlify for the AI Gateway's full affectionate takedown.)`,
    topMoment2026: sentences[0] || 'A year of shipping, one highlight at a time.',
    signatureTrait: 'Shows up, ships, and writes the postmortem nobody asked for.',
    soundtrackVibe: 'Focus playlist on shuffle, coffee going cold',
    prediction2027: '2027: the side project gets users, the notes become a launch post.',
    holidayGift: 'A keyboard with a dedicated Ship It key. And a standing desk for all that standing.',
    slides: [
      { kicker: 'THE HEADLINER', headline: sentences[0]?.slice(0, 80) || 'A year of wins, told first-hand', body: sentences[1]?.slice(0, 160) || 'Your own 2026 notes, headlined.', statLabel: 'top language', statValue: languages[0]?.name || 'TypeScript' },
      { kicker: 'MAIN CHARACTER ENERGY', headline: `${languages[0]?.name || 'TypeScript'} led the stack`, body: 'Keyword-detected from your notes — deploy on Netlify for GitHub-grade stats.', statLabel: 'mode', statValue: 'Paste 2026 Wins' },
      { kicker: 'WORKING HOURS (NOT)', headline: `Certified ${chronotype}`, body: 'Detected from your notes. The AI Gateway version gets the full forensic treatment.', statLabel: 'archetype', statValue: `${h % 7 + 3} all-nighters survived` },
    ],
    aiSource: 'local-fallback',
    dbSource: 'local-memory',
    topLanguage: languages[0]?.name || 'TypeScript',
    languages,
    totalStars: 0,
    activeRepos: sentences.length || 1,
    repoCount: sentences.length || 1,
    eventsCount: notes.trim().split(/\s+/).length,
    chronotype,
    chronotypeDetail: 'Inferred from your notes in local preview mode.',
    topRepos: (sentences.length ? sentences : [notes.slice(0, 140)]).map((s, i) => ({
      name: `2026 Highlight #${i + 1}`,
      description: s,
      stars: 0,
      forks: 0,
      language: languages[0]?.name || 'TypeScript',
      url: '',
    })),
    kudos: { fire: 0, rocket: 0, tree: 0, skull: 0 },
    kudosCount: 0,
  };
}

// ------------------------------------------------------------- public API ----

export interface GeneratePayload {
  mode: 'github' | 'notes';
  username?: string;
  notes?: string;
  displayName?: string;
  forceRefresh?: boolean;
}

export async function generateWrap(payload: GeneratePayload): Promise<{ profile: WrappedProfile; cached: boolean }> {
  try {
    const data = await fetchJson<{ profile: WrappedProfile; cached?: boolean }>('/api/wrap', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return { profile: data.profile, cached: Boolean(data.cached) };
  } catch (err) {
    if (err instanceof ApiError && err.code !== 'no_api' && err.status !== 0) throw err;
    // No Netlify Functions reachable (plain vite dev): local fallback.
    if (payload.mode === 'github') {
      throw new ApiError('Could not reach the Netlify Functions (needed for GitHub mode). Run `netlify dev`, deploy to Netlify, or switch to Paste 2026 Wins for local preview.', 0, 'no_api');
    }
    const profile = localProfileFromNotes(payload.notes || '', payload.displayName);
    saveLocal(profile);
    return { profile, cached: false };
  }
}

export async function getWrapBySlug(slug: string): Promise<WrappedProfile> {
  try {
    const data = await fetchJson<{ profile: WrappedProfile }>(`/api/wrap?slug=${encodeURIComponent(slug)}`);
    return data.profile;
  } catch (err) {
    if (err instanceof ApiError && err.code !== 'no_api' && err.status !== 0) throw err;
    const local = loadLocal()[slug];
    if (local) return local;
    throw new ApiError(`No wrapped profile for "${slug}".`, 404, 'not_found');
  }
}

export async function getWall(): Promise<WallData> {
  try {
    return await fetchJson<WallData>('/api/wall');
  } catch {
    const profiles = Object.values(loadLocal()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const languages = new Map<string, number>();
    const archetypes = new Map<string, number>();
    let totalKudos = 0;
    for (const p of profiles) {
      totalKudos += p.kudosCount || 0;
      if (p.topLanguage) languages.set(p.topLanguage, (languages.get(p.topLanguage) || 0) + 1);
      const key = `${p.archetypeEmoji} ${p.archetypeTitle}`;
      archetypes.set(key, (archetypes.get(key) || 0) + 1);
    }
    return {
      totalWrapped: profiles.length,
      totalKudos,
      topLanguages: [...languages.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count).slice(0, 6),
      topArchetypes: [...archetypes.entries()].map(([name, count]) => ({ emoji: name.split(' ')[0], title: name.split(' ').slice(1).join(' '), count })).sort((a, b) => b.count - a.count).slice(0, 6),
      recent: profiles.slice(0, 12).map((p) => ({
        slug: p.slug,
        displayName: p.displayName,
        username: p.username,
        archetypeTitle: p.archetypeTitle,
        archetypeEmoji: p.archetypeEmoji,
        topLanguage: p.topLanguage,
        kudosCount: p.kudosCount || 0,
        createdAt: p.createdAt,
      })),
      dbSource: 'local-memory',
    };
  }
}

export async function sendKudos(slug: string, reaction: Reaction): Promise<KudosCounts> {
  try {
    const data = await fetchJson<{ counts: KudosCounts }>('/api/kudos', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ slug, reaction }),
    });
    return data.counts;
  } catch (err) {
    if (err instanceof ApiError && err.code !== 'no_api' && err.status !== 0) throw err;
    const all = loadLocal();
    const p = all[slug];
    if (!p) throw new ApiError('Profile not found locally.', 404, 'not_found');
    p.kudos = p.kudos || { fire: 0, rocket: 0, tree: 0, skull: 0 };
    p.kudos[reaction] += 1;
    p.kudosCount = Object.values(p.kudos).reduce((a, b) => a + b, 0);
    saveLocal(p);
    return p.kudos;
  }
}
