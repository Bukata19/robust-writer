import { format, parseISO, startOfWeek } from "date-fns";
import type { StudySession, StudyTopic } from "./studyPlanner";

export type LessonStatus =
  "done" | "progress" | "today" | "upcoming" | "missed";
export type LessonRating = "got" | "partly" | "missed";

export const STATUS_LABEL: Record<LessonStatus, string> = {
  done: "Done",
  progress: "In progress",
  today: "Today",
  upcoming: "Upcoming",
  missed: "Missed",
};

export function sessionStatus(s: StudySession, today: string): LessonStatus {
  if (s.done) return "done";
  if (s.progress) return "progress";
  if (s.date === today) return "today";
  return s.date < today ? "missed" : "upcoming";
}

/** The lesson "Continue" opens: a started lesson first, otherwise the earliest unfinished one. */
export function nextSession(sessions: StudySession[]) {
  const open = [...sessions]
    .filter((s) => !s.done)
    .sort((a, b) => a.date.localeCompare(b.date));
  return open.find((s) => s.progress) ?? open[0] ?? null;
}

export function planStats(sessions: StudySession[]) {
  const done = sessions.filter((s) => s.done).length;
  return {
    done,
    total: sessions.length,
    percent: sessions.length ? Math.round((100 * done) / sessions.length) : 0,
    minutesLeft: sessions
      .filter((s) => !s.done)
      .reduce((a, s) => a + s.minutes, 0),
  };
}

export const formatMinutes = (m: number) =>
  m < 60
    ? `${m} min`
    : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ""}`;

export const weekKey = (date: string) =>
  format(startOfWeek(parseISO(date), { weekStartsOn: 1 }), "yyyy-MM-dd");

export const sessionKind = (s: StudySession) =>
  s.kind === "learn"
    ? "Learn"
    : s.reviewDay
      ? `Day ${s.reviewDay} review`
      : "Mixed practice";

export function lessonObjective(t: StudyTopic, s: StudySession) {
  const n = t.questions.length;
  const test = n
    ? ` and answer ${n} self-test question${n > 1 ? "s" : ""} without your notes`
    : "";
  return s.kind === "learn"
    ? `By the end of this lesson, you'll be able to explain ${t.title} in your own words${test}.`
    : `By the end of this review, you'll know how much of ${t.title} you still remember, and which parts need another look.`;
}

export interface LessonSection {
  label: string;
  heading: string;
  items: string[];
}

/** Break long text into short pieces at sentence ends, so no card is a wall of text. */
export function splitText(text: string, max = 420) {
  const parts: string[] = [];
  let part = "";
  for (const sentence of text.trim().split(/(?<=[.!?])\s+|\n+/)) {
    if (!sentence.trim()) continue;
    if (part && (part + " " + sentence).length > max) {
      parts.push(part);
      part = sentence.trim();
    } else part = part ? `${part} ${sentence.trim()}` : sentence.trim();
  }
  if (part) parts.push(part);
  return parts;
}

/** One idea per section. Nothing from the topic is left out. */
export function lessonSections(
  t: StudyTopic,
  s: StudySession,
): LessonSection[] {
  const out: LessonSection[] = [];
  const numbered = (label: string, heading: string, groups: string[][]) =>
    groups.forEach((items, i) =>
      out.push({
        label:
          groups.length > 1 ? `${label} ${i + 1} of ${groups.length}` : label,
        heading,
        items,
      }),
    );
  const ideas = t.concepts.filter((c) => c.trim());
  const ideaGroups: string[][] = [];
  for (let i = 0; i < ideas.length; i += 3)
    ideaGroups.push(ideas.slice(i, i + 3));
  if (s.kind === "learn") {
    if (t.task.trim())
      out.push({
        label: "Your task",
        heading: "What to do in this lesson",
        items: [t.task.trim()],
      });
    numbered("Key ideas", "The main ideas to understand", ideaGroups);
    numbered(
      "From your notes",
      "What your notes say",
      splitText(t.source).map((p) => [p]),
    );
  } else {
    out.push({
      label: "Recall first",
      heading: "Close your notes",
      items: [
        `Write down or say out loud everything you remember about ${t.title}. Don't worry about gaps — finding them is the point.`,
      ],
    });
    numbered("Check yourself", "Did you remember these ideas?", ideaGroups);
  }
  if (s.kind === "learn" && !out.length)
    out.push({
      label: "Your task",
      heading: "What to do in this lesson",
      items: [
        `Read your notes on ${t.title}, then close them and explain the main idea from memory.`,
      ],
    });
  if (t.mistake.trim())
    out.push({
      label: "Watch out",
      heading: "A common mistake (general advice)",
      items: [t.mistake.trim()],
    });
  return out;
}

export interface ExerciseItem {
  prompt: string;
  answer: string;
  answerLabel: string;
}

export function lessonExercise(t: StudyTopic): ExerciseItem[] {
  const items: ExerciseItem[] = t.questions
    .filter((q) => q.question.trim())
    .map((q) => ({
      prompt: q.question,
      answer: q.answer || "No suggested answer was saved. Check your notes.",
      answerLabel: "Suggested answer",
    }));
  if (t.explanation.trim() || !items.length)
    items.push({
      prompt:
        t.explanation.trim() ||
        `Explain ${t.title} in three simple sentences, as if to a friend.`,
      answer:
        t.concepts.filter((c) => c.trim()).join("\n") ||
        "Compare what you said with your notes.",
      answerLabel: "Your explanation should cover",
    });
  return items;
}
