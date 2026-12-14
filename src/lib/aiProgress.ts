/** UI estimates only: elapsed time is not measured server progress. */
export type AiProgressTask = 'rewrite' | 'clarity' | 'summary' | 'flashcards' | 'answer' | 'decoder' | 'outline' | 'section' | 'chat' | 'study';

export const AI_PROGRESS_LABELS: Record<AiProgressTask, string> = {
  study: 'Organising your study plan',
  rewrite: 'Rewriting your selection',
  clarity: 'Checking your writing',
  summary: 'Making your summary',
  flashcards: 'Making your flashcards',
  answer: 'Working through your question',
  decoder: 'Reading your assignment',
  outline: 'Building your outline',
  section: 'Writing your section',
  chat: 'Preparing your reply',
};

// Conservative initial estimates, not guarantees or provider telemetry.
const BASE_SECONDS: Record<AiProgressTask, number> = {
  study: 25, rewrite: 18, clarity: 15, summary: 10, flashcards: 15,
  answer: 15, decoder: 10, outline: 15, section: 20, chat: 10,
};

export function estimateAiSeconds(task: AiProgressTask, inputChars: number): number {
  const chars = Number.isFinite(inputChars) ? Math.max(0, inputChars) : 0;
  return Math.min(90, BASE_SECONDS[task] + Math.ceil(chars / 300));
}

export function aiWaitState(elapsedSeconds: number, estimateSeconds: number) {
  const elapsed = Math.max(0, elapsedSeconds);
  const estimate = Math.max(1, estimateSeconds);
  const overdue = elapsed >= estimate;
  return {
    // Never pretend the request finished; results own completion.
    progress: Math.min(94, 5 + 89 * (1 - Math.exp(-2 * elapsed / estimate))),
    message: overdue
      ? 'Taking longer than estimated. Still working…'
      : `About ${Math.max(1, Math.ceil(estimate - elapsed))}–${Math.ceil(estimate * 1.5 - elapsed)}s left`,
    overdue,
  };
}

export interface AiProgressRequest { startedAt: number; inputChars: number }
export const startAiProgress = (inputChars: number): AiProgressRequest => ({ startedAt: performance.now(), inputChars });
