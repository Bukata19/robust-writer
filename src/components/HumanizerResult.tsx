import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { diffWords } from 'diff';

export interface HumanizerVariation {
  label: string;
  text: string;
}

export interface HumanizerResponse {
  humanizedText: string;
  variations?: HumanizerVariation[];
  chunked?: boolean;
  modelUsed?: string;
  usedFallback?: boolean;
  summary?: HumanizerSummary;
}

export interface HumanizerSummary {
  aiPhrasesRemoved: number;
  entitiesLocked: number;
  entitiesPreserved: number;
}

export type HumanizerStyle = 'normal' | 'structured';
export const STYLE_OPTIONS: { key: HumanizerStyle; label: string; help: string }[] = [
  { key: 'normal', label: 'Normal', help: 'Natural, readable tone' },
  { key: 'structured', label: 'Clear & Structured', help: 'Measured, formal academic tone' },
];

/** Style pill picker shared by the Tools tab and the Editor sidebar. */
export const StylePicker: React.FC<{ value: HumanizerStyle; onChange: (s: HumanizerStyle) => void }> = ({ value, onChange }) => (
  <div className="grid grid-cols-2 gap-1.5" role="radiogroup" aria-label="Writing style">
    {STYLE_OPTIONS.map(({ key, label, help }) => (
      <button
        key={key}
        type="button"
        role="radio"
        aria-checked={value === key}
        title={help}
        onClick={() => onChange(key)}
        className={`focus-ring rounded-md px-2 py-2 text-xs font-medium transition-all ${
          value === key
            ? 'bg-primary text-primary-foreground shadow-sm'
            : 'bg-secondary/60 border border-border text-muted-foreground hover:text-foreground'
        }`}
      >
        {label}
      </button>
    ))}
  </div>
);

/** Small "AI can make mistakes" notice shown under the Humanizer. */
export const AiDisclaimer: React.FC = () => (
  <p className="text-[11px] leading-relaxed text-muted-foreground/80">
    RobAssister is AI and can make mistakes. Check facts, citations and meaning before you submit, and follow your school's rules on AI use.
  </p>
);

/** "What was polished" line + which model handled the request. */
export const PolishSummary: React.FC<{ summary?: HumanizerSummary; modelUsed?: string; usedFallback?: boolean }> = ({ summary, modelUsed, usedFallback }) => {
  if (!summary && !modelUsed) return null;
  const bits: string[] = [];
  if (summary) {
    if (summary.aiPhrasesRemoved > 0) bits.push(`${summary.aiPhrasesRemoved} AI-sounding phrase${summary.aiPhrasesRemoved === 1 ? '' : 's'} removed`);
    if (summary.entitiesLocked > 0) bits.push(`${summary.entitiesPreserved}/${summary.entitiesLocked} citations, numbers & quotes kept exact`);
    if (bits.length === 0) bits.push('Phrasing and rhythm polished');
  }
  return (
    <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
      {bits.map((b) => (
        <span key={b} className="rounded-full border border-primary/30 bg-primary/10 px-2 py-0.5 text-primary">{b}</span>
      ))}
      {modelUsed && (
        <span className="rounded-full border border-border bg-secondary/60 px-2 py-0.5 text-muted-foreground" title="Model that wrote this result">
          {modelUsed.split('/').pop()}{usedFallback ? ' (backup)' : ''}
        </span>
      )}
    </div>
  );
};

/** Normalises an Edge Function response into a non-empty variations list. */
export function toVariations(data: HumanizerResponse): HumanizerVariation[] {
  if (Array.isArray(data.variations) && data.variations.length > 0) return data.variations;
  return [{ label: 'Balanced', text: data.humanizedText }];
}

const STATUS_MESSAGES = [
  'Locking citations & numbers…',
  'Spotting repetitive phrasing…',
  'Smoothing sentence rhythm…',
  'Polishing tone & readability…',
  'Finishing up…',
];

const DIFF_TIMEOUT_MS = 1000;

const countWords = (t: string) => (t.trim() ? t.trim().split(/\s+/).length : 0);
const readingMinutes = (words: number) => Math.max(1, Math.round(words / 200));

/** Cycling status text + progress bar easing to ~92% while loading, 100% on completion. */
export const HumanizerProgress: React.FC<{ loading: boolean }> = ({ loading }) => {
  const [progress, setProgress] = useState(0);
  const [msgIdx, setMsgIdx] = useState(0);

  useEffect(() => {
    if (!loading) {
      setProgress(0);
      setMsgIdx(0);
      return;
    }
    setProgress(4);
    const bar = window.setInterval(() => {
      // Decelerating: fast at first, slows as it nears 95%.
      setProgress((p) => (p >= 95 ? 95 : p + (95 - p) * 0.06));
    }, 300);
    const msg = window.setInterval(() => {
      setMsgIdx((i) => (i + 1) % STATUS_MESSAGES.length);
    }, 2500);
    return () => {
      window.clearInterval(bar);
      window.clearInterval(msg);
    };
  }, [loading]);

  if (!loading) return null;
  return (
    <div className="space-y-1.5" role="status" aria-live="polite">
      <div className="relative h-2 w-full overflow-hidden rounded-full bg-secondary">
        <div
          className="relative h-full overflow-hidden rounded-full bg-primary shadow-[0_0_12px_hsl(var(--primary)/0.6)] transition-[width] duration-300 ease-out motion-reduce:transition-none"
          style={{ width: `${progress}%` }}
        >
          <div className="skeleton-shimmer absolute inset-0 opacity-40 motion-reduce:hidden" />
        </div>
      </div>
      <div className="flex items-center justify-between text-[11px]">
        <p key={msgIdx} className="text-muted-foreground animate-fade-in motion-reduce:animate-none">{STATUS_MESSAGES[msgIdx]}</p>
        <span className="tabular-nums text-primary">{Math.round(progress)}%</span>
      </div>
    </div>
  );
};

