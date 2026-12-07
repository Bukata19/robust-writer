import { describe, expect, it } from 'vitest';
import { normaliseSummary } from './summaryFormats';

describe('summary list formatting', () => {
  it('adds bullet markers when a bullet result omits them', () => {
    expect(normaliseSummary('First idea\nSecond idea', 'bullets')).toBe('- First idea\n- Second idea');
  });
  it('normalises common bullet and numbered markers without doubling them', () => {
    expect(normaliseSummary('• First\n2. Second\n- Third', 'bullets')).toBe('- First\n- Second\n- Third');
  });
  it('keeps short summaries as paragraphs', () => {
    expect(normaliseSummary('  First sentence. Second sentence.  ', 'short')).toBe('First sentence. Second sentence.');
  });
  it('preserves study headings and normalises their lists', () => {
    expect(normaliseSummary('### Key ideas\n• First\n\n### Key terms\n- Term: meaning', 'study'))
      .toBe('### Key ideas\n- First\n\n### Key terms\n- Term: meaning');
  });
});