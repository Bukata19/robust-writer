import { describe, it, expect } from 'vitest';
import { parseAnswerSections } from '@/lib/decoderChat';
import { suggestTitle } from '@/components/OpenInEditorModal';
import { flashcardsToCsv } from '@/lib/studyExport';

describe('answer sections', () => {
  it('omits pitfall when absent', () => {
    const s = parseAnswerSections('FINAL_ANSWER: 5 m\nWORKED_STEPS: 1. go\nVERIFICATION: ok');
    expect(s?.finalAnswer).toBe('5 m');
    expect(s?.pitfall).toBeNull();
  });
  it('reads pitfall when present', () => {
    expect(parseAnswerSections('FINAL_ANSWER: x\nWORKED_STEPS: y\nVERIFICATION: z\nPITFALL: units')?.pitfall).toBe('units');
  });
});

describe('suggested title', () => {
  it('cuts under 40 chars at a word boundary with no dots', () => {
    const t = suggestTitle('Calculate the maximum height reached by a ball thrown upward');
    expect(t.length).toBeLessThan(40);
    expect(t.endsWith('.')).toBe(false);
    expect(t).toBe('Calculate the maximum height reached by');
  });
});

describe('flashcard csv', () => {
  it('quotes values and escapes inner quotes', () => {
    expect(flashcardsToCsv([{ q: 'Say "hi"', a: 'ok, yes' }])).toBe('"question","answer"\r\n"Say ""hi""","ok, yes"');
  });
});
