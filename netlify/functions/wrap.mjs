// /api/wrap — CommitWrapped 2026 profile engine.
//
// GET  /api/wrap?slug=<slug>  -> persisted profile from Netlify Database
// POST /api/wrap              -> { mode:'github'|'notes', username?, notes?, displayName?, forceRefresh? }
//                                Fetches real GitHub data (github mode), synthesizes the
//                                story with Netlify AI Gateway (`new OpenAI()` — Netlify
//                                injects OPENAI_API_KEY + OPENAI_BASE_URL at runtime),
//                                and persists into Netlify Database.

import OpenAI from 'openai';
import {
  jsonResponse,
  insertProfile,
  getProfileBySlug,
  getProfileByUsername,
} from './_lib.mjs';

export const config = { path: '/api/wrap' };

const GH_HEADERS = {
  'user-agent': 'CommitWrapped2026/1.0 (Netlify Hackathon)',
  accept: 'application/vnd.github+json',
  'x-github-api-version': '2022-11-28',
};

function guessDbSource(profile) {
  if (profile?.dbSource) return profile.dbSource;
  return process.env.NETLIFY_DB_URL ? 'netlify-database' : 'local-memory';
}

function slugBase(raw) {
  const s = String(raw || 'dev')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
  return s || 'dev';
}

function uniqueSlug(base) {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${slugBase(base)}-${rand}`;
}

function hashStr(s) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + i) | 0;
  return Math.abs(h);
}

// ---------------------------------------------------------------- GitHub ----

async function ghFetch(path) {
  const res = await fetch(`https://api.github.com${path}`, { headers: GH_HEADERS });
  if (res.status === 404) {
    const e = new Error('GitHub user not found'); e.status = 404; e.code = 'github_user_not_found'; throw e;
  }
  if (res.status === 403 || res.status === 429) {
    const e = new Error('GitHub API rate limit reached — try again in a few minutes, or use Paste 2026 Wins mode.');
    e.status = 429; e.code = 'github_rate_limited'; throw e;
  }
  if (!res.ok) {
    const e = new Error(`GitHub API responded ${res.status}`); e.status = 502; e.code = 'github_upstream_error'; throw e;
  }
  return res.json();
}

function chronotypeFromEvents(events) {
  if (!Array.isArray(events) || events.length === 0) return null;
  const hours = events.map((e) => new Date(e.created_at).getHours()).filter((h) => !Number.isNaN(h));
  const weekend = events.filter((e) => [0, 6].includes(new Date(e.created_at).getDay())).length;
  const night = hours.filter((h) => h >= 0 && h < 5).length;
  const early = hours.filter((h) => h >= 5 && h < 10).length;
  const total = Math.max(hours.length, 1);
  if (weekend / total >= 0.45 && weekend >= 5) {
    return { chronotype: 'Weekend Shipper', chronotypeDetail: `${Math.round((weekend / total) * 100)}% of your public 2026 events landed on Sat/Sun. Weekdays are just rehearsal.` };
  }
  if (night / total >= 0.35 && night >= 3) {
    return { chronotype: 'Night Owl', chronotypeDetail: `${Math.round((night / total) * 100)}% of your public events fired between midnight and 5 AM. The bugs never stood a chance — they were asleep.` };
  }
  if (early / total >= 0.35 && early >= 3) {
    return { chronotype: 'Early Bird', chronotypeDetail: `${Math.round((early / total) * 100)}% of your public events landed before 10 AM. Coffee first, commits second, excuses never.` };
  }
  return { chronotype: 'Steady Builder', chronotypeDetail: 'Your public activity is spread evenly across the clock. Boring on paper, terrifyingly consistent in production.' };
}

