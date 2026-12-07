import { useMemo, useState } from 'react';
import { detectPatterns, type PatternType } from '@/lib/coachPatterns';
import { generateTip } from '@/lib/coachTips';

/**
 * Landing-page "try it" playground. Everything here runs in the browser on
 * sample content — no sign-in, no AI calls, no cost. The Writing Coach tab
 * uses the real rule engine the Editor uses.
 */

type TabKey = 'flashcards' | 'coach' | 'answer' | 'summary';

const TABS: { key: TabKey; label: string }[] = [
  { key: 'flashcards', label: 'Flashcards' },
  { key: 'coach', label: 'Writing Coach' },
  { key: 'answer', label: 'Answer a Question' },
  { key: 'summary', label: 'Summarizer' },
];

const CARDS = [
  { q: 'What is photosynthesis?', a: 'The process plants use to turn sunlight, water and carbon dioxide into glucose and oxygen.' },
  { q: 'What does LIFO stand for in a stack?', a: 'Last In, First Out: the newest item added is the first one removed.' },
  { q: 'What is opportunity cost?', a: 'The value of the next best option you give up when you make a choice.' },
  { q: 'Define mitosis.', a: 'Cell division that produces two identical daughter cells, each with the same number of chromosomes.' },
];

const SAMPLE_TEXT =
  'In order to understand the results, it is important to note that the experiment was conducted by the students. Furthermore, the data was analysed carefully. Moreover, the findings show that the results were important, and the results suggest further study is needed due to the fact that the sample was small.';

const LABELS: Record<PatternType, string> = {
  passive_voice: 'Passive voice',
  wordy_phrase: 'Wordy phrase',
  weak_opener: 'Weak opener',
  complex_sentence: 'Long sentence',
  transition_density: 'Too many transitions',
  repetition: 'Repeated word',
};

const SUMMARY_SOURCE =
  'Climate change refers to long-term shifts in temperature and weather patterns. Since the 1800s, human activities, mainly burning coal, oil and gas, have been the main driver. These fuels release greenhouse gases that trap heat, causing rising sea levels, stronger storms, droughts and threats to food supply. Solutions include switching to renewable energy, improving efficiency and protecting forests.';

const SUMMARIES = {
  short: 'Human burning of fossil fuels since the 1800s is warming the planet, causing extreme weather and rising seas; renewables and protecting forests can help.',
  bullets: '• Long-term shift in temperature and weather\n• Main cause: burning coal, oil and gas\n• Effects: rising seas, storms, droughts, food risk\n• Fixes: renewable energy, efficiency, forests',
  study: 'Key term: greenhouse gases (trap heat).\nCause → effect: fossil fuels → warming → extreme weather.\nExam tip: link each effect back to the main cause.',
};

function Flashcards() {
  const [i, setI] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const card = CARDS[i];
  const go = (d: number) => { setFlipped(false); setI((p) => (p + d + CARDS.length) % CARDS.length); };
  return (
    <div className="lp-tp-flash">
      <button
        type="button"
        className={`lp-tp-card ${flipped ? 'is-flipped' : ''}`}
        onClick={() => setFlipped((f) => !f)}
        aria-label={flipped ? 'Show question' : 'Flip to see answer'}
      >
        <span className="lp-tp-card-inner">
          <span className="lp-tp-face lp-tp-front"><small>QUESTION</small>{card.q}<em>Tap to flip</em></span>
          <span className="lp-tp-face lp-tp-back"><small>ANSWER</small>{card.a}</span>
        </span>
      </button>
      <div className="lp-tp-row">
        <button type="button" className="lp-tp-chip" onClick={() => go(-1)}>← Prev</button>
        <span className="lp-tp-count">{i + 1} / {CARDS.length}</span>
        <button type="button" className="lp-tp-chip" onClick={() => go(1)}>Next →</button>
      </div>
    </div>
  );
}

