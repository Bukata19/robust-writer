import { describe, expect, it } from 'vitest';
import { aiWaitState, estimateAiSeconds } from './aiProgress';

describe('AI wait estimates', () => {
  it('gives longer inputs longer bounded estimates', () => {
    expect(estimateAiSeconds('rewrite', 3800)).toBeGreaterThan(estimateAiSeconds('rewrite', 100));
    expect(estimateAiSeconds('rewrite', 1e9)).toBe(90);
    expect(estimateAiSeconds('clarity', -1)).toBe(estimateAiSeconds('clarity', 0));
  });
  it('never claims completion before a request returns', () => {
    expect(aiWaitState(0, 20).progress).toBe(5);
    expect(aiWaitState(10, 20).progress).toBeGreaterThan(aiWaitState(1, 20).progress);
    expect(aiWaitState(10000, 20).progress).toBeLessThan(100);
  });
  it('shows an estimated countdown then honest overrun feedback', () => {
    expect(aiWaitState(5, 20).message).toBe('About 15–25s left');
    expect(aiWaitState(20, 20).message).toBe('Taking longer than estimated. Still working…');
    expect(aiWaitState(1000, 20).overdue).toBe(true);
  });
});