async function githubMetrics(username) {
  const [user, repos, events] = await Promise.all([
    ghFetch(`/users/${encodeURIComponent(username)}`),
    ghFetch(`/users/${encodeURIComponent(username)}/repos?per_page=100&type=owner&sort=pushed`),
    ghFetch(`/users/${encodeURIComponent(username)}/events/public?per_page=100`).catch(() => []),
  ]);

  const owned = Array.isArray(repos) ? repos : [];
  const yearStart = new Date('2026-01-01T00:00:00Z').getTime();
  const activeRepos = owned.filter((r) => !r.fork && new Date(r.pushed_at).getTime() >= yearStart).length;
  const totalStars = owned.reduce((sum, r) => sum + (r.stargazers_count || 0), 0);

  const langScore = new Map();
  for (const r of owned) {
    if (!r.language) continue;
    const weight = 1 + (r.stargazers_count || 0);
    langScore.set(r.language, (langScore.get(r.language) || 0) + weight);
  }
  const langTotal = [...langScore.values()].reduce((a, b) => a + b, 0) || 1;
  const languages = [...langScore.entries()]
    .map(([name, score]) => ({ name, pct: Math.round((score / langTotal) * 100), count: owned.filter((r) => r.language === name).length }))
    .sort((a, b) => b.pct - a.pct)
    .slice(0, 5);
  if (languages.length === 0) languages.push({ name: 'TypeScript', pct: 100, count: 0 });

  const topRepos = [...owned]
    .sort((a, b) => (b.stargazers_count || 0) - (a.stargazers_count || 0))
    .slice(0, 5)
    .map((r) => ({
      name: r.full_name || r.name,
      description: r.description || 'No description — the code speaks (loudly).',
      stars: r.stargazers_count || 0,
      forks: r.forks_count || 0,
      language: r.language || 'Unknown',
      url: r.html_url || `https://github.com/${r.full_name}`,
    }));

  const chrono = chronotypeFromEvents(events) || {
    chronotype: 'Steady Builder',
    chronotypeDetail: 'No public events surfaced for 2026, so we are calling it Steady Builder — detective work over drama.',
  };

  return {
    displayName: user.name || user.login,
    username: user.login,
    avatarUrl: user.avatar_url || null,
    followers: user.followers || 0,
    following: user.following || 0,
    accountCreatedYear: user.created_at ? new Date(user.created_at).getFullYear() : null,
    publicRepos: user.public_repos || owned.length,
    repoCount: owned.length,
    activeRepos: activeRepos || owned.filter((r) => !r.fork).length,
    totalStars,
    eventsCount: Array.isArray(events) ? events.length : 0,
    languages,
    topLanguage: languages[0]?.name || 'TypeScript',
    topRepos,
    ...chrono,
  };
}

// ----------------------------------------------------------------- Notes ----

const LANG_KEYWORDS = [
  ['Go', ['golang', ' go ', 'gin', 'goroutine']],
  ['TypeScript', ['typescript', 'react', 'next.js', 'nextjs', 'tsx', 'vue', 'angular', 'node']],
  ['Python', ['python', 'django', 'flask', 'fastapi', 'pandas']],
  ['PHP', ['php', 'laravel', 'yii2', 'wordpress']],
  ['Rust', ['rust', 'cargo']],
  ['Java', ['java', 'spring', 'kotlin']],
  ['Swift', ['swift', 'ios']],
  ['Ruby', ['ruby', 'rails']],
];

function notesMetrics(notes, displayName) {
  const text = ` ${notes.toLowerCase()} `;
  const scored = LANG_KEYWORDS
    .map(([name, keys]) => ({ name, hits: keys.reduce((n, k) => n + (text.includes(k) ? 1 : 0), 0) }))
    .filter((x) => x.hits > 0)
    .sort((a, b) => b.hits - a.hits);
  const fallback = [{ name: 'TypeScript', hits: 1 }];
  const chosen = scored.length ? scored : fallback;
  const total = chosen.reduce((s, x) => s + x.hits, 0) || 1;
  const languages = chosen.slice(0, 5).map((x) => ({ name: x.name, pct: Math.round((x.hits / total) * 100), count: x.hits }));

  const lower = notes.toLowerCase();
  let chrono = { chronotype: 'Steady Builder', chronotypeDetail: 'Your notes read like a metronome: shipped a little, often — the most underrated superpower in software.' };
  if (/(midnight|night|2 am|3 am|insomnia|lembur)/.test(lower)) {
    chrono = { chronotype: 'Night Owl', chronotypeDetail: 'Your own notes confess it: the best work happened after midnight. The commits do not lie.' };
  } else if (/(morning|early|before work|5 am|6 am|subuh)/.test(lower)) {
    chrono = { chronotype: 'Early Bird', chronotypeDetail: 'You ship before standup even starts. The rest of the team is still grammatically waking up.' };
  } else if (/(weekend|sabtu|minggu|saturday|sunday)/.test(lower)) {
    chrono = { chronotype: 'Weekend Shipper', chronotypeDetail: 'Weekends are your deployment window and everyone knows it. Monday-you inherits all the glory.' };
  }

  const sentences = notes.split(/(?<=[.!?])\s+/).map((s) => s.trim()).filter((s) => s.length > 12).slice(0, 5);
  const topRepos = (sentences.length ? sentences : [notes.slice(0, 140)]).map((s, i) => ({
    name: `2026 Highlight #${i + 1}`,
    description: s,
    stars: 0,
    forks: 0,
    language: languages[0]?.name || 'TypeScript',
    url: '',
  }));

  const words = notes.trim().split(/\s+/).length;
  return {
    displayName: displayName || 'Anonymous Dev',
    username: null,
    avatarUrl: null,
    followers: 0,
    following: 0,
    accountCreatedYear: null,
    publicRepos: 0,
    repoCount: topRepos.length,
    activeRepos: topRepos.length,
    totalStars: 0,
    eventsCount: Math.min(100, Math.round(words * 0.8)),
    languages,
    topLanguage: languages[0]?.name || 'TypeScript',
    topRepos,
    ...chrono,
    notesExcerpt: notes.slice(0, 600),
  };
}