function Coach() {
  const [text, setText] = useState(SAMPLE_TEXT);
  const [ran, setRan] = useState(false);
  const hits = useMemo(() => (ran ? detectPatterns(text) : {}), [ran, text]);
  const entries = Object.entries(hits) as [PatternType, NonNullable<(typeof hits)[PatternType]>][];

  const highlighted = useMemo(() => {
    const ranges = entries.flatMap(([, h]) => h.ranges ?? []).sort((a, b) => a.start - b.start);
    const out: (string | JSX.Element)[] = [];
    let pos = 0;
    ranges.forEach((r, k) => {
      if (r.start < pos) return;
      out.push(text.slice(pos, r.start));
      out.push(<mark key={k}>{text.slice(r.start, r.end)}</mark>);
      pos = r.end;
    });
    out.push(text.slice(pos));
    return out;
  }, [entries, text]);

  return (
    <div className="lp-tp-coach">
      {ran ? (
        <div className="lp-tp-text">{highlighted}</div>
      ) : (
        <textarea
          className="lp-tp-text"
          value={text}
          maxLength={1500}
          onChange={(e) => setText(e.target.value)}
          aria-label="Sample text for Writing Coach"
        />
      )}
      <div className="lp-tp-row">
        {ran ? (
          <button type="button" className="lp-tp-chip" onClick={() => setRan(false)}>Edit text</button>
        ) : (
          <button type="button" className="lp-tp-run" onClick={() => setRan(true)} disabled={!text.trim()}>Run Writing Coach</button>
        )}
        <span className="lp-tp-count">{ran ? `${entries.length} tip${entries.length === 1 ? '' : 's'} found` : 'Edit the text or use ours'}</span>
      </div>
      {ran && (
        <ul className="lp-tp-tips">
          {entries.length === 0 && <li>Looks clean! No common issues found.</li>}
          {entries.map(([type, hit], k) => (
            <li key={type} style={{ animationDelay: `${k * 90}ms` }}>
              <strong>{LABELS[type]}{hit.count > 1 ? ` ×${hit.count}` : ''}</strong>
              <span>{generateTip(type, hit).text}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Answer() {
  const [open, setOpen] = useState(false);
  return (
    <div className="lp-tp-answer">
      <div className="lp-tp-q">Q: A shop sells a jacket for K400 after a 20% discount. What was the original price?</div>
      <div className="lp-tp-final"><small>FINAL ANSWER</small>K500</div>
      <button type="button" className="lp-tp-chip" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        {open ? 'Hide steps ▲' : 'Show steps ▼'}
      </button>
      {open && (
        <ol className="lp-tp-steps">
          <li>After a 20% discount you pay 80% of the price.</li>
          <li>So 0.8 × original = K400.</li>
          <li>Original = 400 ÷ 0.8 = K500.</li>
          <li className="lp-tp-check">Sanity check: 20% of 500 is 100, and 500 − 100 = 400 ✓</li>
        </ol>
      )}
    </div>
  );
}

function Summary() {
  const [mode, setMode] = useState<keyof typeof SUMMARIES>('short');
  return (
    <div className="lp-tp-summary">
      <p className="lp-tp-source">{SUMMARY_SOURCE}</p>
      <div className="lp-tp-row lp-tp-modes">
        {(['short', 'bullets', 'study'] as const).map((m) => (
          <button key={m} type="button" className={`lp-tp-chip ${mode === m ? 'is-active' : ''}`} onClick={() => setMode(m)}>
            {m === 'short' ? 'Short' : m === 'bullets' ? 'Bullet points' : 'Study notes'}
          </button>
        ))}
      </div>
      <pre key={mode} className="lp-tp-out">{SUMMARIES[mode]}</pre>
    </div>
  );
}

export default function ToolPreview() {
  const [tab, setTab] = useState<TabKey>('flashcards');
  return (
    <div className="lp-tp">
      <div className="lp-tp-tabs" role="tablist">
        {TABS.map((t) => (
          <button key={t.key} type="button" role="tab" aria-selected={tab === t.key} className={`lp-tp-tab ${tab === t.key ? 'is-active' : ''}`} onClick={() => setTab(t.key)}>
            {t.label}
          </button>
        ))}
      </div>
      <div className="lp-tp-panel" key={tab}>
        {tab === 'flashcards' && <Flashcards />}
        {tab === 'coach' && <Coach />}
        {tab === 'answer' && <Answer />}
        {tab === 'summary' && <Summary />}
      </div>
      <p className="lp-tp-note">Sample preview. Sign up to use these tools on your own notes and assignments.</p>
    </div>
  );
}
