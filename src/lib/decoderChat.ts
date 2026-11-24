import { supabase } from '@/integrations/supabase/client';

const CHAT_URL = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/chat`;

export type ChatMessage = { role: string; content: string };

/**
 * Assignment Decoder's transport to the chat Edge Function.
 *
 * Sends `preset: 'decoder'`, which switches the function to the humanizer's
 * proven model pair (anthropic/claude-haiku-3-5 primary, google/gemini-2.0-flash
 * fallback) at a low temperature. Casual Chat sends no preset and is unaffected.
 */
export async function callDecoderChat(messages: ChatMessage[]): Promise<string> {
  const { data: sessionData } = await supabase.auth.getSession();
  const token = sessionData.session?.access_token;
  if (!token) throw new Error('Not authenticated');

  const res = await fetch(CHAT_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
    },
    body: JSON.stringify({ messages, preset: 'decoder' }),
  });

  if (!res.ok || !res.body) {
    let body = '';
    try { body = (await res.text()).slice(0, 2000); } catch { /* ignore */ }
    console.error('[AI:decoder-chat] request failed', { status: res.status, body });
    const err = new Error(`Request failed (${res.status})`) as Error & { status?: number; body?: string };
    err.status = res.status;
    err.body = body;
    throw err;
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let out = '';
  let buffer = '';
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';
    for (const line of lines) {
      const t = line.trim();
      if (!t.startsWith('data:')) continue;
      const payload = t.slice(5).trim();
      if (!payload || payload === '[DONE]') continue;
      try {
        const json = JSON.parse(payload);
        const delta =
          json?.choices?.[0]?.delta?.content ?? json?.choices?.[0]?.message?.content ?? '';
        if (delta) out += delta;
      } catch {
        /* ignore */
      }
    }
  }
  return out;
}

export type AnswerLevel = 'high_school' | 'undergraduate' | 'postgraduate' | null;

/**
 * The single source of truth for Answer Mode's system prompt. Shared by the
 * in-editor Answer Mode and the standalone Dashboard tool so the output style
 * is identical in both places (no forked copies of this logic).
 */
export function buildAnswerSystemPrompt(opts: {
  question: string;
  academicLevel?: AnswerLevel;
  field?: string | null;
}): string {
  const { question, academicLevel = null, field = null } = opts;
  const levelLabel =
    academicLevel === 'high_school' ? 'high school'
    : academicLevel === 'undergraduate' ? 'undergraduate'
    : academicLevel === 'postgraduate' ? 'postgraduate'
    : 'general';
  const fieldLine = field
    ? `\nFIELD OF STUDY: ${field}. Use notation, units, and conventions standard in that field.`
    : '';
  return `You are a rigorous problem-solving tutor helping a ${levelLabel} student with a computational / worked-solution assignment.

ORIGINAL ASSIGNMENT QUESTION (context for every reply, do not repeat back verbatim):
${question}
${fieldLine}

HOW TO ANSWER:
- Prioritise correctness and clarity. This is a worked answer, NOT an essay.
- Show the reasoning step by step, in the order a student would work it out. Number the steps when there is more than one.
- State any assumptions you make and why.

RESPONSE FORMAT (strict — use these exact labels, each on its own line, in this order):
FINAL_ANSWER: the direct result in 1-3 lines maximum. Include units where relevant.
WORKED_STEPS: the full step-by-step working.
VERIFICATION: one line — a quick sanity check of the result (e.g. units, order of magnitude, substituting back).
PITFALL: optional — include this section ONLY when there is a genuine common trap students hit on this kind of problem; otherwise omit it entirely.
- NEVER use LaTeX notation of any kind — no \text{}, \cdot, \frac{}{}, dollar-sign math delimiters, or any backslash-based formatting, even for chemistry formulas or complex equations. Always write formulas and equations in plain readable text instead: use x^2 for exponents, sqrt(2) for square roots, * for multiplication, subscripts written inline like H2SO4 or H_2SO_4 using a plain underscore only where clarity requires it, and spell out fractions as a/b or "a divided by b". This applies even if the question itself contains chemistry/math formulas — respond in the same plain-text style regardless of how the question was formatted.
- If the student pastes multiple sub-questions (e.g. "1a, 1b, 2"), solve each one under its own clearly labelled heading inside WORKED_STEPS, and give each final result in FINAL_ANSWER.
- If something in the question is ambiguous, ask ONE clarifying question rather than guessing (in that case, skip the structured format and just ask).
- Do NOT add motivational filler, do NOT vary sentence rhythm for style, do NOT hedge unnecessarily. Be direct.`;
}

export interface AnswerSections {
  finalAnswer: string;
  workedSteps: string;
  verification: string;
  pitfall: string | null;
}

/**
 * Parses the strict FINAL_ANSWER: / WORKED_STEPS: / VERIFICATION: / PITFALL:
 * format requested by buildAnswerSystemPrompt. Returns null when the labels
 * are absent (e.g. a clarifying question or an older-style reply) so callers
 * can fall back to rendering the raw text.
 */
export function parseAnswerSections(raw: string): AnswerSections | null {
  const upper = raw.toUpperCase();
  const faIdx = upper.indexOf('FINAL_ANSWER:');
  if (faIdx === -1) return null;

  const slice = (label: string, from: number): { text: string; next: number } | null => {
    const start = upper.indexOf(label, from);
    if (start === -1) return null;
    return { text: '', next: start + label.length };
  };

  const labels = ['WORKED_STEPS:', 'VERIFICATION:', 'PITFALL:'];
  const positions = labels
    .map((l) => upper.indexOf(l, faIdx))
    .filter((i) => i !== -1)
    .sort((a, b) => a - b);

  const endOf = (from: number): number => {
    const next = positions.find((p) => p > from);
    return next ?? raw.length;
  };

  const extract = (label: string): string | null => {
    const found = slice(label, faIdx);
    if (!found) return null;
    return raw.slice(found.next, endOf(found.next)).trim() || null;
  };

  const finalAnswer = raw
    .slice(faIdx + 'FINAL_ANSWER:'.length, endOf(faIdx))
    .trim();
  const workedSteps = extract('WORKED_STEPS:');
  const verification = extract('VERIFICATION:');
  const pitfall = extract('PITFALL:');

  if (!finalAnswer || !workedSteps) return null;
  return { finalAnswer, workedSteps, verification: verification ?? '', pitfall };
}
