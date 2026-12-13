import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Bot,
  CalendarRange,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Database,
  Download,
  Flame,
  Gift,
  Moon,
  Music,
  RefreshCw,
  Rocket,
  Sparkles,
  Star,
  Sun,
  TreePine,
  Trophy,
} from 'lucide-react';
import type { KudosCounts, Reaction, WrappedProfile } from '../lib/types';
import { sendKudos } from '../lib/api';

const LANG_COLORS: Record<string, string> = {
  Go: '#00ADD8',
  TypeScript: '#4F8FE8',
  JavaScript: '#F1E05A',
  Python: '#FFD43B',
  PHP: '#9B8FE0',
  Rust: '#E89B6A',
  Java: '#FF8A3D',
  Swift: '#FF6B6B',
  Ruby: '#FF5C5C',
  Kotlin: '#A97BFF',
  'C#': '#B07FE8',
};

function langColor(name: string) {
  return LANG_COLORS[name] || '#00C7B7';
}

function ChronotypeIcon({ kind }: { kind: string }) {
  if (kind === 'Night Owl') return <Moon className="h-10 w-10 text-teal" />;
  if (kind === 'Early Bird') return <Sun className="h-10 w-10 text-gold" />;
  if (kind === 'Weekend Shipper') return <Rocket className="h-10 w-10 text-coral" />;
  return <CalendarRange className="h-10 w-10 text-teal" />;
}

