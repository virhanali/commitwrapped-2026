// /api/kudos — Persisted reactions (Netlify Database: wrapped_kudos + profile counters).
//
// POST /api/kudos { slug, reaction: 'fire'|'rocket'|'tree'|'skull' }
// GET  /api/kudos?slug=<slug> -> current counts

import { jsonResponse, incrementKudos, getProfileBySlug, REACTIONS } from './_lib.mjs';

export const config = { path: '/api/kudos' };

function countsOf(profile) {
  const kudos = profile?.kudos || { fire: 0, rocket: 0, tree: 0, skull: 0 };
  return {
    fire: Number(kudos.fire || 0),
    rocket: Number(kudos.rocket || 0),
    tree: Number(kudos.tree || 0),
    skull: Number(kudos.skull || 0),
  };
}

export default async function handler(request) {
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: { allow: 'GET, POST, OPTIONS' } });
  }

  if (request.method === 'GET') {
    const slug = new URL(request.url).searchParams.get('slug');
    if (!slug) return jsonResponse({ error: 'missing_slug' }, 400);
    const profile = await getProfileBySlug(slug);
    if (!profile) return jsonResponse({ error: 'not_found' }, 404);
    const counts = countsOf(profile);
    return jsonResponse({ slug, counts, kudosCount: Number(profile.kudosCount || 0) });
  }

  if (request.method !== 'POST') return jsonResponse({ error: 'method_not_allowed' }, 405);

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ error: 'invalid_json' }, 400);
  }
  const slug = String(body?.slug || '').trim();
  const reaction = String(body?.reaction || '').trim();
  if (!slug) return jsonResponse({ error: 'missing_slug' }, 400);
  if (!REACTIONS.includes(reaction)) {
    return jsonResponse({ error: 'invalid_reaction', message: `reaction must be one of: ${REACTIONS.join(', ')}` }, 400);
  }

  const result = await incrementKudos(slug, reaction);
  if (result.error === 'not_found') return jsonResponse({ error: 'not_found', message: `No wrapped profile for slug "${slug}".` }, 404);
  if (result.error) return jsonResponse({ error: result.error }, 400);

  const counts = countsOf(result.profile);
  return jsonResponse({
    slug,
    reaction,
    counts,
    kudosCount: REACTIONS.reduce((s, r) => s + counts[r], 0),
    dbSource: result.dbSource || 'local-memory',
  });
}
