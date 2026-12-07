// "Check my writing" scan for the Coach panel: runs the local pattern engine
// over every paragraph, lists each problem spot with a plain-English fix, and
// highlights + scrolls to the exact text when a card is picked. Local only.

import { useEffect, useState } from 'react';
import type { Editor } from '@tiptap/react';
import { ScanSearch, ArrowRight, CheckCircle2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { detectPatterns, type PatternType, type PatternHit } from '@/lib/coachPatterns';
import { PLAIN_TIPS } from '@/lib/coachPlainTips';

interface Spot { from: number; to: number; text: string }
interface Issue { id: string; type: PatternType; spots: Spot[] }

function scan(editor: Editor): Issue[] {
  const out: Issue[] = [];
  editor.state.doc.descendants((node, pos) => {
    if (!node.isTextblock) return true;
    const text = node.textContent;
    if (text.trim().split(/\s+/).length < 6) return false;
    const start = pos + 1;
    const hits = detectPatterns(text) as Partial<Record<PatternType, PatternHit>>;
    (Object.entries(hits) as [PatternType, PatternHit][]).forEach(([type, hit]) => {
      const spots = (hit.ranges ?? [])
        .filter((r) => r.start < r.end && r.end <= text.length)
        .map((r) => ({ from: start + r.start, to: start + r.end, text: text.slice(r.start, r.end) }))
        // Only keep spots whose doc text matches (inline nodes can shift offsets).
        .filter((s) => editor.state.doc.textBetween(s.from, s.to, '\n', '\n') === s.text);
      if (spots.length) out.push({ id: `${pos}-${type}`, type, spots });
    });
    return false;
  });
  return out;
}

export default function CoachCheckList({ editor }: { editor: Editor | null }) {
  const [issues, setIssues] = useState<Issue[] | null>(null);
  const [active, setActive] = useState<string | null>(null);

  // Any edit makes old positions stale: clear results and highlights.
  useEffect(() => {
    if (!editor || issues === null) return;
    const reset = ({ transaction }: { transaction: { docChanged: boolean } }) => {
      if (!transaction.docChanged) return;
      setIssues(null);
      setActive(null);
    };
    editor.on('transaction', reset);
    return () => { editor.off('transaction', reset); };
  }, [editor, issues]);

  useEffect(() => () => { editor?.commands.clearCoachHighlights(); }, [editor]);

  const run = () => {
    if (!editor) return;
    setActive(null);
    editor.commands.clearCoachHighlights();
    setIssues(scan(editor));
  };

  const pick = (issue: Issue) => {
    if (!editor) return;
    setActive(issue.id);
    editor.commands.setCoachHighlights(issue.spots.map(({ from, to }) => ({ from, to })));
    try {
      const { node } = editor.view.domAtPos(issue.spots[0].from);
      const el = node instanceof HTMLElement ? node : node.parentElement;
      el?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' });
    } catch { /* ignore */ }
  };

  return (
    <div className="pt-1 space-y-3">
      <Button size="sm" className="w-full" onClick={run} disabled={!editor}>
        <ScanSearch className="w-3.5 h-3.5 mr-1.5" />
        {issues === null ? 'Check my writing' : 'Check again'}
      </Button>

      {issues === null && (
        <p className="text-[11px] text-muted-foreground leading-snug">
          Scans your whole document and shows exactly what to change. Tap a result to highlight it in your text.
        </p>
      )}

      {issues?.length === 0 && (
        <div className="coach-check-item flex items-center gap-2 text-xs text-foreground p-3 rounded-lg border border-primary/30 bg-primary/5">
          <CheckCircle2 className="w-4 h-4 text-primary" /> Looks clean — no common problems found.
        </div>
      )}

      {issues && issues.length > 0 && (
        <>
          <p className="text-[11px] text-muted-foreground">
            {issues.length} thing{issues.length === 1 ? '' : 's'} to fix
          </p>
          <ul className="space-y-2">
            {issues.map((issue, k) => {
              const tip = PLAIN_TIPS[issue.type];
              const on = active === issue.id;
              return (
                <li key={issue.id} className="coach-check-item" style={{ animationDelay: `${Math.min(k, 8) * 60}ms` }}>
                  <button
                    type="button"
                    onClick={() => pick(issue)}
                    aria-pressed={on}
                    className={`focus-ring w-full text-left p-2.5 rounded-lg border-l-[3px] border transition-all duration-200 hover:-translate-y-px ${
                      on ? 'border-primary bg-primary/10 shadow-[0_0_14px_hsl(var(--primary)/0.25)]' : 'border-border bg-muted/30 hover:border-primary/50'
                    }`}
                  >
                    <span className="block text-xs font-semibold text-primary">{tip.label}</span>
                    <span className="block mt-1 text-[11px] italic text-foreground/80 line-clamp-2">
                      “{issue.spots[0].text}”{issue.spots.length > 1 ? ` +${issue.spots.length - 1} more` : ''}
                    </span>
                    <span className="block mt-1.5 text-[11px] leading-snug text-foreground/90">{tip.fix}</span>
                    <span className={`coach-check-example ${on ? 'is-open' : ''}`}>
                      <span className="block text-[11px] leading-snug">
                        <span className="text-destructive/90 line-through decoration-destructive/40">{tip.before}</span>
                        <ArrowRight className="inline w-3 h-3 mx-1 text-muted-foreground" aria-hidden="true" />
                        <span className="text-primary">{tip.after}</span>
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
}
