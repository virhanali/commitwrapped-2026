// Shared data layer for CommitWrapped 2026.
//
// Primary path: Netlify Database (`@netlify/database` -> `getDatabase()` -> `db.sql`),
// which reads NETLIFY_DB_URL automatically when deployed on Netlify.
// Local-dev fallback: an in-memory store on globalThis so `npm run dev` / smoke tests
// never crash when NETLIFY_DB_URL is not injected. The API always reports which
// backend served the request via `dbSource`.

import { getDatabase } from '@netlify/database';

export function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    },
  });
}

export function memoryStore() {
  if (!globalThis.__commitwrappedStore) {
    globalThis.__commitwrappedStore = { profiles: new Map() };
  }
  return globalThis.__commitwrappedStore;
}

let dbPromise = null;

async function initDatabase() {
  if (!process.env.NETLIFY_DB_URL) return null;
  try {
    const db = getDatabase(); // Netlify injects NETLIFY_DB_URL at runtime.
    if (!db || typeof db.sql !== 'function') return null;
    await db.sql`CREATE TABLE IF NOT EXISTS wrapped_profiles (
      slug TEXT PRIMARY KEY,
      username TEXT,
      display_name TEXT,
      mode TEXT,
      archetype_title TEXT,
      archetype_emoji TEXT,
      top_language TEXT,
      kudos_count INTEGER DEFAULT 0,
      fire_count INTEGER DEFAULT 0,
      rocket_count INTEGER DEFAULT 0,
      tree_count INTEGER DEFAULT 0,
      skull_count INTEGER DEFAULT 0,
      data TEXT,
      created_at TIMESTAMPTZ DEFAULT now()
    )`;
    await db.sql`CREATE TABLE IF NOT EXISTS wrapped_kudos (
      id SERIAL PRIMARY KEY,
      slug TEXT NOT NULL,
      reaction TEXT NOT NULL,
      created_at TIMESTAMPTZ DEFAULT now()
    )`;
    await db.sql`CREATE INDEX IF NOT EXISTS idx_wrapped_profiles_created ON wrapped_profiles (created_at DESC)`;
    await db.sql`CREATE INDEX IF NOT EXISTS idx_wrapped_profiles_username ON wrapped_profiles (username)`;
    return db;
  } catch (err) {
    console.warn('[commitwrapped] Netlify Database unavailable, falling back to local-memory:', err?.message || err);
    return null;
  }
}

export async function getDb() {
  if (!dbPromise) dbPromise = initDatabase();
  return dbPromise;
}

const REACTIONS = ['fire', 'rocket', 'tree', 'skull'];
export { REACTIONS };

export function emptyKudos() {
  return { fire: 0, rocket: 0, tree: 0, skull: 0 };
}

function rowToProfile(row) {
  if (!row) return null;
  let parsed = null;
  try {
    parsed = row.data ? (typeof row.data === 'string' ? JSON.parse(row.data) : row.data) : null;
  } catch {
    parsed = null;
  }
  if (parsed && typeof parsed === 'object') {
    const created =
      row.created_at instanceof Date
        ? row.created_at.toISOString()
        : row.created_at
          ? String(row.created_at)
          : parsed.createdAt;
    return {
      ...parsed,
      slug: row.slug || parsed.slug,
      createdAt: created || parsed.createdAt,
      kudos: {
        fire: Number(row.fire_count ?? parsed.kudos?.fire ?? 0),
        rocket: Number(row.rocket_count ?? parsed.kudos?.rocket ?? 0),
        tree: Number(row.tree_count ?? parsed.kudos?.tree ?? 0),
        skull: Number(row.skull_count ?? parsed.kudos?.skull ?? 0),
      },
      kudosCount: Number(row.kudos_count ?? parsed.kudosCount ?? 0),
    };
  }
  return null;
}

export async function insertProfile(profile) {
  const db = await getDb();
  const clean = {
    ...profile,
    kudos: profile.kudos || emptyKudos(),
    kudosCount: profile.kudosCount || 0,
  };
  if (db) {
    try {
      await db.sql`INSERT INTO wrapped_profiles
        (slug, username, display_name, mode, archetype_title, archetype_emoji, top_language, kudos_count, fire_count, rocket_count, tree_count, skull_count, data)
        VALUES (${clean.slug}, ${clean.username || null}, ${clean.displayName || null}, ${clean.mode || null},
          ${clean.archetypeTitle || null}, ${clean.archetypeEmoji || null}, ${clean.topLanguage || null},
          ${clean.kudosCount}, ${clean.kudos.fire}, ${clean.kudos.rocket}, ${clean.kudos.tree}, ${clean.kudos.skull},
          ${JSON.stringify(clean)})
        ON CONFLICT (slug) DO UPDATE SET
          archetype_title = EXCLUDED.archetype_title,
          archetype_emoji = EXCLUDED.archetype_emoji,
          top_language = EXCLUDED.top_language,
          data = EXCLUDED.data`;
      return { profile: clean, dbSource: 'netlify-database' };
    } catch (err) {
      console.warn('[commitwrapped] DB insert failed, using local-memory:', err?.message || err);
    }
  }
  memoryStore().profiles.set(clean.slug, clean);
  return { profile: clean, dbSource: 'local-memory' };
}

