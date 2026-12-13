// /api/wall — Global 2026 Developer Wall (Netlify Database aggregates).

import { jsonResponse, listProfiles, wallStats, getDb } from './_lib.mjs';

export const config = { path: '/api/wall' };

export default async function handler(request) {
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: { allow: 'GET, OPTIONS' } });
  }
  if (request.method !== 'GET') return jsonResponse({ error: 'method_not_allowed' }, 405);

  const profiles = await listProfiles(500);
  const stats = wallStats(profiles);
  const hasDb = Boolean(await getDb());
  const recent = profiles.slice(0, 12).map((p) => ({
    slug: p.slug,
    displayName: p.displayName,
    username: p.username || null,
    archetypeTitle: p.archetypeTitle,
    archetypeEmoji: p.archetypeEmoji,
    topLanguage: p.topLanguage,
    kudosCount: Number(p.kudosCount || 0),
    createdAt: p.createdAt,
  }));

  return jsonResponse({
    ...stats,
    recent,
    dbSource: hasDb ? 'netlify-database' : 'local-memory',
  });
}
