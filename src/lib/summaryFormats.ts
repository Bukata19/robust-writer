export type SummaryMode = 'short' | 'bullets' | 'study';

export const SUMMARY_MODES: { id: SummaryMode; label: string; description: string }[] = [
  { id: 'short', label: 'Short', description: 'A quick paragraph with the main idea.' },
  { id: 'bullets', label: 'Bullet points', description: 'Clear, scannable points for quick revision.' },
  { id: 'study', label: 'Study notes', description: 'Key ideas, essential terms and revision questions.' },
];

export function buildSummaryPrompt(mode: SummaryMode): string {
  const format = {
    short: 'Output one concise plain-language paragraph. No headings or lists. Never a full rewrite.',
    bullets: 'Output ONLY a bulleted list of the core concepts. Use 3-8 points as supported by the source, one per line, each starting with "- ". Never prose paragraphs.',
    study: 'Output compact study notes using these Markdown headings: "### Key ideas", "### Key terms", "### Check your understanding". Under each heading use bullets starting with "- ". Include brief definitions of terms actually in the source and 1-3 revision questions with short answers supported by the source. Omit Key terms if no terms need defining.',
  }[mode];
  return `You summarise a reading for a student who wants to revise quickly.
FORMAT: ${format}
RULES:
- Keep only main claims, findings and terms supported by the reading. Do not invent facts or exam predictions.
- Plain language, no jargon unless the original term is essential.
- NEVER use LaTeX notation. Write formulas in plain readable text (x^2, sqrt(2), H2SO4, a/b).
- No preamble, no motivational filler, no padding.`;
}

/** Normalise common list markers for display, copying and editor insertion. */
export function normaliseSummary(raw: string, mode: SummaryMode): string {
  const text = raw.trim().replace(/^```(?:markdown|md)?\s*\n([\s\S]*?)\n```$/i, '$1');
  if (mode === 'short') return text;
  return text.split('\n').map(line => {
    const trimmed = line.trim();
    if (!trimmed || /^#{1,6}\s/.test(trimmed)) return line;
    if (/^(?:[-*+•‣▪]|\d+[.)])\s+/.test(trimmed)) {
      return trimmed.replace(/^(?:[-*+•‣▪]|\d+[.)])\s+/, '- ');
    }
    // Bullet mode's requested output is a list, even if the model omits markers.
    return mode === 'bullets' ? `- ${trimmed}` : line;
  }).join('\n');
}