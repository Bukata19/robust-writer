import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Layers,
  MessageCircle,
  Target,
} from "lucide-react";
import { format, parseISO } from "date-fns";
import {
  todayDate,
  type StudySession,
  type StudyTopic,
} from "@/lib/studyPlanner";
import {
  lessonExercise,
  lessonObjective,
  lessonSections,
  sessionKind,
  sessionStatus,
  type LessonRating,
} from "@/lib/studyLesson";
import { StatusChip } from "./PlanRoadmap";

const RATINGS: { value: LessonRating; label: string; note: string }[] = [
  { value: "got", label: "I got it", note: "Got it" },
  { value: "partly", label: "Partly", note: "Partly right" },
  { value: "missed", label: "Not yet", note: "Needs work" },
];

export default function LessonRoom({
  courseName,
  session,
  topic,
  saving,
  onBack,
  onSave,
  onAsk,
  onFlashcards,
  onTutor,
}: {
  courseName: string;
  session: StudySession;
  topic: StudyTopic;
  saving: boolean;
  /** Leave the lesson; `progress` is set when there is unsaved progress worth keeping. */
  onBack: (progress?: StudySession["progress"]) => void;
  onSave: (patch: Partial<StudySession>, leave: boolean) => void;
  onAsk: () => void;
  onFlashcards: () => void;
  onTutor: () => void;
}) {
  const sections = lessonSections(topic, session);
  const items = lessonExercise(topic);
  const saved = session.progress;
  const [ratings, setRatings] = useState<LessonRating[]>(
    (saved?.ratings ?? []).slice(0, items.length),
  );
  const [stage, setStage] = useState<"content" | "exercise" | "summary">(
    session.done || !saved || saved.section < sections.length
      ? "content"
      : ratings.length >= items.length
        ? "summary"
        : "exercise",
  );
  const [sec, setSec] = useState(
    session.done ? 0 : Math.min(saved?.section ?? 0, sections.length - 1),
  );
  const [revealed, setRevealed] = useState(false);
  const [answer, setAnswer] = useState("");
  const [extraReview, setExtraReview] = useState(true);
  const [touched, setTouched] = useState(false);

  const total = sections.length + items.length + 1;
  const position =
    stage === "content"
      ? sec + 1
      : stage === "exercise"
        ? sections.length + Math.min(ratings.length, items.length - 1) + 1
        : total;
  const progress = {
    section: stage === "content" ? sec : sections.length,
    ratings,
  };
  const item = items[Math.min(ratings.length, items.length - 1)];
  const weak = ratings.filter((r) => r !== "got").length;
  const section = sections[sec];
  const startExercise = () => {
    setTouched(true);
    setRevealed(false);
    setAnswer("");
    if (session.done && ratings.length >= items.length)
      return setStage("summary");
    if (ratings.length >= items.length) setRatings([]);
    setStage("exercise");
    if (!session.done)
      onSave(
        {
          progress: {
            section: sections.length,
            ratings: ratings.length >= items.length ? [] : ratings,
          },
        },
        false,
      );
  };
  const rate = (value: LessonRating) => {
    const next = [...ratings, value];
    setRatings(next);
    setRevealed(false);
    setAnswer("");
    if (next.length >= items.length) setStage("summary");
  };

  return (
    <div className="space-y-4" data-testid="lesson-room">
      <header className="sticky top-14 z-[5] -mx-4 px-4 py-3 bg-background/95 backdrop-blur-sm sm:static sm:mx-0 sm:px-0 sm:bg-transparent sm:backdrop-blur-none space-y-3">
        <div className="flex items-center justify-between gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={saving}
            onClick={() =>
              onBack(touched && !session.done ? progress : undefined)
            }
          >
            <ArrowLeft className="w-4 h-4 mr-1" />
            Back to roadmap
          </Button>
          <StatusChip status={sessionStatus(session, todayDate())} />
        </div>
        <div className="min-w-0">
          <p className="text-[11px] text-muted-foreground break-words">
            {courseName} · {sessionKind(session)} ·{" "}
            {format(parseISO(session.date), "EEE d MMM")} · {session.minutes}{" "}
            min
          </p>
          <h3 className="text-lg font-display font-semibold leading-snug break-words">
            {topic.title}
          </h3>
        </div>
        <div className="flex items-center gap-3">
          <div
            className="flex-1 h-1.5 bg-muted rounded-full overflow-hidden"
            role="progressbar"
            aria-label="Lesson progress"
            aria-valuemin={0}
            aria-valuemax={total}
            aria-valuenow={position}
          >
            <div
              className="h-full bg-primary transition-[width] duration-300 motion-reduce:transition-none"
              style={{ width: `${(100 * position) / total}%` }}
            />
          </div>
          <span className="text-[11px] text-muted-foreground whitespace-nowrap">
            Step {position} of {total}
          </span>
        </div>
      </header>

      {stage === "content" && (
        <div key={`c${sec}`} className="study-step space-y-4">
          {sec === 0 && (
            <div className="rounded-xl border border-primary/40 bg-primary/10 p-4 flex gap-3">
              <Target className="w-5 h-5 text-primary shrink-0 mt-0.5" />
              <p className="text-sm leading-relaxed">
                {lessonObjective(topic, session)}
              </p>
            </div>
          )}
          <article className="surface-card p-4 sm:p-6 space-y-3">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-primary">
              {section.label}
            </p>
            <h4 className="text-base font-display font-semibold">
              {section.heading}
            </h4>
            {section.items.length === 1 ? (
              <p className="text-sm leading-relaxed whitespace-pre-wrap break-words">
                {section.items[0]}
              </p>
            ) : (
              <ul className="space-y-2">
                {section.items.map((text, i) => (
                  <li
                    key={i}
                    className="rounded-lg bg-muted p-3 text-sm leading-relaxed break-words"
                  >
                    {text}
                  </li>
                ))}
              </ul>
            )}
          </article>
          <div className="flex flex-col-reverse sm:flex-row gap-2">
            {sec > 0 && (
              <Button variant="ghost" onClick={() => setSec(sec - 1)}>
                Previous
              </Button>
            )}
            {sec < sections.length - 1 ? (
              <Button
                size="lg"
                className="sm:ml-auto"
                onClick={() => {
                  setTouched(true);
                  setSec(sec + 1);
                }}
              >
                Next section
                <ArrowRight className="w-4 h-4 ml-2" />
              </Button>
            ) : (
              <Button size="lg" className="sm:ml-auto" onClick={startExercise}>
                {session.done && ratings.length >= items.length
                  ? "See my results"
                  : "Start exercise"}
                <ArrowRight className="w-4 h-4 ml-2" />
              </Button>
            )}
          </div>
        </div>
      )}

      {stage === "exercise" && (
        <div
          key={`e${ratings.length}${revealed}`}
          className="study-step space-y-4"
        >
          <article className="surface-card p-4 sm:p-6 space-y-4">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-primary">
              Exercise · Question {ratings.length + 1} of {items.length}
            </p>
            <h4 className="text-base font-display font-semibold leading-snug break-words">
              {item.prompt}
            </h4>
            {!revealed ? (
              <label className="block text-xs text-muted-foreground space-y-1.5">
                Type your answer, or say it out loud. It is only for you and is
                not saved.
                <textarea
                  aria-label="Your answer"
                  value={answer}
                  onChange={(e) => setAnswer(e.target.value)}
                  className="w-full min-h-[96px] rounded-lg bg-background border border-border p-2.5 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                />
              </label>
            ) : (
              <div className="space-y-3">
                {answer.trim() && (
                  <div className="rounded-lg bg-muted p-3">
                    <p className="text-[11px] text-muted-foreground mb-1">
                      Your answer
                    </p>
                    <p className="text-sm whitespace-pre-wrap break-words">
                      {answer}
                    </p>
                  </div>
                )}
                <div className="rounded-lg border border-primary/40 bg-primary/10 p-3">
                  <p className="text-[11px] font-semibold text-primary mb-1">
                    {item.answerLabel}
                  </p>
                  <p className="text-sm leading-relaxed whitespace-pre-wrap break-words">
                    {item.answer}
                  </p>
                </div>
                <p className="text-sm font-medium">
                  Compare the two. How did you do?
                </p>
              </div>
            )}
          </article>
          {!revealed ? (
            <Button
              size="lg"
              className="w-full sm:w-auto"
              onClick={() => setRevealed(true)}
            >
              Check my answer
            </Button>
          ) : (
            <div className="grid grid-cols-3 gap-2">
              {RATINGS.map((r) => (
                <Button
                  key={r.value}
                  size="lg"
                  variant={r.value === "got" ? "default" : "outline"}
                  className="px-2"
                  onClick={() => rate(r.value)}
                >
                  {r.label}
                </Button>
              ))}
            </div>
          )}
        </div>
      )}

      {stage === "summary" && (
        <div key="summary" className="study-step space-y-4">
          <article className="surface-card p-4 sm:p-6 space-y-4">
            <div className="flex items-center gap-3">
              <CheckCircle2 className="w-8 h-8 text-primary shrink-0 check-pop" />
              <div className="min-w-0">
                <h4 className="text-base font-display font-semibold">
                  {session.done ? "Lesson complete" : "Exercise finished"}
                </h4>
                <p className="text-sm text-muted-foreground">
                  {ratings.length
                    ? `You were confident on ${ratings.length - weak} of ${ratings.length}.`
                    : "No exercise answers were saved for this lesson."}
                </p>
              </div>
            </div>
            {ratings.length > 0 && (
              <ul className="space-y-2">
                {items.slice(0, ratings.length).map((q, i) => (
                  <li
                    key={i}
                    className={`rounded-lg border-l-4 bg-muted p-3 text-sm ${ratings[i] === "got" ? "border-l-primary" : ratings[i] === "partly" ? "border-l-warning" : "border-l-destructive"}`}
                  >
                    <p className="break-words">{q.prompt}</p>
                    <p className="text-[11px] text-muted-foreground mt-1">
                      {RATINGS.find((r) => r.value === ratings[i])?.note}
                    </p>
                  </li>
                ))}
              </ul>
            )}
            {!session.done && weak > 0 && (
              <label className="flex items-start gap-2 text-sm">
                <input
                  type="checkbox"
                  className="mt-1 accent-primary w-4 h-4"
                  checked={extraReview}
                  onChange={(e) => setExtraReview(e.target.checked)}
                />
                <span>
                  Add an extra review of this topic the next time I rebalance my
                  schedule
                </span>
              </label>
            )}
          </article>
          {session.done ? (
            <div className="flex flex-col sm:flex-row gap-2">
              <Button size="lg" onClick={() => onBack()}>
                Back to roadmap
              </Button>
              <Button
                variant="ghost"
                disabled={saving}
                onClick={() =>
                  onSave({ done: false, progress: undefined }, true)
                }
              >
                Mark as not done
              </Button>
            </div>
          ) : (
            <Button
              size="lg"
              className="w-full sm:w-auto"
              disabled={saving}
              onClick={() =>
                onSave(
                  {
                    done: true,
                    progress,
                    needsReview: weak > 0 ? extraReview : session.needsReview,
                  },
                  true,
                )
              }
            >
              <CheckCircle2 className="w-4 h-4 mr-2" />
              {saving ? "Saving…" : "Mark lesson complete"}
            </Button>
          )}
        </div>
      )}

      <section
        className="rounded-xl border border-border p-3 sm:p-4 space-y-2"
        aria-label="Help with this topic"
      >
        <p className="text-xs text-muted-foreground">
          Stuck on this topic? These open with the topic filled in. Nothing is
          sent to AI until you ask.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={onTutor}>
            <MessageCircle className="w-3 h-3 mr-1" />
            Quick Tutor
          </Button>
          <Button variant="outline" size="sm" onClick={onAsk}>
            <BookOpen className="w-3 h-3 mr-1" />
            Ask Question
          </Button>
          <Button variant="outline" size="sm" onClick={onFlashcards}>
            <Layers className="w-3 h-3 mr-1" />
            Make Flashcards
          </Button>
        </div>
      </section>
    </div>
  );
}
