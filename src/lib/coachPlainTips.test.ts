import { describe, it, expect } from 'vitest';
import { PLAIN_TIPS } from './coachPlainTips';
import { detectPatterns } from './coachPatterns';

describe('plain coach tips', () => {
  it('every detected pattern has a plain-English fix', () => {
    const hits = detectPatterns('There are many reasons. The test was conducted by the team due to the fact that it was needed.');
    const types = Object.keys(hits);
    expect(types.length).toBeGreaterThan(0);
    types.forEach((t) => expect(PLAIN_TIPS[t as keyof typeof PLAIN_TIPS].fix.length).toBeGreaterThan(20));
  });
});
