import React, { useMemo, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';
import { logAiFailure } from '@/lib/aiErrors';
import { Wand2, Copy, Check, Loader2, PenLine } from 'lucide-react';
import OpenInEditorModal from '@/components/OpenInEditorModal';
import HumanizerResult, {
  HumanizerProgress,
  HumanizingBadge,
  OutputSkeleton,
  toVariations,
  StylePicker,
  AiDisclaimer,
  PolishSummary,
  type HumanizerVariation,
  type HumanizerStyle,
  type HumanizerResponse,
} from '@/components/HumanizerResult';

// Hard cap enforced by the humanizer Edge Function. Keep in lockstep with
// the server so we never round-trip a request that will bounce.
const MAX_CHARS = 25000;
const WARN_AT = 20000;

type Intensity = 'subtle' | 'moderate' | 'full';

const INTENSITY_OPTIONS: { key: Intensity; label: string; help: string }[] = [
  { key: 'subtle', label: 'Subtle', help: 'Light polish' },
  { key: 'moderate', label: 'Moderate', help: 'Balanced rewrite' },
  { key: 'full', label: 'Full', help: 'Deep rewrite' },
];

type HumanizerDocType = 'general' | 'essay' | 'research_paper' | 'report';

const DOC_TYPE_OPTIONS: { key: HumanizerDocType; label: string }[] = [
  { key: 'general', label: 'General' },
  { key: 'essay', label: 'Essay' },
  { key: 'research_paper', label: 'Research Paper' },
  { key: 'report', label: 'Report' },
];

type WordCountMode = 'auto' | 'preset' | 'custom';
const PRESET_WORDS = [250, 500, 1000, 2000];

/**
 * Standalone humanizer surface for the Dashboard "Tools" tab.
 *
 * Deliberately independent of TipTap and any document context — the
 * Edge Function only needs `{ text, intensity, docType, targetWordCount }`.
 * The user picks the document type with the pill selector.
 */
const StandaloneHumanizer: React.FC = () => {
  const [input, setInput] = useState('');
  const [intensity, setIntensity] = useState<Intensity>('moderate');
  const [wordCountMode, setWordCountMode] = useState<WordCountMode>('auto');
  const [presetWordCount, setPresetWordCount] = useState<number>(500);
  const [customWordCount, setCustomWordCount] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [docType, setDocType] = useState<HumanizerDocType>('general');
  const [style, setStyle] = useState<HumanizerStyle>('normal');
  const [meta, setMeta] = useState<Pick<HumanizerResponse, 'modelUsed' | 'usedFallback' | 'summary'>>({});
  const [variations, setVariations] = useState<HumanizerVariation[] | null>(null);
  const [chunked, setChunked] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);
  const [showChanges, setShowChanges] = useState(true);
  const [originalText, setOriginalText] = useState('');
  const [editorModalOpen, setEditorModalOpen] = useState(false);
  const result = variations ? variations[Math.min(activeIdx, variations.length - 1)].text : null;
  const [copied, setCopied] = useState(false);

  const charCount = input.length;
  const overLimit = charCount > MAX_CHARS;
  const approaching = charCount >= WARN_AT && !overLimit;

  const counterClass = useMemo(() => {
    if (overLimit) return 'text-destructive';
    if (approaching) return 'text-yellow-500';
    return 'text-muted-foreground';
  }, [overLimit, approaching]);

  const submit = async () => {
    const text = input.trim();
    if (!text) {
      toast.error('Paste or type some text first');
      return;
    }
    if (text.length > MAX_CHARS) {
      toast.error(`Text exceeds ${MAX_CHARS.toLocaleString()} character limit`);
      return;
    }

    const twc =
      wordCountMode === 'preset'
        ? presetWordCount
        : wordCountMode === 'custom'
          ? (parseInt(customWordCount) || null)
          : null;

    setLoading(true);
    setVariations(null);
    setActiveIdx(0);
    try {
      const { data, error } = await supabase.functions.invoke('humanizer', {
        body: { text, intensity, docType, style, targetWordCount: twc },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      setOriginalText(text);
      setVariations(toVariations(data));
      setChunked(!!data.chunked);
      setMeta({ modelUsed: data.modelUsed, usedFallback: data.usedFallback, summary: data.summary });
    } catch (err: any) {
      await logAiFailure('humanizer:tools', err);
      const msg = err?.message || 'Humanizer failed';
      if (/rate limit|429/i.test(msg)) {
        toast.error('Rate limit reached — please wait a moment and try again');
      } else if (/402|credit/i.test(msg)) {
        toast.error('AI credits exhausted — please try again later');
      } else {
        toast.error(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  const copy = async () => {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(result);
      setCopied(true);
      toast.success('Copied to clipboard');
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.error('Copy failed');
    }
  };

  return (
    <div className="animate-fade-in">
      <OpenInEditorModal open={editorModalOpen} onOpenChange={setEditorModalOpen} content={result ?? ''} suggestedTitleSource={result ?? ''} />
      <div className="mb-6">
        <div className="flex items-center gap-2 mb-1.5">
          <Wand2 className="w-4 h-4 text-primary" />
          <h2 className="t-section">Humanizer</h2>
        </div>
        <p className="text-xs sm:text-sm text-muted-foreground">
          Paste any text below and rewrite it to sound more natural — no document needed.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* ── INPUT ── */}
        <div className="surface-card p-4 flex flex-col">
          <p className="text-xs text-muted-foreground leading-relaxed mb-3">
            Paste any text and get a more natural-sounding rewrite — no document required.
          </p>
          <div className="flex items-center justify-between mb-2">
            <label htmlFor="humanizer-input" className="text-xs font-medium text-foreground">
              Your text
            </label>
            <span className={`text-[11px] tabular-nums ${counterClass}`}>
              {charCount.toLocaleString()} / {MAX_CHARS.toLocaleString()}
            </span>
          </div>
          <textarea
            id="humanizer-input"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Paste or type text here..."
            spellCheck
            className="min-h-[260px] w-full flex-1 resize-y rounded-lg border border-border bg-background p-3 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
          />

          {approaching && (
            <p className="mt-2 text-[11px] text-yellow-500">
              Approaching the {MAX_CHARS.toLocaleString()}-character limit.
            </p>
          )}
          {overLimit && (
            <p className="mt-2 text-[11px] text-destructive">
              Text is {(charCount - MAX_CHARS).toLocaleString()} characters over the limit — please shorten it.
            </p>
          )}

          {/* Document type */}
          <div className="mt-4">
            <p className="text-xs font-medium text-foreground mb-2">Document type</p>
            <div className="flex flex-wrap gap-1.5">
              {DOC_TYPE_OPTIONS.map(({ key, label }) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setDocType(key)}
                  aria-pressed={docType === key}
                  className={`focus-ring rounded-full px-3 py-1 text-[11px] font-medium transition-all ${
                    docType === key
                      ? 'bg-primary text-primary-foreground shadow-sm'
                      : 'bg-secondary/60 border border-border text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Style */}
          <div className="mt-4">
            <p className="text-xs font-medium text-foreground mb-2">Style</p>
            <StylePicker value={style} onChange={setStyle} />
          </div>

          {/* Intensity */}
          <div className="mt-4">
            <p className="text-xs font-medium text-foreground mb-2">Intensity</p>
            <div className="grid grid-cols-3 gap-1.5">
              {INTENSITY_OPTIONS.map(({ key, label, help }) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setIntensity(key)}
                  aria-pressed={intensity === key}
                  title={help}
                  className={`focus-ring rounded-md px-2 py-2 text-xs font-medium transition-all ${
                    intensity === key
                      ? 'bg-primary text-primary-foreground shadow-sm'
                      : 'bg-secondary/60 border border-border text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Target word count */}
          <div className="mt-4">
            <p className="text-xs font-medium text-foreground mb-2">Target length</p>
            <div className="flex gap-1.5 mb-2">
              {(['auto', 'preset', 'custom'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setWordCountMode(m)}
                  aria-pressed={wordCountMode === m}
                  className={`focus-ring flex-1 rounded-md px-2 py-1.5 text-[11px] font-medium capitalize transition-all ${
                    wordCountMode === m
                      ? 'bg-primary text-primary-foreground shadow-sm'
                      : 'bg-secondary/60 border border-border text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
            {wordCountMode === 'preset' && (
              <select
                value={presetWordCount}
                onChange={(e) => setPresetWordCount(parseInt(e.target.value))}
                className="w-full rounded-md border border-border bg-background p-1.5 text-xs text-foreground"
              >
                {PRESET_WORDS.map((n) => (
                  <option key={n} value={n}>{n} words</option>
                ))}
              </select>
            )}
            {wordCountMode === 'custom' && (
              <input
                type="number"
                inputMode="numeric"
                min={50}
                max={5000}
                value={customWordCount}
                onChange={(e) => setCustomWordCount(e.target.value)}
                placeholder="e.g. 750"
                className="w-full rounded-md border border-border bg-background p-1.5 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
              />
            )}
          </div>

          <Button
            onClick={submit}
            disabled={loading || overLimit || input.trim().length === 0}
            className="mt-4 w-full btn-glow"
            size="sm"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 mr-1.5 animate-spin motion-reduce:animate-none" />
                Humanizing...
              </>
            ) : (
              <>
                <Wand2 className="w-4 h-4 mr-1.5" />
                Humanize
              </>
            )}
          </Button>
          <div className="mt-2">
            <AiDisclaimer />
          </div>
        </div>

        {/* ── RESULT ── */}
        <div className="surface-card p-4 flex flex-col">
          <div className="flex items-center justify-between mb-2">
            <span className="flex items-center gap-2 text-xs font-medium text-foreground">
              Humanized result
              {loading && <HumanizingBadge />}
            </span>
            <div className="flex items-center gap-1">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setEditorModalOpen(true)}
              disabled={!result}
              aria-label="Open result in editor"
              className="h-7 px-2 text-[11px]"
            >
              <PenLine className="w-3.5 h-3.5 mr-1" />
              Open in Editor
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={copy}
              disabled={!result}
              aria-label="Copy result to clipboard"
              className="h-7 px-2 text-[11px]"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 mr-1" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 mr-1" />
                  Copy
                </>
              )}
            </Button>
            </div>
          </div>
          {loading && (
            <div className="mb-2">
              <HumanizerProgress loading={loading} />
            </div>
          )}
          <div
            className="min-h-[260px] flex-1 rounded-lg border border-border bg-background p-3 text-sm text-foreground overflow-y-auto"
            aria-live="polite"
            aria-busy={loading}
          >
            {loading ? (
              <OutputSkeleton />
            ) : variations ? (
              <HumanizerResult
                original={originalText}
                variations={variations}
                chunked={chunked}
                activeIndex={activeIdx}
                onActiveChange={setActiveIdx}
                showChanges={showChanges}
                onShowChangesChange={setShowChanges}
              />
            ) : null}
            {!loading && variations ? (
              <div className="mt-3">
                <PolishSummary {...meta} />
              </div>
            ) : !loading ? (
              <span className="text-muted-foreground text-xs">
                The humanized version will appear here.
              </span>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
};

export default StandaloneHumanizer;
