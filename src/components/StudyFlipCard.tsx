import { useId } from 'react';
import { RotateCcw, Sparkles } from 'lucide-react';
import { renderAiMarkdown } from '@/lib/renderAiMarkdown';

interface StudyFlipCardProps {
  question: string;
  answer: string;
  flipped: boolean;
  onFlip: () => void;
}

/** Both faces size the card, so long generated answers never overlap controls. */
export default function StudyFlipCard({ question, answer, flipped, onFlip }: StudyFlipCardProps) {
  const id = useId();
  return (
    <button
      type="button"
      className={`study-flip-card ${flipped ? 'is-flipped' : ''}`}
      onClick={onFlip}
      aria-label={flipped ? 'Show question' : 'Flip to see answer'}
      aria-pressed={flipped}
      aria-describedby={`${id}-${flipped ? 'answer' : 'question'}`}
    >
      <span className="study-flip-inner">
        <span className="study-flip-face study-flip-front" aria-hidden={flipped}>
          <span className="study-flip-label"><Sparkles size={14} /> Question</span>
          <span id={`${id}-question`} className="study-flip-text">{renderAiMarkdown(question)}</span>
          <span className="study-flip-hint"><RotateCcw size={13} /> Tap to flip</span>
        </span>
        <span className="study-flip-face study-flip-back" aria-hidden={!flipped}>
          <span className="study-flip-label"><Sparkles size={14} /> Answer</span>
          <span id={`${id}-answer`} className="study-flip-text">{renderAiMarkdown(answer)}</span>
          <span className="study-flip-hint"><RotateCcw size={13} /> Tap to see question</span>
        </span>
      </span>
    </button>
  );
}