// ------------------------------------------------------------- AI story ----

const ARCHETYPE_POOL = {
  'Night Owl': [
    ['The Midnight Merge Sorcerer', '🦉', 'Ships at 3 AM so Monday morning can pretend it was always like that.'],
    ['Captain Commit-at-Midnight', '🌙', 'Daylight is for standups. Nighttime is for shipping.'],
  ],
  'Early Bird': [
    ['The Sunrise Shipwright', '🌅', 'Merged before the coffee cooled. Every single day.'],
    ['Dawn Patrol Deployer', '🐓', 'The sun is not even up and the pipeline is green.'],
  ],
  'Weekend Shipper': [
    ['The Weekend Deploy Daredevil', '🚀', 'Saturday-night deploys: because living dangerously is a personality.'],
    ['Friday-Night Merge Goblin', '🧌', 'Weekend? More like ship-end. Zero fear, full send.'],
  ],
  'Steady Builder': [
    ['The Steady Shipwright', '⚓', 'No drama, no all-nighters — just relentless, reviewable progress.'],
    ['The Quiet Refactor Ranger', '🗺️', 'Leaves every codebase slightly better than they found it.'],
  ],
};

function localSynthesis(m) {
  const pool = ARCHETYPE_POOL[m.chronotype] || ARCHETYPE_POOL['Steady Builder'];
  const [archetypeTitle, archetypeEmoji, archetypeTagline] = pool[hashStr(m.displayName + m.topLanguage) % pool.length];
  const topRepoLine = m.topRepos?.[0] ? `\`${m.topRepos[0].name}\`` : 'your side project';
  return {
    archetypeTitle,
    archetypeEmoji,
    archetypeTagline,
    hypeSummary: `${m.displayName} turned 2026 into a highlight reel: ${m.activeRepos} active repos, ${m.totalStars} stars earned in the wild, and ${m.topLanguage} as the weapon of choice. This is not luck — this is a developer who kept showing up, shipping, and quietly levelling up while the timeline scrolled by.`,
    roastSummary: `Affectionate roast incoming: ${m.displayName} has ${m.repoCount} public repos and somehow still says "quick-${hashStr(m.displayName) % 40 + 4}-minute fix" out loud. The README-to-code ratio is a cry for help, ${topRepoLine} carries the star count like group-project energy, and the commit messages read like ransom notes to future-you. We say this with love: never change. (Please write better commit messages.)`,
    topMoment2026: `The moment the timeline noticed: ${topRepoLine} became the repo people actually bookmarked — proof that the late-night sessions were research, not procrastination.`,
    signatureTrait: m.chronotype === 'Night Owl' ? 'Thrives after midnight; merges before anyone can schedule a meeting about it.' : m.chronotype === 'Weekend Shipper' ? 'Deploys on weekends with the confidence of someone who has never met a rollback.' : 'Consistent commits, honest READMEs, and code reviewers who actually enjoy their job.',
    soundtrackVibe: m.chronotype === 'Night Owl' ? 'Lo-fi beats with heavy bass at 2:47 AM, one monitor, zero regrets' : m.chronotype === 'Early Bird' ? 'Upbeat indie-pop and espresso — sprint planning starts at sunrise' : 'A shuffle of focus playlists, podcast episodes, and one song on repeat for a week',
    prediction2027: `2027 forecast: ${topRepoLine} gets its v2.0, the star graph finally matches the effort graph, and at least one "quick fix" quietly becomes a framework.`,
    holidayGift: `A mechanical keyboard with a dedicated "Ship It" key, plus a year pass to never rebasing on a Friday again.`,
    slides: [
      { kicker: 'THE HEADLINER', headline: `${m.activeRepos} repos kept moving in 2026`, body: `${topRepoLine} led the charge — the project people saved, starred, and quietly copied ideas from.`, statLabel: 'total stars earned', statValue: String(m.totalStars) },
      { kicker: 'MAIN CHARACTER ENERGY', headline: `${m.topLanguage} was the signature`, body: `Your stack had a lead actor this year, and it committed to the bit with ${(m.languages?.[0]?.pct ?? 100)}% of the spotlight.`, statLabel: 'top language', statValue: m.topLanguage },
      { kicker: 'WORKING HOURS (NOT)', headline: `Certified ${m.chronotype}`, body: m.chronotypeDetail, statLabel: 'public events sampled', statValue: String(m.eventsCount || 0) },
    ],
  };
}

