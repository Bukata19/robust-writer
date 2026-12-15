import { describe, it, expect } from "vitest";
import {
  sessionStatus,
  nextSession,
  planStats,
  lessonSections,
  lessonExercise,
  splitText,
} from "./studyLesson";
import {
  buildStudySchedule,
  suggestDailyMinutes,
  type StudySession,
  type StudyTopic,
} from "./studyPlanner";

const topic = (id = "a", patch: Partial<StudyTopic> = {}): StudyTopic => ({
  id,
  title: `Topic ${id}`,
  concepts: ["One", "Two", "Three", "Four"],
  source: "Cell division makes new cells.",
  minutes: 45,
  prerequisiteIds: [],
  priority: "practice",
  priorityReason: "",
  priorityEvidence: "",
  task: "Explain from memory.",
  questions: [{ question: "What is it?", answer: "A concept." }],
  mistake: "Check definitions.",
  explanation: "Use simple words.",
  difficult: false,
  ...patch,
});
const session = (patch: Partial<StudySession> = {}): StudySession => ({
  id: "s",
  topicId: "a",
  date: "2026-12-15",
  minutes: 30,
  kind: "learn",
  done: false,
  ...patch,
});

describe("lesson status and continue", () => {
  it("labels done, in progress, today, upcoming and missed lessons", () => {
    const today = "2026-12-15";
    expect(sessionStatus(session({ done: true }), today)).toBe("done");
    expect(
      sessionStatus(session({ progress: { section: 1, ratings: [] } }), today),
    ).toBe("progress");
    expect(sessionStatus(session(), today)).toBe("today");
    expect(sessionStatus(session({ date: "2026-12-16" }), today)).toBe(
      "upcoming",
    );
    expect(sessionStatus(session({ date: "2026-12-14" }), today)).toBe(
      "missed",
    );
  });
  it("continue opens a started lesson first, then the earliest unfinished one", () => {
    const a = session({ id: "a", date: "2026-12-14", done: true });
    const b = session({ id: "b", date: "2026-12-15" });
    const c = session({
      id: "c",
      date: "2026-12-16",
      progress: { section: 0, ratings: [] },
    });
    expect(nextSession([c, b, a])?.id).toBe("c");
    expect(nextSession([b, a])?.id).toBe("b");
    expect(nextSession([a])).toBeNull();
  });
  it("counts sessions done and study time remaining", () => {
    expect(
      planStats([
        session({ done: true }),
        session({ minutes: 45 }),
        session({ minutes: 30 }),
      ]),
    ).toEqual({ done: 1, total: 3, percent: 33, minutesLeft: 75 });
  });
});

describe("lesson content", () => {
  it("shows at most three key ideas per section and drops nothing", () => {
    const sections = lessonSections(topic(), session());
    const ideas = sections.filter((s) => s.label.startsWith("Key ideas"));
    expect(ideas.map((s) => s.items)).toEqual([
      ["One", "Two", "Three"],
      ["Four"],
    ]);
    expect(sections.flatMap((s) => s.items)).toEqual(
      expect.arrayContaining([
        "Explain from memory.",
        "Check definitions.",
        "Cell division makes new cells.",
      ]),
    );
  });
  it("splits long notes into short pieces without losing words", () => {
    const text = Array.from(
      { length: 30 },
      (_, i) => `Sentence number ${i} about cells.`,
    ).join(" ");
    const parts = splitText(text);
    expect(parts.length).toBeGreaterThan(1);
    expect(parts.every((p) => p.length <= 420)).toBe(true);
    expect(parts.join(" ")).toBe(text);
  });
  it("always ends a lesson with an exercise, even for topics without questions", () => {
    expect(lessonExercise(topic()).length).toBe(2);
    expect(
      lessonExercise(topic("b", { questions: [], explanation: "" })).length,
    ).toBe(1);
  });
});

describe("plans that are too tight", () => {
  const eight = Array.from({ length: 8 }, (_, i) => topic(`t${i}`));
  const tight = {
    start: "2026-12-15",
    exam: "2027-01-12",
    days: [1, 3, 5],
    minutes: 60,
    time: "18:00",
  };
  it("fits a full plan by bringing late reviews forward across free days", () => {
    const r = buildStudySchedule(eight, tight);
    expect(r.unscheduled).toEqual([]);
    for (const date of new Set(r.sessions.map((s) => s.date)))
      expect(
        r.sessions
          .filter((s) => s.date === date)
          .reduce((a, s) => a + s.minutes, 0),
      ).toBeLessThanOrEqual(60);
    for (const t of eight) {
      const learnt = r.sessions
        .filter((s) => s.topicId === t.id && s.kind === "learn")
        .map((s) => s.date)
        .sort()
        .at(-1)!;
      for (const rv of r.sessions.filter(
        (s) => s.topicId === t.id && s.kind === "review",
      ))
        expect(rv.date >= learnt).toBe(true);
    }
  });
  it("reports how much time is missing and suggests daily minutes that fit", () => {
    const ten = [...eight, topic("t8"), topic("t9")];
    const r = buildStudySchedule(ten, tight);
    expect(r.unscheduled.length).toBeGreaterThan(0);
    expect(r.shortMinutes).toBeGreaterThan(0);
    const m = suggestDailyMinutes(ten, tight)!;
    expect(m).toBeGreaterThan(60);
    expect(
      buildStudySchedule(ten, { ...tight, minutes: m }).unscheduled,
    ).toEqual([]);
    expect(
      buildStudySchedule(ten, { ...tight, minutes: m - 15 }).unscheduled.length,
    ).toBeGreaterThan(0);
  });
});
