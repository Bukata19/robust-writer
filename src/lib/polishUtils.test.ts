import { describe, it, expect } from 'vitest';
import { createSseCollector, extractJson, capText, wordDiff } from './polishUtils';

const sse = (parts: string[]) =>
  parts.map(p => `data: ${JSON.stringify({ choices: [{ delta: { content: p } }] })}\n\n`).join('') + 'data: [DONE]\n\n';

describe('createSseCollector', () => {
  it('reassembles content when network chunks split lines anywhere', () => {
    const stream = sse(['{"score": 72, ', '"summary": "Good", ', '"issues": []}']);
    for (const size of [1, 7, 64, 256]) {
      const c = createSseCollector();
      for (let k = 0; k < stream.length; k += size) c.push(stream.slice(k, k + size));
      expect(JSON.parse(c.finish())).toEqual({ score: 72, summary: 'Good', issues: [] });
    }
  });
});

describe('extractJson', () => {
  it('ignores fences and chatter around JSON', () => {
    expect(JSON.parse(extractJson('Sure! ```json\n{"a":1}\n``` hope it helps', 'object'))).toEqual({ a: 1 });
    expect(JSON.parse(extractJson('Here: [1,2]', 'array'))).toEqual([1, 2]);
  });
  it('throws when no JSON exists', () => {
    expect(() => extractJson('nothing here', 'object')).toThrow();
  });
});

describe('capText', () => {
  it('keeps text within the limit without cutting a word', () => {
    const out = capText('word '.repeat(2000), 100);
    expect(out.length).toBeLessThanOrEqual(100);
    expect(out.endsWith('word')).toBe(true);
  });
});

describe('wordDiff', () => {
  it('marks removed and added words', () => {
    const parts = wordDiff('The results were analysed by us', 'We analysed the results');
    expect(parts.some(p => p.type === 'removed')).toBe(true);
    expect(parts.some(p => p.type === 'added')).toBe(true);
    expect(parts.filter(p => p.type !== 'removed').map(p => p.text).join('')).toBe('We analysed the results');
    expect(parts.filter(p => p.type !== 'added').map(p => p.text).join('')).toBe('The results were analysed by us');
  });
});