async function synthesize(metrics, input) {
  const local = localSynthesis(metrics);
  // Netlify AI Gateway: on Netlify the runtime injects OPENAI_API_KEY and
  // OPENAI_BASE_URL. `new OpenAI()` with zero hardcoded keys picks both up.
  // Locally (no key injected) we degrade to a rich local fallback — never crash.
  if (!process.env.OPENAI_API_KEY) {
    return { ai: local, aiSource: 'local-fallback' };
  }
  try {
    const client = new OpenAI();
    const completion = await client.chat.completions.create({
      model: 'gpt-4o-mini',
      response_format: { type: 'json_object' },
      temperature: 0.9,
      messages: [
        {
          role: 'system',
          content:
            'You are the writer behind "CommitWrapped 2026", a Spotify-Wrapped-style year in review for developers. You are funny, warm, specific, and never mean. Always reply with ONE valid JSON object only.',
        },
        {
          role: 'user',
          content: `Write a 2026 year-in-review for this developer. Facts (use them, invent flavour around them, do not invent numbers):

${JSON.stringify(metrics, null, 2)}

Return JSON with exactly these fields:
- archetypeTitle (string, e.g. "The Midnight Merge Sorcerer")
- archetypeEmoji (one emoji)
- archetypeTagline (string, one punchy line)
- hypeSummary (2-3 sentences of editorial praise grounded in the facts)
- roastSummary (2-3 sentences, witty affectionate developer roast, never cruel)
- topMoment2026 (1-2 sentences)
- signatureTrait (1 sentence)
- soundtrackVibe (1 short phrase)
- prediction2027 (1-2 sentences)
- holidayGift (1 sentence, a funny developer holiday gift)
- slides (array of exactly 3 objects {kicker, headline, body, statLabel, statValue} — all strings)`,
        },
      ],
    });
    const parsed = JSON.parse(completion.choices?.[0]?.message?.content || '{}');
    const slides = Array.isArray(parsed.slides) && parsed.slides.length === 3
      ? parsed.slides.map((s) => ({
          kicker: String(s.kicker || local.slides[0].kicker),
          headline: String(s.headline || ''),
          body: String(s.body || ''),
          statLabel: String(s.statLabel || ''),
          statValue: String(s.statValue || ''),
        }))
      : local.slides;
    return {
      aiSource: 'netlify-ai-gateway',
      ai: {
        archetypeTitle: String(parsed.archetypeTitle || local.archetypeTitle),
        archetypeEmoji: String(parsed.archetypeEmoji || local.archetypeEmoji),
        archetypeTagline: String(parsed.archetypeTagline || local.archetypeTagline),
        hypeSummary: String(parsed.hypeSummary || local.hypeSummary),
        roastSummary: String(parsed.roastSummary || local.roastSummary),
        topMoment2026: String(parsed.topMoment2026 || local.topMoment2026),
        signatureTrait: String(parsed.signatureTrait || local.signatureTrait),
        soundtrackVibe: String(parsed.soundtrackVibe || local.soundtrackVibe),
        prediction2027: String(parsed.prediction2027 || local.prediction2027),
        holidayGift: String(parsed.holidayGift || local.holidayGift),
        slides,
      },
    };
  } catch (err) {
    console.warn('[commitwrapped] AI Gateway call failed, using local-fallback:', err?.message || err);
    return { ai: local, aiSource: 'local-fallback' };
  }
}

