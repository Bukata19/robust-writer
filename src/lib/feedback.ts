import { z } from 'zod';

/** Limits mirror the database rules on user_feedback. */
export const FEEDBACK_MIN = 5;
export const FEEDBACK_MAX = 2000;

export const FEEDBACK_CATEGORIES = [
  { id: 'feature_request', label: 'New idea' },
  { id: 'improvement', label: 'Improve something' },
  { id: 'bug_report', label: 'Something broke' },
  { id: 'other', label: 'Other' },
] as const;

export const FEEDBACK_SENTIMENTS = [
  { id: 'love', label: 'Love it' },
  { id: 'neutral', label: "It's okay" },
  { id: 'bad', label: 'Needs work' },
] as const;

export const FEEDBACK_TOOLS = [
  { id: 'general', label: 'Whole app' },
  { id: 'study_planner', label: 'Study Planner' },
  { id: 'editor', label: 'Editor' },
  { id: 'chat', label: 'AI Chat' },
  { id: 'humanizer', label: 'Humanizer' },
  { id: 'coach', label: 'Writing Coach' },
  { id: 'polish', label: 'Writing Polish' },
  { id: 'decoder', label: 'Assignment Decoder' },
  { id: 'flashcards', label: 'Flashcards' },
  { id: 'summarizer', label: 'Summarizer' },
] as const;

export type FeedbackCategory = (typeof FEEDBACK_CATEGORIES)[number]['id'];
export type FeedbackSentiment = (typeof FEEDBACK_SENTIMENTS)[number]['id'];
export type FeedbackTool = (typeof FEEDBACK_TOOLS)[number]['id'];

const ids = <T extends readonly { id: string }[]>(list: T) =>
  list.map((item) => item.id) as [T[number]['id'], ...T[number]['id'][]];

export const feedbackSchema = z.object({
  category: z.enum(ids(FEEDBACK_CATEGORIES)),
  sentiment: z.enum(ids(FEEDBACK_SENTIMENTS)).nullable(),
  target_tool: z.enum(ids(FEEDBACK_TOOLS)),
  message: z
    .string()
    .trim()
    .min(FEEDBACK_MIN, `Write at least ${FEEDBACK_MIN} characters.`)
    .max(FEEDBACK_MAX, `Keep it under ${FEEDBACK_MAX} characters.`),
  contact_email: z
    .string()
    .trim()
    .max(255, 'That email is too long.')
    .email('That email does not look right.')
    .nullable(),
});

export type FeedbackInput = z.infer<typeof feedbackSchema>;

/** Turns form values into a row that passes the database rules, or field errors. */
export function parseFeedback(values: {
  category: string;
  sentiment: string | null;
  target_tool: string;
  message: string;
  contact_email: string;
}): { ok: true; data: FeedbackInput } | { ok: false; errors: Partial<Record<keyof FeedbackInput, string>> } {
  const result = feedbackSchema.safeParse({
    ...values,
    contact_email: values.contact_email.trim() ? values.contact_email : null,
  });
  if (result.success) return { ok: true, data: result.data };
  const errors: Partial<Record<keyof FeedbackInput, string>> = {};
  for (const issue of result.error.issues) {
    const key = issue.path[0] as keyof FeedbackInput;
    if (!errors[key]) errors[key] = issue.message;
  }
  return { ok: false, errors };
}

/** Plain-language reason a send failed. */
export function feedbackSendError(message: string | undefined): string {
  if (message?.includes('feedback_rate_limit')) {
    return "You've sent 5 messages this hour. Please try again a bit later.";
  }
  return 'Your feedback was not sent. Check your connection and try again.';
}

export const labelFor = (list: readonly { id: string; label: string }[], id: string | null) =>
  list.find((item) => item.id === id)?.label ?? null;
