// Helpers for the Writing Polish panel: safe SSE reading, tolerant JSON
// extraction, and a word-level diff for before/after previews.

export const POLISH_MAX_CHARS = 3800;

/** Incremental SSE parser that keeps partial lines across network chunks. */
export function createSseCollector() {
  let buffer = '';
  let result = '';
  const handleLine = (rawLine: string) => {
    const line = rawLine.replace(/\r$/, '');
    if (!line.startsWith('data: ')) return;
    const payload = line.slice(6).trim();
    if (!payload || payload === '[DONE]') return;
    try {
      const parsed = JSON.parse(payload);
      const content = parsed.choices?.[0]?.delta?.content;
      if (typeof content === 'string') result += content;
    } catch { /* ignore non-JSON keepalives */ }
  };
  return {
    push(chunk: string) {
      buffer += chunk;
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';
      lines.forEach(handleLine);
    },
    finish(): string {
      if (buffer) handleLine(buffer);
      buffer = '';
      return result;
    },
  };
}

/** Pull the outermost JSON object/array out of model text (fences, chatter). */
export function extractJson(raw: string, kind: 'object' | 'array'): string {
  const open = kind === 'object' ? '{' : '[';
  const close = kind === 'object' ? '}' : ']';
  const start = raw.indexOf(open);
  const end = raw.lastIndexOf(close);
  if (start === -1 || end <= start) throw new Error('No JSON found');
  return raw.slice(start, end + 1);
}

/** Trim text to a limit on a sentence/word boundary. */
export function capText(text: string, max = POLISH_MAX_CHARS): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const sentenceEnd = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('\n'));
  if (sentenceEnd > max * 0.6) return cut.slice(0, sentenceEnd + 1);
  const space = cut.lastIndexOf(' ');
  return space > 0 ? cut.slice(0, space) : cut;
}

export type DiffPart = { type: 'same' | 'removed' | 'added'; text: string };

/** Word-level LCS diff. Keeps whitespace attached to tokens. */
export function wordDiff(before: string, after: string): DiffPart[] {
  const a = before.match(/\S+\s*/g) ?? [];
  const b = after.match(/\S+\s*/g) ?? [];
  const norm = (s: string) => s.trim();
  const n = a.length, m = b.length;
  const dp: number[][] = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--)
      dp[i][j] = norm(a[i]) === norm(b[j]) ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const parts: DiffPart[] = [];
  const push = (type: DiffPart['type'], text: string) => {
    const last = parts[parts.length - 1];
    if (last && last.type === type) last.text += text;
    else parts.push({ type, text });
  };
  let i = 0, j = 0;
  while (i < n && j < m) {
    if (norm(a[i]) === norm(b[j])) { push('same', b[j]); i++; j++; }
    else if (dp[i + 1][j] >= dp[i][j + 1]) push('removed', a[i++]);
    else push('added', b[j++]);
  }
  while (i < n) push('removed', a[i++]);
  while (j < m) push('added', b[j++]);
  return parts;
}
