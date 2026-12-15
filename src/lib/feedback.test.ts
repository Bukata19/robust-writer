import { describe, expect, it } from 'vitest';
import { FEEDBACK_MAX, feedbackSendError, parseFeedback } from './feedback';

const base = { category: 'feature_request', sentiment: null, target_tool: 'general', contact_email: '' };

describe('feedback rules', () => {
  it('needs a message of 5 to 2000 characters, ignoring surrounding spaces', () => {
    expect(parseFeedback({ ...base, message: '  hey   ' }).ok).toBe(false);
    expect(parseFeedback({ ...base, message: 'x'.repeat(FEEDBACK_MAX + 1) }).ok).toBe(false);
    const ok = parseFeedback({ ...base, message: '  Add dark mode  ' });
    expect(ok.ok && ok.data.message).toBe('Add dark mode');
    expect(parseFeedback({ ...base, message: 'x'.repeat(FEEDBACK_MAX) }).ok).toBe(true);
  });

  it('keeps the reply email optional but rejects a broken one', () => {
    const empty = parseFeedback({ ...base, message: 'Great app', contact_email: '   ' });
    expect(empty.ok && empty.data.contact_email).toBe(null);
    const bad = parseFeedback({ ...base, message: 'Great app', contact_email: 'not-an-email' });
    expect(bad.ok === false && bad.errors.contact_email).toBeTruthy();
  });

  it('rejects a type or tool the app does not offer', () => {
    expect(parseFeedback({ ...base, message: 'Great app', category: 'spam' }).ok).toBe(false);
    expect(parseFeedback({ ...base, message: 'Great app', target_tool: 'nope' }).ok).toBe(false);
  });

  it('explains the hourly limit in plain words', () => {
    expect(feedbackSendError('feedback_rate_limit')).toMatch(/5 messages this hour/);
    expect(feedbackSendError('network')).toMatch(/not sent/);
  });
});
