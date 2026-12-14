import React, { useEffect, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { AI_PROGRESS_LABELS, aiWaitState, estimateAiSeconds, type AiProgressRequest, type AiProgressTask } from '@/lib/aiProgress';

/** Mount only during a request. Unmount on success/error, so retries start fresh. */
const AiProgress: React.FC<{ task: AiProgressTask; inputChars?: number; request?: AiProgressRequest }> = ({ task, inputChars = 0, request }) => {
  // Snapshot the submitted size; edits while waiting must not reset the timer.
  const [start] = useState(() => request?.startedAt ?? performance.now());
  const [estimate] = useState(() => estimateAiSeconds(task, request?.inputChars ?? inputChars));
  const [elapsed, setElapsed] = useState(() => (performance.now() - start) / 1000);
  useEffect(() => {
    const timer = window.setInterval(() => setElapsed((performance.now() - start) / 1000), 1000);
    return () => window.clearInterval(timer);
  }, [start]);
  const { progress, message, overdue } = aiWaitState(elapsed, estimate);
  const label = AI_PROGRESS_LABELS[task];
  return (
    <div className="ai-progress-card">
      <div className="flex min-w-0 items-center gap-2">
        <span className="ai-progress-emblem" aria-hidden="true"><Sparkles className="h-3.5 w-3.5" /></span>
        <p className="min-w-0 text-xs font-medium text-foreground" role="status">{label}…</p>
      </div>
      <div className="ai-progress-track" role="progressbar" aria-label={`${label} — estimated progress`}
        aria-valuetext="Still processing; progress and wait time are estimates">
        <div className="ai-progress-fill" style={{ transform: `scaleX(${progress / 100})` }} />
        <div className="ai-progress-sheen" aria-hidden="true" />
      </div>
      <p className="text-[11px] leading-relaxed text-muted-foreground tabular-nums" aria-live={overdue ? 'polite' : 'off'}>{message}</p>
      <p className="text-[10px] leading-relaxed text-muted-foreground">Estimated wait · Depends on connection and AI speed.</p>
    </div>
  );
};

export default AiProgress;
