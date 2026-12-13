// Smoke test: imports the three Netlify Functions and calls them with mock
// Web Request objects. Run with `npm run smoke` (no Netlify env needed —
// functions degrade to local-memory / local-fallback and must not crash).
import wrapHandler from '../netlify/functions/wrap.mjs';
import wallHandler from '../netlify/functions/wall.mjs';
import kudosHandler from '../netlify/functions/kudos.mjs';

const BASE = 'http://localhost';
let failures = 0;
function check(name, cond, extra = '') {
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? ` — ${extra}` : ''}`);
  if (!cond) failures += 1;
}

async function call(handler, path, init) {
  const res = await handler(new Request(BASE + path, init));
  const body = await res.json().catch(() => ({}));
  return { status: res.status, body };
}

// 1. wrap GET unknown slug -> 404 JSON
{
  const { status, body } = await call(wrapHandler, '/api/wrap?slug=does-not-exist-xyz');
  check('wrap GET unknown slug -> 404', status === 404 && body.error === 'not_found', `status=${status}`);
}

// 2. wrap POST notes mode -> full profile
let slug;
{
  const { status, body } = await call(wrapHandler, '/api/wrap', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      mode: 'notes',
      displayName: 'Smoke Tester',
      notes: 'Shipped a Go API service and a React TypeScript dashboard in 2026. Mostly coding at night after midnight. Launched on a weekend. React felt great.',
    }),
  });
  const p = body.profile || {};
  slug = p.slug;
  check('wrap POST notes -> 200', status === 200, `status=${status} ${body.message || ''}`);
  check('profile has slug + archetype', Boolean(slug) && Boolean(p.archetypeTitle) && Boolean(p.archetypeEmoji), `${p.archetypeEmoji} ${p.archetypeTitle}`);
  check('profile has hype + roast', typeof p.hypeSummary === 'string' && p.hypeSummary.length > 20 && typeof p.roastSummary === 'string' && p.roastSummary.length > 20);
  check('profile has 3 slides', Array.isArray(p.slides) && p.slides.length === 3 && p.slides.every((s) => s.kicker && s.headline && s.body));
  check('profile has metrics + chronotype', p.topLanguage && Array.isArray(p.languages) && typeof p.activeRepos === 'number' && Boolean(p.chronotype), `${p.chronotype} / ${p.topLanguage}`);
  check('aiSource reported', ['netlify-ai-gateway', 'local-fallback'].includes(p.aiSource || body.aiSource), body.aiSource || p.aiSource);
  check('dbSource reported', ['netlify-database', 'local-memory'].includes(body.dbSource), body.dbSource);
}

// 3. wrap GET by slug -> persisted profile
if (slug) {
  const { status, body } = await call(wrapHandler, `/api/wrap?slug=${slug}`);
  check('wrap GET slug -> persisted profile', status === 200 && body.profile?.slug === slug, `status=${status}`);
} else {
  check('wrap GET slug -> persisted profile', false, 'no slug from POST');
}

// 4. wrap POST invalid github username -> 400 (no network needed)
{
  const { status } = await call(wrapHandler, '/api/wrap', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ mode: 'github', username: 'not a user!!' }),
  });
  check('wrap POST invalid username -> 400', status === 400, `status=${status}`);
}

// 5. wall aggregates include the smoke profile
{
  const { status, body } = await call(wallHandler, '/api/wall');
  check('wall GET -> 200', status === 200, `status=${status}`);
  check('wall totals sane', body.totalWrapped >= 1 && Array.isArray(body.recent), `totalWrapped=${body.totalWrapped} totalKudos=${body.totalKudos}`);
  check('wall recent[0] has slug', body.recent?.[0]?.slug === slug, body.recent?.[0]?.slug);
}

// 6. kudos increments + persists
if (slug) {
  const before = (await call(wallHandler, '/api/wall')).body.totalKudos;
  const { status, body } = await call(kudosHandler, '/api/kudos', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ slug, reaction: 'fire' }),
  });
  check('kudos POST fire -> 200 counts', status === 200 && body.counts?.fire >= 1, `status=${status} fire=${body.counts?.fire}`);
  const after = (await call(wallHandler, '/api/wall')).body.totalKudos;
  check('kudos persisted on wall', after === before + 1, `before=${before} after=${after}`);
  const bad = await call(kudosHandler, '/api/kudos', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ slug, reaction: 'bogus' }),
  });
  check('kudos invalid reaction -> 400', bad.status === 400, `status=${bad.status}`);
}

console.log(failures === 0 ? '\nSMOKE OK — all checks passed.' : `\nSMOKE FAILED — ${failures} check(s) failed.`);
process.exit(failures === 0 ? 0 : 1);
