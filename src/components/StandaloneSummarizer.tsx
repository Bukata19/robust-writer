import AiProgress from '@/components/AiProgress';
import React, { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';
import { logAiFailure } from '@/lib/aiErrors';
import { AlignLeft, Copy, Check, Loader2 } from 'lucide-react';
import { renderAiMarkdown } from '@/lib/renderAiMarkdown';
import { callDecoderChat } from '@/lib/decoderChat';
import OpenInEditorModal from '@/components/OpenInEditorModal';
import { buildSummaryPrompt, normaliseSummary, SUMMARY_MODES, type SummaryMode } from '@/lib/summaryFormats';

// Matches the chat Edge Function's per-message cap (same limit as the other tools).
const MAX_CHARS = 4000;
const WARN_AT = 3200;

/**
 * Quick Summarizer — standalone, document-free, same shape as
 * StandaloneAnswerTool: textarea in, read-only markdown output with a copy
 * button out, routed through the existing chat Edge Function (no new function).
 */
const StandaloneSummarizer: React.FC = () => {
  const [input, setInput] = useState('');
  const [editorModalOpen, setEditorModalOpen] = useState(false);
  const [mode, setMode] = useState<SummaryMode>('short');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [resultMode, setResultMode] = useState<SummaryMode>('short');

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
      toast.error('Paste the text you want summarised first');
      return;
    }
    if (text.length > MAX_CHARS) {
      toast.error(`Text exceeds ${MAX_CHARS.toLocaleString()} character limit`);
      return;
    }

    setLoading(true);
    setResult(null);
    try {
      const reply = await callDecoderChat([
        { role: 'system', content: buildSummaryPrompt(mode) },
        { role: 'user', content: text },
      ]);
      if (!reply.trim()) throw new Error('Empty response');
      setResult(normaliseSummary(reply, mode));
      setResultMode(mode);
    } catch (err: any) {
      await logAiFailure('summarizer:tools', err);
      const msg = err?.message || 'Could not summarise';
      if (/rate limit|429/i.test(msg)) {
        toast.error('Rate limit reached — please wait a moment and try again');
      } else if (/402|credit/i.test(msg)) {
        toast.error('AI credits exhausted — please try again later');
      } else {
        toast.error('Could not summarise — try again');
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
      <div className="mb-6">
        <div className="flex items-center gap-2 mb-1.5">
          <AlignLeft className="w-4 h-4 text-primary" />
          <h2 className="t-section">Summarizer</h2>
        </div>
        <p className="text-xs sm:text-sm text-muted-foreground">
          Turn your reading into a short summary, bullet points or focused study notes.
        </p>
      </div>

      <OpenInEditorModal open={editorModalOpen} onOpenChange={setEditorModalOpen} content={result ?? ''} suggestedTitleSource={result?.split(/(?<=[.!?])\s+/)[0] ?? ''} />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* ── INPUT ── */}
        <div className="surface-card p-4 flex flex-col">
          <p className="text-xs text-muted-foreground leading-relaxed mb-3">
            Best for articles, chapters, and lecture notes you need the gist of.
          </p>
          <div className="flex items-center justify-between mb-2">
            <label htmlFor="summarizer-input" className="text-xs font-medium text-foreground">
              Your text
            </label>
            <span className={`text-[11px] tabular-nums ${counterClass}`}>
              {charCount.toLocaleString()} / {MAX_CHARS.toLocaleString()}
            </span>
          </div>
          <textarea
            id="summarizer-input"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Paste the reading you want summarised…"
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

          <div className="mt-4 flex flex-wrap gap-1 rounded-xl border border-border bg-background/50 p-1" role="group" aria-label="Summary mode">
            {SUMMARY_MODES.map(({ id, label }) => (
              <button key={id} type="button" onClick={() => setMode(id)} disabled={loading} aria-pressed={mode === id}
                className={`flex-1 whitespace-nowrap rounded-lg px-3 py-2 text-xs font-medium transition-all duration-200 motion-reduce:transition-none disabled:opacity-60 ${mode === id ? 'bg-primary text-primary-foreground shadow-sm' : 'text-muted-foreground hover:bg-secondary hover:text-foreground'}`}>{label}</button>
            ))}
          </div>
          <p className="mt-2 text-[11px] text-muted-foreground">{SUMMARY_MODES.find(item => item.id === mode)?.description} Choose format, then Summarise.</p>

          <Button
            onClick={submit}
            disabled={loading || overLimit || input.trim().length === 0}
            className="mt-4 w-full btn-glow"
            size="sm"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 mr-1.5 animate-spin motion-reduce:animate-none" />
                Summarising...
              </>
            ) : (
              <>
                <AlignLeft className="w-4 h-4 mr-1.5" />
                Summarise
              </>
            )}
          </Button>
        </div>

        {/* ── RESULT ── */}
        <div className="surface-card p-4 flex flex-col">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-foreground">{result ? SUMMARY_MODES.find(item => item.id === resultMode)?.label : 'Summary'}</span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={copy}
              disabled={!result}
              aria-label="Copy summary to clipboard"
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
          {result && <Button variant="outline" size="sm" className="mb-3 self-start" onClick={() => setEditorModalOpen(true)}>Open in Editor</Button>}
          <div
            className="min-h-[260px] flex-1 rounded-xl border border-primary/20 bg-gradient-to-br from-primary/5 to-background p-4 text-sm text-foreground overflow-y-auto"
            aria-live="polite"
            aria-busy={loading}
          >
            {loading ? (
              <AiProgress task="summary" inputChars={input.trim().length} />
            ) : result ? (
              <div key={result} className="animate-fade-in motion-reduce:animate-none [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_li]:my-2 [&_li::marker]:text-primary [&_h3]:text-foreground [&_h3]:font-semibold [&_.prose]:text-foreground">
                {renderAiMarkdown(result)}
              </div>
            ) : (
              <span className="text-muted-foreground text-xs">
                Your summary will appear here.
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default StandaloneSummarizer;