// ----------------------------------------------------------------- routes ----

async function handleGet(url) {
  const slug = url.searchParams.get('slug');
  if (!slug) return jsonResponse({ error: 'missing_slug', message: 'Pass ?slug=<slug>.' }, 400);
  const profile = await getProfileBySlug(slug);
  if (!profile) return jsonResponse({ error: 'not_found', message: `No wrapped profile for slug "${slug}".` }, 404);
  return jsonResponse({ profile, dbSource: guessDbSource(profile), aiSource: profile.aiSource || 'local-fallback' });
}

async function handlePost(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ error: 'invalid_json', message: 'Request body must be valid JSON.' }, 400);
  }
  const mode = body?.mode;
  if (mode !== 'github' && mode !== 'notes') {
    return jsonResponse({ error: 'invalid_mode', message: "mode must be 'github' or 'notes'." }, 400);
  }

  let metrics;
  if (mode === 'github') {
    const username = String(body.username || '').trim();
    if (!/^[a-zA-Z0-9-]{1,39}$/.test(username)) {
      return jsonResponse({ error: 'invalid_username', message: 'Enter a valid GitHub username.' }, 400);
    }
    if (!body.forceRefresh) {
      const cached = await getProfileByUsername(username);
      if (cached) {
        return jsonResponse({ profile: cached, cached: true, dbSource: guessDbSource(cached), aiSource: cached.aiSource || 'local-fallback' });
      }
    }
    try {
      metrics = await githubMetrics(username);
    } catch (err) {
      return jsonResponse(
        { error: err.code || 'github_error', message: err.message || 'GitHub lookup failed.' },
        err.status || 502,
      );
    }
    if (body.displayName) metrics.displayName = String(body.displayName).slice(0, 60);
  } else {
    const notes = String(body.notes || '').trim();
    if (notes.length < 10) {
      return jsonResponse({ error: 'notes_too_short', message: 'Paste a few lines about your 2026 wins (at least a sentence or two).' }, 400);
    }
    metrics = notesMetrics(notes.slice(0, 4000), body.displayName ? String(body.displayName).slice(0, 60) : '');
  }

  const { ai, aiSource } = await synthesize(metrics, body);

  let slug = uniqueSlug(metrics.username || metrics.displayName);
  for (let i = 0; i < 5; i++) {
    // eslint-disable-next-line no-await-in-loop
    if (!(await getProfileBySlug(slug))) break;
    slug = uniqueSlug(metrics.username || metrics.displayName);
  }

  const profile = {
    slug,
    mode,
    username: metrics.username || null,
    displayName: metrics.displayName,
    avatarUrl: metrics.avatarUrl || null,
    createdAt: new Date().toISOString(),
    request: {
      mode,
      username: metrics.username || (mode === 'github' ? String(body.username || '') : null),
      notes: mode === 'notes' ? String(body.notes || '').slice(0, 4000) : null,
      displayName: metrics.displayName,
    },
    ...ai,
    aiSource,
    topLanguage: metrics.topLanguage,
    languages: metrics.languages,
    totalStars: metrics.totalStars,
    activeRepos: metrics.activeRepos,
    repoCount: metrics.repoCount,
    publicRepos: metrics.publicRepos,
    eventsCount: metrics.eventsCount,
    followers: metrics.followers,
    following: metrics.following,
    chronotype: metrics.chronotype,
    chronotypeDetail: metrics.chronotypeDetail,
    topRepos: metrics.topRepos,
    kudos: { fire: 0, rocket: 0, tree: 0, skull: 0 },
    kudosCount: 0,
  };

  const { profile: saved, dbSource } = await insertProfile(profile);
  saved.dbSource = dbSource;
  return jsonResponse({ profile: saved, dbSource, aiSource, cached: false });
}

export default async function handler(request) {
  const url = new URL(request.url);
  if (request.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: { allow: 'GET, POST, OPTIONS', 'access-control-allow-origin': '*' },
    });
  }
  if (request.method === 'GET') return handleGet(url);
  if (request.method === 'POST') return handlePost(request);
  return jsonResponse({ error: 'method_not_allowed' }, 405);
}
