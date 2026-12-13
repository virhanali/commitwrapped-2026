import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bot,
  Check,
  Database,
  Flame,
  Github,
  Loader2,
  NotebookPen,
  RotateCw,
  Sparkles,
  Star,
  Trophy,
} from 'lucide-react';
import SnowBackdrop from './components/SnowBackdrop';
import StoryDeck from './components/StoryDeck';
import { ApiError, generateWrap, getWall, getWrapBySlug, type GeneratePayload } from './lib/api';
import type { WallData, WrappedProfile } from './lib/types';

const QUICK_USERS = ['biilmann', 'virhanali', 'sindresorhus', 'torvalds'];

const GEN_STEPS = [
  'Fetching your public GitHub footprint…',
  'Counting stars, repos & late-night events…',
  'Asking Netlify AI Gateway for the verdict…',
  'Writing the hype. Sharpening the roast…',
  'Saving your permanent wrap to Netlify Database…',
];

function slugFromPath(): string | null {
  const m = window.location.pathname.match(/^\/w\/([^/]+)\/?$/);
  return m ? decodeURIComponent(m[1]) : null;
}

export default function App() {
  const [routeSlug, setRouteSlug] = useState<string | null>(() => slugFromPath());
  const [profile, setProfile] = useState<WrappedProfile | null>(null);
  const [loadingShared, setLoadingShared] = useState(false);
  const [sharedError, setSharedError] = useState<string | null>(null);

  const [mode, setMode] = useState<'github' | 'notes'>('github');
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [notes, setNotes] = useState('');
  const [generating, setGenerating] = useState(false);
  const [stepIdx, setStepIdx] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [wall, setWall] = useState<WallData | null>(null);
  const storyRef = useRef<HTMLDivElement>(null);

  const refreshWall = useCallback(async () => {
    try {
      setWall(await getWall());
    } catch {
      setWall(null);
    }
  }, []);

  useEffect(() => {
    void refreshWall();
  }, [refreshWall]);

  useEffect(() => {
    const onPop = () => setRouteSlug(slugFromPath());
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  useEffect(() => {
    if (!routeSlug) return;
    if (profile?.slug === routeSlug) return;
    let cancelled = false;
    setLoadingShared(true);
    setSharedError(null);
    getWrapBySlug(routeSlug)
      .then((p) => {
        if (!cancelled) setProfile(p);
      })
      .catch((err) => {
        if (!cancelled) setSharedError(err instanceof Error ? err.message : 'Could not load this wrap.');
      })
      .finally(() => {
        if (!cancelled) setLoadingShared(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeSlug]);

  useEffect(() => {
    if (!generating) return;
    setStepIdx(0);
    const t = window.setInterval(() => {
      setStepIdx((i) => Math.min(GEN_STEPS.length - 1, i + 1));
    }, 750);
    return () => window.clearInterval(t);
  }, [generating]);

  const navigateToSlug = useCallback((slug: string) => {
    window.history.pushState({}, '', `/w/${slug}`);
    setRouteSlug(slug);
  }, []);

  const goHome = useCallback(() => {
    window.history.pushState({}, '', '/');
    setRouteSlug(null);
    setProfile(null);
    setSharedError(null);
    void refreshWall();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [refreshWall]);

  const runGenerate = useCallback(
    async (payload: GeneratePayload, opts?: { silentNotice?: boolean }) => {
      setGenerating(true);
      setError(null);
      setNotice(null);
      try {
        const { profile: p, cached } = await generateWrap(payload);
        setProfile(p);
        navigateToSlug(p.slug);
        void refreshWall();
        if (!opts?.silentNotice) {
          setNotice(
            cached
              ? `Loaded your cached wrap from ${p.dbSource === 'netlify-database' ? 'Netlify Database' : 'local-memory'} — use Regenerate Roast for a fresh one.`
              : `Wrapped! AI source: ${p.aiSource === 'netlify-ai-gateway' ? 'Netlify AI Gateway' : 'local fallback'} · Saved in ${p.dbSource === 'netlify-database' ? 'Netlify Database' : 'local-memory'}.`,
          );
        }
        window.setTimeout(() => storyRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80);
        return p;
      } catch (err) {
        const msg = err instanceof ApiError ? err.message : err instanceof Error ? err.message : 'Generation failed.';
        setError(msg);
        throw err;
      } finally {
        setGenerating(false);
      }
    },
    [navigateToSlug, refreshWall],
  );

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (mode === 'github') {
      const u = username.trim();
      if (!/^[a-zA-Z0-9-]{1,39}$/.test(u)) {
        setError('Enter a valid GitHub username (letters, numbers, hyphens).');
        return;
      }
      await runGenerate({ mode: 'github', username: u }).catch(() => undefined);
    } else {
      if (notes.trim().length < 10) {
        setError('Paste a few lines about your 2026 wins first — at least a sentence or two.');
        return;
      }
      await runGenerate({ mode: 'notes', notes: notes.trim(), displayName: displayName.trim() || undefined }).catch(() => undefined);
    }
  }

  async function handleQuick(user: string) {
    setMode('github');
    setUsername(user);
    await runGenerate({ mode: 'github', username: user, forceRefresh: false }).catch(() => undefined);
  }

  const handleRegenerate = useCallback(
    async (old: WrappedProfile): Promise<WrappedProfile | null> => {
      const req = old.request;
      const payload: GeneratePayload =
        old.mode === 'github'
          ? { mode: 'github', username: req?.username || old.username || '', displayName: req?.displayName || undefined, forceRefresh: true }
          : { mode: 'notes', notes: req?.notes || '', displayName: req?.displayName || old.displayName, forceRefresh: true };
      const p = await runGenerate(payload, { silentNotice: true });
      return p;
    },
    [runGenerate],
  );

  const dbLive = wall?.dbSource === 'netlify-database';
  const showStory = Boolean(profile && (!routeSlug || profile.slug === routeSlug));

  return (
    <div className="relative min-h-screen bg-midnight font-display text-white">
      <SnowBackdrop />

      <header className="relative z-10 mx-auto flex w-full max-w-6xl items-center justify-between px-4 py-5 sm:px-6">
        <button onClick={goHome} className="flex items-center gap-2.5 text-left">
          <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-teal text-midnight">
            <Github className="h-6 w-6" />
          </span>
          <span>
            <span className="block text-lg font-bold leading-none">
              Commit<span className="text-teal">Wrapped</span> <span className="text-gold">2026</span>
            </span>
            <span className="mt-1 block font-mono text-[10px] uppercase tracking-[0.25em] text-mist">
              Developer Year in Review &amp; Roast
            </span>
          </span>
        </button>
        <div className="hidden items-center gap-2 sm:flex">
          <span className="flex items-center gap-1.5 rounded-full border border-teal/40 bg-teal/10 px-3 py-1.5 font-mono text-[11px] text-teal">
            <span className={`h-2 w-2 rounded-full ${generating ? 'animate-pulse-dot bg-gold' : 'bg-teal'}`} />
            <Bot className="h-3.5 w-3.5" /> Netlify AI Gateway
          </span>
          <span className="flex items-center gap-1.5 rounded-full border border-gold/40 bg-gold/10 px-3 py-1.5 font-mono text-[11px] text-gold">
            <Database className="h-3.5 w-3.5" />
            Netlify Database{wall ? (dbLive ? ' · live' : ' · local-memory') : ' · checking…'}
          </span>
        </div>
      </header>

      <main className="relative z-10">
        {/* ---------- shared link loading / error ---------- */}
        {routeSlug && loadingShared && !profile && (
          <div className="mx-auto max-w-xl px-4 py-24 text-center">
            <Loader2 className="mx-auto h-10 w-10 animate-spin text-teal" />
            <p className="mt-4 font-mono text-sm text-mist">Loading wrapped profile <span className="text-white">/w/{routeSlug}</span> from Netlify Database…</p>
          </div>
        )}
        {routeSlug && sharedError && !loadingShared && (
          <div className="mx-auto max-w-xl px-4 py-24 text-center">
            <p className="font-display text-2xl font-bold">This wrap could not be found</p>
            <p className="mt-2 text-mist">{sharedError}</p>
            <button onClick={goHome} className="mt-6 rounded-full bg-teal px-6 py-2.5 font-mono text-sm font-bold text-midnight hover:brightness-110">
              Wrap your own 2026
            </button>
          </div>
        )}

        {/* ---------- landing (hidden feel on shared view: hero collapses) ---------- */}
        {!routeSlug && (
          <>
            <section className="mx-auto max-w-3xl px-4 pb-4 pt-8 text-center sm:pt-12">
              <p className="font-mono text-xs uppercase tracking-[0.35em] text-gold">✦ Netlify Unwrapped · Track 2 · Year in Review ✦</p>
              <h1 className="mt-4 font-display text-5xl font-bold leading-[1.05] sm:text-6xl">
                Your 2026 in code,
                <br />
                <span className="text-teal">hyped</span> &amp; <span className="text-coral">roasted</span>.
              </h1>
              <p className="mx-auto mt-4 max-w-xl text-mist">
                Enter a GitHub username (or paste your private-repo wins) and Netlify AI Gateway will turn your year
                into a six-slide story — archetype, numbers, chronotype, 2027 prediction and all — saved permanently
                on Netlify Database.
              </p>
            </section>

            <section className="mx-auto w-full max-w-xl px-4">
              <form onSubmit={(e) => void handleSubmit(e)} className="rounded-3xl border border-white/10 bg-panel/90 p-5 shadow-[0_24px_60px_-20px_rgba(0,0,0,0.8)] backdrop-blur sm:p-6">
                <div className="grid grid-cols-2 gap-2 rounded-2xl bg-black/30 p-1.5">
                  <button
                    type="button"
                    onClick={() => setMode('github')}
                    className={`flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 font-mono text-sm font-bold transition ${mode === 'github' ? 'bg-teal text-midnight' : 'text-mist hover:text-white'}`}
                  >
                    <Github className="h-4 w-4" /> GitHub Username
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode('notes')}
                    className={`flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 font-mono text-sm font-bold transition ${mode === 'notes' ? 'bg-gold text-midnight' : 'text-mist hover:text-white'}`}
                  >
                    <NotebookPen className="h-4 w-4" /> Paste 2026 Wins
                  </button>
                </div>

                {mode === 'github' ? (
                  <div className="mt-5">
                    <label htmlFor="gh-user" className="font-mono text-[11px] uppercase tracking-widest text-mist">
                      GitHub username
                    </label>
                    <div className="mt-2 flex items-center gap-2 rounded-2xl border border-white/15 bg-black/30 px-4 focus-within:border-teal">
                      <span className="font-mono text-mist">github.com/</span>
                      <input
                        id="gh-user"
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        placeholder="your-username"
                        autoComplete="off"
                        className="w-full bg-transparent py-3.5 font-mono text-white outline-none placeholder:text-mist/50"
                      />
                    </div>
                    <p className="mt-3 font-mono text-[11px] text-mist">1-click try a public profile:</p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {QUICK_USERS.map((u) => (
                        <button
                          key={u}
                          type="button"
                          disabled={generating}
                          onClick={() => void handleQuick(u)}
                          className="rounded-full border border-white/15 bg-white/5 px-3.5 py-1.5 font-mono text-xs transition hover:border-teal hover:text-teal disabled:opacity-50"
                        >
                          @{u}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="mt-5 space-y-4">
                    <div>
                      <label htmlFor="display-name" className="font-mono text-[11px] uppercase tracking-widest text-mist">
                        Display name
                      </label>
                      <input
                        id="display-name"
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        placeholder="e.g. Ana from the platform team"
                        className="mt-2 w-full rounded-2xl border border-white/15 bg-black/30 px-4 py-3 font-mono text-white outline-none placeholder:text-mist/50 focus:border-gold"
                      />
                    </div>
                    <div>
                      <label htmlFor="notes" className="font-mono text-[11px] uppercase tracking-widest text-mist">
                        Your 2026 wins (private repos welcome)
                      </label>
                      <textarea
                        id="notes"
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        rows={5}
                        placeholder="Shipped the Go billing service, mostly at night. React dashboard hit 10k users. Killed a legacy PHP monolith on a Sunday. Learned Rust so-so…"
                        className="mt-2 w-full resize-y rounded-2xl border border-white/15 bg-black/30 px-4 py-3 text-sm leading-relaxed text-white outline-none placeholder:text-mist/50 focus:border-gold"
                      />
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={generating}
                  className="mt-6 flex w-full items-center justify-center gap-2 rounded-2xl bg-teal py-3.5 font-mono text-base font-bold text-midnight transition hover:brightness-110 disabled:opacity-60"
                >
                  {generating ? <Loader2 className="h-5 w-5 animate-spin" /> : <Sparkles className="h-5 w-5" />}
                  {generating ? 'Wrapping your year…' : mode === 'github' ? 'Wrap My GitHub 2026' : 'Wrap My 2026 Wins'}
                </button>

                {generating && (
                  <ol className="mt-5 space-y-2 font-mono text-xs">
                    {GEN_STEPS.map((s, i) => (
                      <li key={s} className={`flex items-center gap-2 ${i < stepIdx ? 'text-teal' : i === stepIdx ? 'text-white' : 'text-mist/50'}`}>
                        {i < stepIdx ? <Check className="h-3.5 w-3.5" /> : i === stepIdx ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <span className="h-3.5 w-3.5 rounded-full border border-white/20" />}
                        {s}
                      </li>
                    ))}
                  </ol>
                )}
                {error && (
                  <p className="mt-4 rounded-xl border border-coral/40 bg-coral/10 px-4 py-3 font-mono text-xs leading-relaxed text-coral">{error}</p>
                )}
                {notice && !generating && (
                  <p className="mt-4 rounded-xl border border-teal/40 bg-teal/10 px-4 py-3 font-mono text-xs leading-relaxed text-teal">{notice}</p>
                )}
              </form>

              <p className="mt-4 flex items-center justify-center gap-2 text-center font-mono text-[11px] text-mist">
                <Bot className="h-3.5 w-3.5 text-teal" /> via Netlify AI Gateway
                <span className="text-white/25">·</span>
                <Database className="h-3.5 w-3.5 text-gold" /> saved on Netlify Database
                <span className="text-white/25">·</span>
                <RotateCw className="h-3.5 w-3.5 text-coral" /> cached per username
              </p>
            </section>
          </>
        )}

        {/* ---------- story deck ---------- */}
        {showStory && profile && (
          <div ref={storyRef}>
            <StoryDeck profile={profile} onBackHome={goHome} onRegenerate={handleRegenerate} />
          </div>
        )}

        {/* ---------- global wall ---------- */}
        {!routeSlug && wall && (
          <section className="mx-auto w-full max-w-6xl px-4 pb-20 pt-10 sm:px-6">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <h2 className="flex items-center gap-2 font-display text-3xl font-bold">
                <Trophy className="h-7 w-7 text-gold" /> Global 2026 Developer Wall
              </h2>
              <p className="font-mono text-xs text-mist">
                Source: <span className="text-teal">{wall.dbSource === 'netlify-database' ? 'Netlify Database' : 'local-memory (dev)'}</span>
              </p>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-2xl border border-white/10 bg-panel/80 p-4">
                <div className="font-display text-3xl font-bold text-teal">{wall.totalWrapped}</div>
                <div className="mt-1 font-mono text-[11px] uppercase tracking-wider text-mist">Developers wrapped</div>
              </div>
              <div className="rounded-2xl border border-white/10 bg-panel/80 p-4">
                <div className="flex items-center gap-1.5 font-display text-3xl font-bold text-coral">
                  <Flame className="h-6 w-6" /> {wall.totalKudos}
                </div>
                <div className="mt-1 font-mono text-[11px] uppercase tracking-wider text-mist">Kudos sent</div>
              </div>
              <div className="rounded-2xl border border-white/10 bg-panel/80 p-4">
                <div className="font-display text-xl font-bold text-gold">
                  {wall.topLanguages[0] ? `${wall.topLanguages[0].name} ×${wall.topLanguages[0].count}` : '—'}
                </div>
                <div className="mt-1 font-mono text-[11px] uppercase tracking-wider text-mist">Top language</div>
              </div>
              <div className="rounded-2xl border border-white/10 bg-panel/80 p-4">
                <div className="truncate font-display text-xl font-bold text-white">
                  {wall.topArchetypes[0] ? `${wall.topArchetypes[0].emoji} ${wall.topArchetypes[0].title}` : '—'}
                </div>
                <div className="mt-1 font-mono text-[11px] uppercase tracking-wider text-mist">Top archetype</div>
              </div>
            </div>

            {(wall.topLanguages.length > 0 || wall.topArchetypes.length > 0) && (
              <div className="mt-3 flex flex-wrap gap-2">
                {wall.topLanguages.map((l) => (
                  <span key={l.name} className="rounded-full border border-teal/30 bg-teal/10 px-3 py-1 font-mono text-xs text-teal">
                    {l.name} · {l.count}
                  </span>
                ))}
                {wall.topArchetypes.map((a) => (
                  <span key={a.title} className="rounded-full border border-gold/30 bg-gold/10 px-3 py-1 font-mono text-xs text-gold">
                    {a.emoji} {a.title} · {a.count}
                  </span>
                ))}
              </div>
            )}

            {wall.recent.length === 0 ? (
              <p className="mt-8 rounded-3xl border border-dashed border-white/15 px-6 py-10 text-center text-mist">
                No wraps on the wall yet in this {wall.dbSource === 'netlify-database' ? 'database' : 'local preview'} — be the first developer of 2026 to get wrapped above.
              </p>
            ) : (
              <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {wall.recent.map((r) => (
                  <button
                    key={r.slug}
                    onClick={() => navigateToSlug(r.slug)}
                    className="group rounded-3xl border border-white/10 bg-panel/80 p-5 text-left backdrop-blur transition hover:border-teal/60 hover:bg-panel"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <span className="text-4xl">{r.archetypeEmoji}</span>
                      <span className="flex items-center gap-1 font-mono text-xs text-coral">
                        <Flame className="h-3.5 w-3.5" /> {r.kudosCount}
                      </span>
                    </div>
                    <p className="mt-3 font-display text-lg font-bold leading-snug group-hover:text-teal">{r.archetypeTitle}</p>
                    <p className="mt-1 font-mono text-xs text-mist">
                      {r.displayName}
                      {r.username ? ` · @${r.username}` : ''}
                    </p>
                    <div className="mt-3 flex items-center justify-between">
                      <span className="rounded-full bg-teal/15 px-2.5 py-1 font-mono text-[11px] text-teal">{r.topLanguage}</span>
                      <span className="flex items-center gap-1 font-mono text-[11px] text-mist">
                        <Star className="h-3 w-3 text-gold" /> {new Date(r.createdAt).toLocaleDateString()}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </section>
        )}
      </main>

      <footer className="relative z-10 border-t border-white/10 py-6">
        <p className="px-4 text-center font-mono text-[11px] leading-relaxed text-mist">
          CommitWrapped 2026 · Netlify AI Gateway (<span className="text-teal">new OpenAI()</span>, zero hardcoded keys) ·
          Netlify Database (<span className="text-gold">@netlify/database</span>) · Built for Netlify Unwrapped Track 2
        </p>
      </footer>
    </div>
  );
}