export const HumanizingBadge: React.FC = () => (
  <span className="inline-flex items-center rounded-full bg-primary/15 px-2 py-0.5 text-[10px] font-medium text-primary animate-pulse motion-reduce:animate-none">
    Humanizing…
  </span>
);

export const OutputSkeleton: React.FC = () => (
  <div className="space-y-2" aria-hidden="true">
    {[100, 92, 96, 70, 85].map((w, i) => (
      <div key={i} className="skeleton-shimmer h-3" style={{ width: `${w}%` }} />
    ))}
  </div>
);

/** Word-level diff of original vs. output; only added/changed words are highlighted. */
export const DiffText: React.FC<{ original: string; updated: string }> = ({ original, updated }) => {
  // diffWords returns undefined when the timeout aborts the comparison;
  // in that case we render the plain output without highlighting.
  const parts = useMemo(
    () => diffWords(original, updated, { timeout: DIFF_TIMEOUT_MS }),
    [original, updated]
  );
  if (!parts) {
    return <p className="whitespace-pre-wrap leading-relaxed">{updated}</p>;
  }
  return (
    <p className="whitespace-pre-wrap leading-relaxed">
      {parts.map((part, i) => {
        if (part.removed) return null;
        if (part.added) {
          return (
            <span key={i} className="bg-primary/15 text-primary border-b border-primary/30">
              {part.value}
            </span>
          );
        }
        return <span key={i}>{part.value}</span>;
      })}
    </p>
  );
};

interface Props {
  original: string;
  variations: HumanizerVariation[];
  chunked?: boolean;
  activeIndex: number;
  onActiveChange: (i: number) => void;
  showChanges: boolean;
  onShowChangesChange: (v: boolean) => void;
  compact?: boolean;
}

/** Variation tabs, diff toggle, output body, stats bar and long-text note. */
const HumanizerResult: React.FC<Props> = ({
  original,
  variations,
  chunked,
  activeIndex,
  onActiveChange,
  showChanges,
  onShowChangesChange,
  compact,
}) => {
  const active = variations[Math.min(activeIndex, variations.length - 1)];
  const before = countWords(original);
  const after = countWords(active.text);
  const minsBefore = readingMinutes(before);
  const minsAfter = readingMinutes(after);
  const showTabs = variations.length > 1;
  const baseId = useId();
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const tabId = (i: number) => `${baseId}-tab-${i}`;
  const panelId = (i: number) => `${baseId}-panel-${i}`;
  const current = Math.min(activeIndex, variations.length - 1);

  const onTabKeyDown = (e: React.KeyboardEvent) => {
    const last = variations.length - 1;
    let next = -1;
    if (e.key === 'ArrowRight') next = current >= last ? 0 : current + 1;
    else if (e.key === 'ArrowLeft') next = current <= 0 ? last : current - 1;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = last;
    if (next < 0) return;
    e.preventDefault();
    onActiveChange(next);
    tabRefs.current[next]?.focus();
  };

  return (
    <div className="space-y-2">
      {showTabs && (
        <div role="tablist" aria-label="Variations" onKeyDown={onTabKeyDown} className="grid grid-cols-3 gap-1">
          {variations.map((v, i) => (
            <button
              key={v.label}
              type="button"
              role="tab"
              id={tabId(i)}
              ref={(el) => { tabRefs.current[i] = el; }}
              aria-selected={i === current}
              aria-controls={panelId(i)}
              tabIndex={i === current ? 0 : -1}
              onClick={() => onActiveChange(i)}
              className={`focus-ring rounded-md px-1.5 py-1.5 text-[11px] font-medium transition-all ${
                i === current
                  ? 'bg-primary text-primary-foreground shadow-sm'
                  : 'bg-secondary/60 border border-border text-muted-foreground hover:text-foreground'
              }`}
            >
              {v.label}
              {i === 0 && !compact ? ' ★' : ''}
            </button>
          ))}
        </div>
      )}
      {chunked && (
        <p className="text-[11px] text-muted-foreground">
          Long text was polished in sections so the whole piece fits.
        </p>
      )}
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => onShowChangesChange(!showChanges)}
          aria-pressed={showChanges}
          className="focus-ring rounded-md border border-border bg-secondary/60 px-2 py-1 text-[11px] font-medium text-muted-foreground hover:text-foreground"
        >
          {showChanges ? 'Clean View' : 'Show Changes'}
        </button>
        <span className="text-[11px] tabular-nums text-muted-foreground">
          {before} → {after} words · ~{minsBefore} → {minsAfter} min read
        </span>
      </div>
      <div
        role={showTabs ? 'tabpanel' : undefined}
        id={panelId(current)}
        aria-labelledby={showTabs ? tabId(current) : undefined}
        tabIndex={showTabs ? 0 : undefined}
        className="text-sm text-foreground"
      >
        {showChanges ? (
          <DiffText original={original} updated={active.text} />
        ) : (
          <p className="whitespace-pre-wrap leading-relaxed">{active.text}</p>
        )}
      </div>
    </div>
  );
};

export default HumanizerResult;
