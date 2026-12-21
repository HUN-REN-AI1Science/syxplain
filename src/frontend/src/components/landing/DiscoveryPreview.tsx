/**
 * DiscoveryPreview Component
 * Hero visual for the landing page: a mock discovery run that replays the
 * real product loop (agent feed, leaderboard, noise ceiling, recommendation,
 * coherence verdict, predicted-vs-measured curve). Pure CSS and state, no
 * dependencies. Static final state for prefers-reduced-motion, paused when
 * off screen.
 */

import React, { useEffect, useRef, useState } from 'react';
import { Check } from 'lucide-react';
import syxplainLogo from '@assets/syxplain_logo.png';

interface FeedStep {
  icon: string;
  text: string;
  tone: 'default' | 'warning' | 'success';
}

const FEED: FeedStep[] = [
  {
    icon: 'pi pi-search',
    text: 'Profiling features: correlations, mutual information, SHAP',
    tone: 'default',
  },
  {
    icon: 'pi pi-chart-line',
    text: 'Noise ceiling estimated: random-forest R2 = 0.94',
    tone: 'default',
  },
  {
    icon: 'pi pi-calculator',
    text: 'Fitting proposed candidate y = a*exp(-k*x) + c',
    tone: 'default',
  },
  {
    icon: 'pi pi-exclamation-triangle',
    text: 'Candidate falls short: curve shape wrong for small x',
    tone: 'warning',
  },
  {
    icon: 'pi pi-compass',
    text: 'Targeted symbolic search launched: exp, sin, log',
    tone: 'default',
  },
  {
    icon: 'pi pi-check-circle',
    text: 'Recommendation chosen by code: 5-fold cross-validation, one-SE rule',
    tone: 'success',
  },
];

interface Candidate {
  eq: string;
  r2: number;
  appears: number;
  recommended?: boolean;
}

const CANDIDATES: Candidate[] = [
  { eq: 'y = a*x + b', r2: 0.61, appears: 1 },
  { eq: 'y = a*exp(-k*x) + c', r2: 0.72, appears: 2 },
  { eq: 'y = a*sin(w*x + p) + c', r2: 0.83, appears: 4 },
  { eq: 'y = a*log(x + d) + c', r2: 0.93, appears: 5, recommended: true },
];

const CEILING = 0.94;

/** Tone classes for the agent feed rows, keyed by feed tone */
const FEED_TONES: Record<FeedStep['tone'], { row: string; icon: string }> = {
  default: { row: 'text-secondary', icon: 'landing-feed-icon' },
  warning: { row: 'text-amber-800', icon: 'text-amber-600' },
  success: { row: 'text-green-800', icon: 'text-green-600' },
};

/** Map an R2 in [0.5, 1] onto a bar percentage for visual contrast */
function barPct(r2: number): number {
  return Math.round(((r2 - 0.5) / 0.5) * 100);
}

const VERDICT_CHECKS = [
  'Noise ceiling',
  'Holdout',
  'SHAP',
  'Known laws',
  'Parameters',
  'Agent verdict',
];

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