export async function getProfileBySlug(slug) {
  const db = await getDb();
  if (db) {
    try {
      const rows = await db.sql`SELECT * FROM wrapped_profiles WHERE slug = ${slug} LIMIT 1`;
      const found = rowToProfile(Array.isArray(rows) ? rows[0] : null);
      if (found) return found;
    } catch (err) {
      console.warn('[commitwrapped] DB read failed:', err?.message || err);
    }
  }
  return memoryStore().profiles.get(slug) || null;
}

export async function getProfileByUsername(username) {
  if (!username) return null;
  const wanted = String(username).toLowerCase();
  const db = await getDb();
  if (db) {
    try {
      const rows = await db.sql`SELECT * FROM wrapped_profiles WHERE LOWER(username) = ${wanted} ORDER BY created_at DESC LIMIT 1`;
      const found = rowToProfile(Array.isArray(rows) ? rows[0] : null);
      if (found) return found;
    } catch (err) {
      console.warn('[commitwrapped] DB username lookup failed:', err?.message || err);
    }
  }
  let best = null;
  for (const p of memoryStore().profiles.values()) {
    if ((p.username || '').toLowerCase() === wanted && p.mode === 'github') {
      if (!best || String(p.createdAt) > String(best.createdAt)) best = p;
    }
  }
  return best;
}

export async function listProfiles(limit = 500) {
  const db = await getDb();
  if (db) {
    try {
      const rows = await db.sql`SELECT * FROM wrapped_profiles ORDER BY created_at DESC LIMIT ${limit}`;
      if (Array.isArray(rows) && rows.length > 0) {
        return rows.map(rowToProfile).filter(Boolean);
      }
      if (Array.isArray(rows) && rows.length === 0) {
        // Genuinely empty DB table — still union nothing; return [] (memory may hold
        // profiles created in this same dev process before DB became reachable).
        const mem = [...memoryStore().profiles.values()];
        return mem.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
      }
    } catch (err) {
      console.warn('[commitwrapped] DB list failed:', err?.message || err);
    }
  }
  return [...memoryStore().profiles.values()].sort((a, b) =>
    String(b.createdAt).localeCompare(String(a.createdAt)),
  );
}

export async function incrementKudos(slug, reaction) {
  if (!REACTIONS.includes(reaction)) return { error: 'invalid_reaction' };
  const db = await getDb();
  if (db) {
    try {
      const rows = await db.sql`SELECT * FROM wrapped_profiles WHERE slug = ${slug} LIMIT 1`;
      const existing = rowToProfile(Array.isArray(rows) ? rows[0] : null);
      if (!existing) return { error: 'not_found' };
      await db.sql`INSERT INTO wrapped_kudos (slug, reaction) VALUES (${slug}, ${reaction})`;
      // Increment deltas are computed in code from the whitelisted reaction enum —
      // no user input ever becomes SQL text.
      await db.sql`UPDATE wrapped_profiles SET
        fire_count = COALESCE(fire_count, 0) + ${reaction === 'fire' ? 1 : 0},
        rocket_count = COALESCE(rocket_count, 0) + ${reaction === 'rocket' ? 1 : 0},
        tree_count = COALESCE(tree_count, 0) + ${reaction === 'tree' ? 1 : 0},
        skull_count = COALESCE(skull_count, 0) + ${reaction === 'skull' ? 1 : 0},
        kudos_count = COALESCE(kudos_count, 0) + 1
        WHERE slug = ${slug}`;
      const refreshed = await getProfileBySlug(slug);
      return { profile: refreshed, dbSource: 'netlify-database' };
    } catch (err) {
      console.warn('[commitwrapped] DB kudos failed, using local-memory:', err?.message || err);
    }
  }
  const mem = memoryStore().profiles.get(slug);
  if (!mem) return { error: 'not_found' };
  mem.kudos = mem.kudos || emptyKudos();
  mem.kudos[reaction] = (mem.kudos[reaction] || 0) + 1;
  mem.kudosCount = REACTIONS.reduce((sum, r) => sum + (mem.kudos[r] || 0), 0);
  return { profile: mem, dbSource: 'local-memory' };
}

export function wallStats(profiles) {
  const languages = new Map();
  const archetypes = new Map();
  let totalKudos = 0;
  for (const p of profiles) {
    totalKudos += Number(p.kudosCount || 0);
    if (p.topLanguage) languages.set(p.topLanguage, (languages.get(p.topLanguage) || 0) + 1);
    if (p.archetypeTitle) {
      const key = `${p.archetypeEmoji || ''} ${p.archetypeTitle}`.trim();
      archetypes.set(key, (archetypes.get(key) || 0) + 1);
    }
  }
  const top = (map, limit) =>
    [...map.entries()]
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, limit);
  return {
    totalWrapped: profiles.length,
    totalKudos,
    topLanguages: top(languages, 6).map((x) => ({ name: x.name, count: x.count })),
    topArchetypes: top(archetypes, 6).map((x) => {
      const parts = x.name.split(' ');
      return {
        emoji: parts.length > 1 && /\p{Extended_Pictographic}/u.test(parts[0]) ? parts[0] : '',
        title: /\p{Extended_Pictographic}/u.test(parts[0]) ? parts.slice(1).join(' ') : x.name,
        count: x.count,
      };
    }),
  };
}
