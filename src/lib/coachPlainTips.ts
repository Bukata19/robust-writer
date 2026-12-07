// Plain-English "what to change" guidance for each Writing Coach pattern.
// Used by the Coach panel's "Check my writing" scan. Short words, one
// clear action, and a before/after example — no grammar jargon.

import type { PatternType } from './coachPatterns';

export interface PlainTip {
  label: string;
  /** Exactly what the student should do. */
  fix: string;
  before: string;
  after: string;
}

export const PLAIN_TIPS: Record<PatternType, PlainTip> = {
  passive_voice: {
    label: 'Say who did it',
    fix: 'This sentence hides who is doing the action. Put the person or thing doing it at the start.',
    before: 'The survey was carried out by the students.',
    after: 'The students carried out the survey.',
  },
  wordy_phrase: {
    label: 'Use fewer words',
    fix: 'This phrase is longer than it needs to be. Swap it for a shorter word with the same meaning.',
    before: 'Due to the fact that it rained…',
    after: 'Because it rained…',
  },
  weak_opener: {
    label: 'Start with the main point',
    fix: 'Starting with "There is", "There are" or "It is" delays your point. Start with the real subject instead.',
    before: 'There are many reasons why the plan failed.',
    after: 'The plan failed for several reasons.',
  },
  complex_sentence: {
    label: 'Split this long sentence',
    fix: 'This sentence is very long and hard to follow. Break it into two or three shorter sentences.',
    before: 'The project was late because the team had no plan and the budget was cut and staff left.',
    after: 'The project was late. The team had no plan, the budget was cut, and staff left.',
  },
  transition_density: {
    label: 'Too many linking words',
    fix: 'Words like "However", "Furthermore" and "Moreover" appear too often here. Remove some — your ideas still connect without them.',
    before: 'Furthermore, prices rose. Moreover, demand fell.',
    after: 'Prices rose, and demand fell.',
  },
  repetition: {
    label: 'Repeated word',
    fix: 'You use this word several times close together. Replace some with a different word or rephrase the sentence.',
    before: 'The study shows the study group improved, so the study worked.',
    after: 'The results show the group improved, so the method worked.',
  },
};