const DiscoveryPreview: React.FC = () => {
  const [reduced] = useState(() => prefersReducedMotion());

  const wrapRef = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(true);
  const [step, setStep] = useState(reduced ? FEED.length - 1 : 0);
  const [cycle, setCycle] = useState(0);
  const [tick, setTick] = useState(0);

  const isFinal = step === FEED.length - 1;

  useEffect(() => {
    const el = wrapRef.current;
    if (!el || reduced) return;
    const io = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), {
      threshold: 0.15,
    });
    io.observe(el);
    return () => io.disconnect();
  }, [reduced]);

  // Step through the scripted run, then loop after a beat on the final state
  useEffect(() => {
    if (reduced || !inView || document.hidden) return;
    const last = step === FEED.length - 1;
    const timer = setTimeout(
      () => {
        if (!last) setStep(step + 1);
        else {
          setCycle((c) => c + 1);
          setStep(0);
          setTick(0);
        }
      },
      last ? 4200 : 1900
    );
    return () => clearTimeout(timer);
  }, [step, inView, reduced, cycle]);

  // Elapsed clock in the panel header
  useEffect(() => {
    if (reduced || !inView || document.hidden) return;
    const timer = setInterval(() => setTick((v) => v + 1), 1000);
    return () => clearInterval(timer);
  }, [inView, reduced]);

  const seconds = reduced ? 251 : tick % 600;
  const clock = `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(
    seconds % 60
  ).padStart(2, '0')}`;

  return (
    <div ref={wrapRef} className="relative" aria-hidden="true">
      {/* Soft brand glow behind the panel */}
      <div className="absolute -inset-6 -z-0 rounded-[2.5rem] bg-[radial-gradient(60%_60%_at_50%_40%,rgba(0,82,204,0.14),transparent_70%)] pointer-events-none" />

      <div className="landing-float relative z-10 rounded-2xl border border-[var(--color-border)] bg-surface shadow-xl overflow-hidden">
        {/* Panel header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--color-border)]">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-6 h-6 rounded-full bg-brand-500 flex-shrink-0 flex items-center justify-center overflow-hidden">
              <img src={syxplainLogo} alt="" className="w-4 h-4 object-contain" />
            </div>
            <span className="text-sm font-semibold text-primary truncate">Discovery run</span>
            <span className="font-mono text-xs text-muted hidden sm:inline">#8f3c1d</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="relative flex w-2 h-2 flex-shrink-0">
              {!reduced && (
                <span className="landing-live-ping absolute inline-flex h-full w-full rounded-full bg-green-500" />
              )}
              <span className="relative inline-flex w-2 h-2 rounded-full bg-green-500" />
            </span>
            <span className="text-xs font-medium text-secondary">live</span>
            <span className="font-mono text-xs text-muted tabular-nums">{clock}</span>
          </div>
        </div>

        {/* Panel body */}
        <div className="p-4 grid grid-cols-1 sm:grid-cols-5 gap-4">
          {/* Agent activity feed */}
          <div className="sm:col-span-3 min-w-0">
            <div className="text-xs font-semibold text-muted uppercase tracking-wide mb-2">
              Agent activity
            </div>
            <ul className="space-y-1.5">
              {FEED.slice(0, step + 1).map((row, i) => {
                const tone = FEED_TONES[row.tone];
                return (
                  <li
                    key={`${cycle}-${i}`}
                    className={`agent-feed-row-enter flex items-start gap-2 rounded-lg px-2 py-1.5 text-xs leading-relaxed ${tone.row}`}
                  >
                    <i className={`${row.icon} mt-0.5 flex-shrink-0 ${tone.icon}`} />
                    <span className={row.icon.includes('calculator') ? 'font-mono' : ''}>
                      {row.text}
                    </span>
                  </li>
                );
              })}
            </ul>
            {!isFinal && (
              <div className="flex items-center gap-1.5 px-2 pt-2 text-xs text-muted">
                <span className="landing-feed-icon">
                  <i className="pi pi-chevron-right landing-blink" />
                </span>
                <span>agent is working</span>
              </div>
            )}
          </div>

          {/* Live leaderboard */}
          <div className="sm:col-span-2 min-w-0">
            <div className="flex items-center justify-between mb-2">
              <div className="text-xs font-semibold text-muted uppercase tracking-wide">
                Leaderboard
              </div>
              <div className="relative w-24 h-1.5 rounded-full bg-surface-alt">
                <span
                  className="absolute top-1/2 -translate-y-1/2 w-px h-3 border-l border-dashed border-[var(--color-border-hover)]"
                  style={{ left: `${barPct(CEILING)}%` }}
                />
              </div>
            </div>
            <ul className="space-y-2.5">
              {CANDIDATES.map((c, i) => {
                const shown = step >= c.appears;
                return (
                  <li
                    key={`${cycle}-lb-${i}`}
                    className={`transition-all duration-slow ease-default ${
                      shown ? 'opacity-100' : 'opacity-0'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <code
                        className={`font-mono text-[11px] truncate ${
                          c.recommended && shown ? 'landing-accent font-semibold' : 'text-secondary'
                        }`}
                      >
                        {c.eq}
                      </code>
                      <span className="font-mono text-[11px] text-muted tabular-nums flex-shrink-0">
                        R2 {c.r2.toFixed(2)}
                      </span>
                    </div>
                    <div className="relative h-1.5 rounded-full bg-surface-alt overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-slower ease-spring ${
                          c.recommended ? 'landing-bar-lead' : 'landing-bar'
                        }`}
                        style={{ width: shown ? `${barPct(c.r2)}%` : '0%' }}
                      />
                      <span
                        className="absolute top-[-3px] w-px h-[calc(100%+6px)] bg-[var(--color-border-hover)]"
                        style={{ left: `${barPct(CEILING)}%` }}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
            <div className="mt-2 flex items-center gap-1.5 text-[10px] text-muted">
              <span className="w-3 border-l border-dashed border-[var(--color-border-hover)] inline-block h-2" />
              <span>noise ceiling R2 {CEILING.toFixed(2)}</span>
            </div>
          </div>
        </div>

        {/* Verdict strip and predicted-vs-measured, revealed at the final step */}
        <div
          className={`border-t border-[var(--color-border)] px-4 py-3 ${isFinal ? '' : 'hidden'}`}
        >
          {isFinal && (
            <div
              key={`${cycle}-verdict`}
              className="landing-verdict-pop flex flex-wrap items-center justify-between gap-3"
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="landing-tag-ok px-2 py-0.5 rounded-full text-[11px] font-semibold">
                  Coherent
                </span>
                {VERDICT_CHECKS.map((check) => (
                  <span
                    key={check}
                    className="inline-flex items-center gap-1 text-[11px] text-secondary"
                  >
                    <Check className="w-3 h-3 landing-check" strokeWidth={3} />
                    {check}
                  </span>
                ))}
              </div>
              {/* Predicted vs measured mini plot; the curve draws itself */}
              <svg
                viewBox="0 0 160 64"
                className="w-36 h-14 flex-shrink-0"
                role="img"
                aria-label="Predicted versus measured values"
              >
                <line x1="12" y1="54" x2="152" y2="54" stroke="var(--color-border)" />
                <line x1="12" y1="54" x2="12" y2="8" stroke="var(--color-border)" />
                {[
                  [26, 46],
                  [44, 40],
                  [60, 30],
                  [78, 26],
                  [94, 22],
                  [112, 17],
                  [128, 13],
                  [144, 9],
                ].map(([x, y], i) => (
                  <circle
                    key={i}
                    cx={x}
                    cy={y + (i % 2 === 0 ? 2 : -1)}
                    r="2"
                    fill="var(--color-text-muted)"
                    opacity="0.9"
                  />
                ))}
                <path
                  d="M16 50 C 48 44, 66 26, 92 22 S 132 12, 150 8"
                  fill="none"
                  stroke="var(--color-link)"
                  strokeWidth="2"
                  strokeLinecap="round"
                  className="landing-draw"
                  style={{ ['--draw-length' as string]: '230' }}
                />
              </svg>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default DiscoveryPreview;