function LanguageDonut({ profile }: { profile: WrappedProfile }) {
  const langs = profile.languages.slice(0, 5);
  const total = langs.reduce((s, l) => s + l.pct, 0) || 100;
  const R = 64;
  const C = 2 * Math.PI * R;
  let offset = 0;
  return (
    <div className="flex flex-col items-center gap-5 sm:flex-row sm:gap-8">
      <svg width="168" height="168" viewBox="0 0 168 168" className="shrink-0 -rotate-90">
        <circle cx="84" cy="84" r={R} fill="none" stroke="#131B2E" strokeWidth="22" />
        {langs.map((l) => {
          const frac = l.pct / total;
          const dash = frac * C;
          const el = (
            <circle
              key={l.name}
              cx="84"
              cy="84"
              r={R}
              fill="none"
              stroke={langColor(l.name)}
              strokeWidth="22"
              strokeDasharray={`${Math.max(dash - 3, 0)} ${C - dash + 3}`}
              strokeDashoffset={-offset}
            />
          );
          offset += dash;
          return el;
        })}
      </svg>
      <ul className="w-full space-y-2">
        {langs.map((l) => (
          <li key={l.name} className="flex items-center justify-between gap-3 font-mono text-sm">
            <span className="flex items-center gap-2">
              <span className="inline-block h-3 w-3 rounded-sm" style={{ background: langColor(l.name) }} />
              {l.name}
            </span>
            <span className="text-mist">{l.pct}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, maxW: number, lh: number) {
  const words = text.split(/\s+/);
  let line = '';
  let yy = y;
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxW && line) {
      ctx.fillText(line, x, yy);
      yy += lh;
      line = w;
    } else {
      line = test;
    }
  }
  if (line) ctx.fillText(line, x, yy);
  return yy + lh;
}

async function downloadPngCard(profile: WrappedProfile) {
  const canvas = document.createElement('canvas');
  canvas.width = 1200;
  canvas.height = 630;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.fillStyle = '#070A12';
  ctx.fillRect(0, 0, 1200, 630);
  ctx.strokeStyle = '#00C7B7';
  ctx.lineWidth = 6;
  ctx.strokeRect(24, 24, 1152, 582);
  ctx.fillStyle = 'rgba(0,199,183,0.16)';
  ctx.beginPath();
  ctx.arc(1050, 90, 180, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#F5C451';
  ctx.font = '700 30px "Space Grotesk", sans-serif';
  ctx.fillText('COMMITWRAPPED 2026', 72, 96);
  ctx.font = '110px serif';
  ctx.fillText(profile.archetypeEmoji, 72, 230);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 58px "Space Grotesk", sans-serif';
  wrapText(ctx, profile.archetypeTitle, 220, 205, 900, 64);
  ctx.fillStyle = '#00C7B7';
  ctx.font = '600 34px "JetBrains Mono", monospace';
  ctx.fillText(`${profile.displayName}${profile.username ? ` (@${profile.username})` : ''}`, 72, 300);
  ctx.fillStyle = '#C8D2E4';
  ctx.font = '400 32px "Space Grotesk", sans-serif';
  wrapText(ctx, profile.archetypeTagline, 72, 352, 1020, 42);
  ctx.fillStyle = '#F5C451';
  ctx.font = '700 30px "JetBrains Mono", monospace';
  ctx.fillText(
    `${profile.totalStars.toLocaleString()} stars  ·  ${profile.activeRepos} active repos  ·  ${profile.topLanguage}  ·  ${profile.chronotype}`,
    72,
    500,
  );
  ctx.fillStyle = '#8A96AD';
  ctx.font = '400 26px "JetBrains Mono", monospace';
  ctx.fillText('Your developer year in review — CommitWrapped 2026', 72, 556);
  const a = document.createElement('a');
  a.download = `commitwrapped-${profile.slug}.png`;
  a.href = canvas.toDataURL('image/png');
  a.click();
}

const REACTION_DEFS: { key: Reaction; emoji: string; label: string; icon: React.ReactNode }[] = [
  { key: 'fire', emoji: '🔥', label: 'Fire', icon: <Flame className="h-4 w-4" /> },
  { key: 'rocket', emoji: '🚀', label: 'Rocket', icon: <Rocket className="h-4 w-4" /> },
  { key: 'tree', emoji: '🎄', label: 'Tree', icon: <TreePine className="h-4 w-4" /> },
  { key: 'skull', emoji: '💀', label: 'Skull', icon: <Sparkles className="h-4 w-4" /> },
];

interface Props {
  profile: WrappedProfile;
  onBackHome?: () => void;
  onRegenerate?: (profile: WrappedProfile) => Promise<WrappedProfile | null>;
}

export default function StoryDeck({ profile, onBackHome, onRegenerate }: Props) {
  const [slide, setSlide] = useState(0);
  const [tone, setTone] = useState<'hype' | 'roast'>('hype');
  const [kudos, setKudos] = useState<KudosCounts>(profile.kudos || { fire: 0, rocket: 0, tree: 0, skull: 0 });
  const [kudosBusy, setKudosBusy] = useState<Reaction | null>(null);
  const [copied, setCopied] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    setSlide(0);
    setTone('hype');
    setKudos(profile.kudos || { fire: 0, rocket: 0, tree: 0, skull: 0 });
    setNotice(null);
  }, [profile.slug, profile.kudos]);

  const totalSlides = 6;
  const go = useCallback(
    (d: number) => setSlide((s) => Math.min(totalSlides - 1, Math.max(0, s + d))),
    [],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.key === 'ArrowRight' || e.key === ' ') { e.preventDefault(); go(1); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [go]);

  const kudosTotal = useMemo(() => Object.values(kudos).reduce((a, b) => a + b, 0), [kudos]);
  const shareUrl = `${window.location.origin}/w/${profile.slug}`;

  async function handleKudos(reaction: Reaction) {
    if (kudosBusy) return;
    setKudosBusy(reaction);
    try {
      const counts = await sendKudos(profile.slug, reaction);
      setKudos(counts);
      setNotice('Kudos saved to Netlify Database (or local-memory in dev).');
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Could not save kudos.');
    } finally {
      setKudosBusy(null);
    }
  }

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(shareUrl);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = shareUrl;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  }

  async function handleRegenerate() {
    if (!onRegenerate || regenerating) return;
    setRegenerating(true);
    setNotice(null);
    try {
      const next = await onRegenerate(profile);
      if (next) setNotice('Fresh roast generated — new permanent link below.');
    } catch (err) {
      setNotice(err instanceof Error ? `Regenerate failed: ${err.message}` : 'Regenerate failed.');
    } finally {
      setRegenerating(false);
    }
  }

  return (
    <section className="relative z-10 mx-auto w-full max-w-3xl px-4 pb-16 pt-6">
      {/* progress bars */}
      <div className="mb-4 flex items-center gap-2">
        {onBackHome && (
          <button
            onClick={onBackHome}
            className="mr-1 flex items-center gap-1 rounded-full border border-white/15 bg-white/5 px-3 py-1.5 font-mono text-xs text-mist transition hover:border-teal hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Home
          </button>
        )}
        <div className="flex flex-1 gap-1.5">
          {Array.from({ length: totalSlides }).map((_, i) => (
            <button
              key={i}
              aria-label={`Go to slide ${i + 1}`}
              onClick={() => setSlide(i)}
              className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/12"
            >
              <span
                className="block h-full rounded-full bg-teal transition-all duration-300"
                style={{ width: i <= slide ? '100%' : '0%' }}
              />
            </button>
          ))}
        </div>
        <span className="font-mono text-xs text-mist">
          {slide + 1}/{totalSlides}
        </span>
      </div>

      <div className="relative overflow-hidden rounded-3xl border border-white/10 bg-panel/90 shadow-[0_30px_80px_-20px_rgba(0,199,183,0.25)] backdrop-blur">
        {/* click zones */}
        <button aria-label="Previous slide" onClick={() => go(-1)} className="absolute inset-y-0 left-0 z-0 w-1/4 cursor-w-resize md:w-1/6" />
        <button aria-label="Next slide" onClick={() => go(1)} className="absolute inset-y-0 right-0 z-0 w-1/4 cursor-e-resize md:w-1/6" />

        <div key={`${profile.slug}-${slide}`} className="story-scroll animate-pop relative z-10 max-h-[78vh] min-h-[480px] overflow-y-auto px-6 py-10 sm:px-12">
          {slide === 0 && (
            <div className="text-center">
              <p className="font-mono text-xs uppercase tracking-[0.3em] text-teal">Your 2026 Developer Wrapped</p>
              <div className="my-6 text-8xl">{profile.archetypeEmoji}</div>
              <h2 className="font-display text-4xl font-bold leading-tight sm:text-5xl">{profile.archetypeTitle}</h2>
              <p className="mt-3 text-lg text-mist">{profile.archetypeTagline}</p>
              <p className="mt-2 font-mono text-sm text-gold">
                {profile.displayName}
                {profile.username ? ` · @${profile.username}` : ''}
              </p>

              <div className="mx-auto mt-8 inline-flex rounded-full border border-white/15 bg-black/30 p-1">
                {(['hype', 'roast'] as const).map((t) => (
                  <button
                    key={t}
                    onClick={() => setTone(t)}
                    className={`rounded-full px-5 py-2 font-mono text-sm font-bold capitalize transition ${
                      tone === t ? (t === 'hype' ? 'bg-teal text-midnight' : 'bg-coral text-midnight') : 'text-mist hover:text-white'
                    }`}
                  >
                    {t === 'hype' ? '✨ Hype' : '🔥 Roast'}
                  </button>
                ))}
              </div>
              <p className="mx-auto mt-6 max-w-xl text-left leading-relaxed text-white/90 sm:text-lg">
                {tone === 'hype' ? profile.hypeSummary : profile.roastSummary}
              </p>
              <div className="mt-8 flex flex-wrap items-center justify-center gap-2 font-mono text-[11px]">
                <span className="flex items-center gap-1 rounded-full border border-teal/40 bg-teal/10 px-3 py-1 text-teal">
                  <Bot className="h-3.5 w-3.5" /> AI: {profile.aiSource === 'netlify-ai-gateway' ? 'Netlify AI Gateway' : 'local fallback'}
                </span>
                <span className="flex items-center gap-1 rounded-full border border-gold/40 bg-gold/10 px-3 py-1 text-gold">
                  <Database className="h-3.5 w-3.5" /> DB: {profile.dbSource === 'netlify-database' ? 'Netlify Database' : 'local-memory'}
                </span>
              </div>
            </div>
          )}

          {slide === 1 && (
            <div>
              <p className="font-mono text-xs uppercase tracking-[0.3em] text-teal">Slide 2 · The Numbers</p>
              <h3 className="mt-2 font-display text-3xl font-bold sm:text-4xl">2026, by the numbers</h3>
              <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-4">
                {[
                  { label: 'Active repos', value: String(profile.activeRepos) },
                  { label: 'Total stars', value: profile.totalStars.toLocaleString() },
                  { label: 'Public repos', value: String(profile.repoCount) },
                  { label: 'Events sampled', value: String(profile.eventsCount || 0) },
                ].map((s) => (
                  <div key={s.label} className="rounded-2xl border border-white/10 bg-black/25 p-4 text-center">
                    <div className="font-display text-3xl font-bold text-gold">{s.value}</div>
                    <div className="mt-1 font-mono text-[11px] uppercase tracking-wider text-mist">{s.label}</div>
                  </div>
                ))}
              </div>
              <div className="mt-8 rounded-2xl border border-white/10 bg-black/25 p-6">
                <LanguageDonut profile={profile} />
              </div>
              <p className="mt-4 font-mono text-xs text-mist">
                Top language: <span className="text-teal">{profile.topLanguage}</span>
                {typeof profile.followers === 'number' && profile.mode === 'github' ? ` · ${profile.followers} followers` : ''}
              </p>
            </div>
          )}

          {slide === 2 && (
            <div>
              <p className="font-mono text-xs uppercase tracking-[0.3em] text-teal">Slide 3 · Shipped &amp; Starred</p>
              <h3 className="mt-2 flex items-center gap-2 font-display text-3xl font-bold sm:text-4xl">
                <Trophy className="h-8 w-8 text-gold" /> Top projects &amp; highlights
              </h3>
              <ul className="mt-6 space-y-3">
                {profile.topRepos.slice(0, 4).map((r) => (
                  <li key={r.name} className="rounded-2xl border border-white/10 bg-black/25 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono font-bold text-teal">{r.name}</span>
                      <span className="flex items-center gap-3 font-mono text-xs text-mist">
                        <span className="flex items-center gap-1"><Star className="h-3.5 w-3.5 text-gold" />{r.stars}</span>
                        <span className="rounded-full px-2 py-0.5" style={{ background: `${langColor(r.language)}26`, color: langColor(r.language) }}>{r.language}</span>
                      </span>
                    </div>
                    <p className="mt-1 text-sm text-white/85">{r.description}</p>
                  </li>
                ))}
              </ul>
              {profile.slides?.[0] && (
                <blockquote className="mt-6 rounded-2xl border-l-4 border-gold bg-gold/10 p-4">
                  <p className="font-mono text-[11px] uppercase tracking-widest text-gold">{profile.slides[0].kicker}</p>
                  <p className="mt-1 font-display text-xl font-bold">{profile.slides[0].headline}</p>
                  <p className="mt-1 text-sm text-mist">{profile.slides[0].body}</p>
                </blockquote>
              )}
            </div>
          )}

          {slide === 3 && (
            <div>
              <p className="font-mono text-xs uppercase tracking-[0.3em] text-teal">Slide 4 · Chronotype &amp; Soundtrack</p>
              <div className="mt-6 flex items-center gap-4">
                <ChronotypeIcon kind={profile.chronotype} />
                <h3 className="font-display text-3xl font-bold sm:text-4xl">{profile.chronotype}</h3>
              </div>
              <p className="mt-4 leading-relaxed text-white/90">{profile.chronotypeDetail}</p>
              <div className="mt-6 space-y-3">
                <div className="flex gap-3 rounded-2xl border border-white/10 bg-black/25 p-4">
                  <Music className="mt-0.5 h-5 w-5 shrink-0 text-coral" />
                  <div>
                    <p className="font-mono text-[11px] uppercase tracking-widest text-mist">Soundtrack vibe</p>
                    <p className="mt-1">{profile.soundtrackVibe}</p>
                  </div>
                </div>
                <div className="flex gap-3 rounded-2xl border border-white/10 bg-black/25 p-4">
                  <Sparkles className="mt-0.5 h-5 w-5 shrink-0 text-gold" />
                  <div>
                    <p className="font-mono text-[11px] uppercase tracking-widest text-mist">Signature trait</p>
                    <p className="mt-1">{profile.signatureTrait}</p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {slide === 4 && (
            <div>
              <p className="font-mono text-xs uppercase tracking-[0.3em] text-teal">Slide 5 · 2027 Loading…</p>
              <h3 className="mt-2 flex items-center gap-2 font-display text-3xl font-bold sm:text-4xl">
                <Rocket className="h-8 w-8 text-teal" /> Prediction &amp; gift
              </h3>
              <div className="mt-6 space-y-3">
                <div className="rounded-2xl border border-teal/30 bg-teal/10 p-5">
                  <p className="font-mono text-[11px] uppercase tracking-widest text-teal">2027 prediction</p>
                  <p className="mt-2 text-lg leading-relaxed">{profile.prediction2027}</p>
                </div>
                <div className="flex gap-3 rounded-2xl border border-gold/30 bg-gold/10 p-5">
                  <Gift className="mt-1 h-6 w-6 shrink-0 text-gold" />
                  <div>
                    <p className="font-mono text-[11px] uppercase tracking-widest text-gold">Holiday gift</p>
                    <p className="mt-1">{profile.holidayGift}</p>
                  </div>
                </div>
                <div className="rounded-2xl border border-white/10 bg-black/25 p-5">
                  <p className="font-mono text-[11px] uppercase tracking-widest text-mist">Top moment of 2026</p>
                  <p className="mt-2 leading-relaxed text-white/90">{profile.topMoment2026}</p>
                </div>
              </div>
              {profile.slides?.[2] && <p className="mt-4 font-mono text-xs text-mist">{profile.slides[2].headline} — {profile.slides[2].statValue}</p>}
            </div>
          )}

          {slide === 5 && (
            <div className="text-center">
              <p className="font-mono text-xs uppercase tracking-[0.3em] text-teal">Slide 6 · Share the wrap</p>
              <div className="mx-auto mt-6 max-w-md rounded-3xl border-2 border-teal bg-black/40 p-6 text-left">
                <p className="font-mono text-[11px] tracking-[0.25em] text-gold">COMMITWRAPPED 2026</p>
                <p className="mt-2 text-4xl">{profile.archetypeEmoji}</p>
                <p className="mt-1 font-display text-2xl font-bold leading-tight">{profile.archetypeTitle}</p>
                <p className="font-mono text-sm text-teal">
                  {profile.displayName}
                  {profile.username ? ` (@${profile.username})` : ''}
                </p>
                <p className="mt-2 text-sm text-mist">{profile.archetypeTagline}</p>
                <p className="mt-3 font-mono text-xs text-gold">
                  ★ {profile.totalStars.toLocaleString()} · {profile.activeRepos} repos · {profile.topLanguage} · {profile.chronotype}
                </p>
              </div>

              <div className="relative z-20 mx-auto mt-6 flex max-w-lg flex-wrap items-center justify-center gap-2">
                <button onClick={() => void downloadPngCard(profile)} className="flex items-center gap-2 rounded-full bg-teal px-5 py-2.5 font-mono text-sm font-bold text-midnight transition hover:brightness-110">
                  <Download className="h-4 w-4" /> Download PNG Card
                </button>
                <button onClick={() => void handleCopy()} className="flex items-center gap-2 rounded-full border border-white/20 bg-white/5 px-5 py-2.5 font-mono text-sm transition hover:border-teal">
                  {copied ? <Check className="h-4 w-4 text-teal" /> : <Copy className="h-4 w-4" />}
                  {copied ? 'Copied!' : 'Copy Permanent Link'}
                </button>
                {onRegenerate && (
                  <button onClick={() => void handleRegenerate()} disabled={regenerating} className="flex items-center gap-2 rounded-full border border-coral/50 bg-coral/10 px-5 py-2.5 font-mono text-sm text-coral transition hover:bg-coral/20 disabled:opacity-50">
                    <RefreshCw className={`h-4 w-4 ${regenerating ? 'animate-spin' : ''}`} />
                    {regenerating ? 'Regenerating…' : 'Regenerate Roast'}
                  </button>
                )}
              </div>
              <p className="mx-auto mt-3 max-w-md truncate rounded-lg bg-black/30 px-3 py-2 font-mono text-xs text-mist">{shareUrl}</p>
              {notice && <p className="mt-3 font-mono text-xs text-teal">{notice}</p>}

              <div className="relative z-20 mx-auto mt-8 max-w-lg">
                <p className="font-mono text-[11px] uppercase tracking-widest text-mist">
                  Send kudos · persisted in Netlify Database · total {kudosTotal}
                </p>
                <div className="mt-3 grid grid-cols-4 gap-2">
                  {REACTION_DEFS.map((r) => (
                    <button
                      key={r.key}
                      onClick={() => void handleKudos(r.key)}
                      disabled={kudosBusy !== null}
                      className="rounded-2xl border border-white/12 bg-black/30 px-2 py-3 transition hover:border-teal hover:bg-teal/10 disabled:opacity-50"
                    >
                      <span className="block text-2xl">{r.emoji}</span>
                      <span className="mt-1 flex items-center justify-center gap-1 font-mono text-xs text-mist">
                        {r.icon} {kudosBusy === r.key ? '…' : kudos[r.key]}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* prev / next + dots */}
      <div className="mt-4 flex items-center justify-between">
        <button
          onClick={() => go(-1)}
          disabled={slide === 0}
          className="flex items-center gap-1 rounded-full border border-white/15 bg-white/5 px-4 py-2 font-mono text-sm transition hover:border-teal disabled:opacity-35"
        >
          <ChevronLeft className="h-4 w-4" /> Prev
        </button>
        <div className="flex gap-1.5">
          {Array.from({ length: totalSlides }).map((_, i) => (
            <button
              key={i}
              aria-label={`Slide ${i + 1}`}
              onClick={() => setSlide(i)}
              className={`h-2 rounded-full transition-all ${i === slide ? 'w-6 bg-teal' : 'w-2 bg-white/25 hover:bg-white/50'}`}
            />
          ))}
        </div>
        <button
          onClick={() => go(1)}
          disabled={slide === totalSlides - 1}
          className="flex items-center gap-1 rounded-full bg-teal px-4 py-2 font-mono text-sm font-bold text-midnight transition hover:brightness-110 disabled:opacity-35"
        >
          Next <ChevronRight className="h-4 w-4" />
        </button>
      </div>
      <p className="mt-2 text-center font-mono text-[11px] text-mist">Use ← → keys or tap the sides · {profile.slug}</p>
    </section>
  );
}
