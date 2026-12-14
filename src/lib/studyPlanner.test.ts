import { describe, it, expect } from "vitest";
import {
  buildStudySchedule,
  orderTopics,
  planCalendar,
  scheduleSchema,
  documentPlainText,
  type StudyTopic,
  type StudySettings,
} from "./studyPlanner";
const topic = (id = "a", patch: Partial<StudyTopic> = {}): StudyTopic => ({
  id,
  title: `Topic ${id}`,
  concepts: ["Definition"],
  source: "Cell division",
  minutes: 45,
  prerequisiteIds: [],
  priority: "practice",
  priorityReason: "Course notes",
  priorityEvidence: "",
  task: "Explain from memory.",
  questions: [{ question: "What is it?", answer: "A concept." }],
  mistake: "Check definitions.",
  explanation: "Use simple words.",
  difficult: false,
  ...patch,
});
const settings: StudySettings = {
  start: "2026-12-14",
  exam: "2027-01-20",
  days: [0, 1, 2, 3, 4, 5, 6],
  minutes: 180,
  time: "18:00",
};
describe("Study Planner rules", () => {
  it("schedules day 3, 7 and 21 reviews after learning", () => {
    const r = buildStudySchedule([topic()], settings);
    const reviews = r.sessions.filter((s) => s.reviewDay);
    expect(reviews.map((s) => s.date)).toEqual([
      "2026-12-17",
      "2026-12-21",
      "2027-01-04",
    ]);
  });
  it("keeps all tasks inside available days, daily capacity and before exam", () => {
    const r = buildStudySchedule([topic(), topic("b", { minutes: 200 })], {
      ...settings,
      days: [1, 3, 5],
      minutes: 60,
    });
    for (const date of new Set(r.sessions.map((s) => s.date))) {
      expect(
        r.sessions
          .filter((s) => s.date === date)
          .reduce((a, s) => a + s.minutes, 0),
      ).toBeLessThanOrEqual(60);
      expect([1, 3, 5]).toContain(new Date(date + "T12:00").getDay());
      expect(date < settings.exam).toBe(true);
    }
  });
  it("learns prerequisites first even when notes are unordered", () => {
    const b = topic("b", { prerequisiteIds: ["a"] });
    const r = buildStudySchedule([b, topic()], settings);
    expect(orderTopics([b, topic()]).map((t) => t.id)).toEqual(["a", "b"]);
    expect(
      r.sessions.findIndex((s) => s.topicId === "a" && s.kind === "learn"),
    ).toBeLessThan(
      r.sessions.findIndex((s) => s.topicId === "b" && s.kind === "learn"),
    );
  });
  it("rejects prerequisite loops and missing references", () => {
    expect(() =>
      orderTopics([
        topic("a", { prerequisiteIds: ["b"] }),
        topic("b", { prerequisiteIds: ["a"] }),
      ]),
    ).toThrow("loop");
    expect(() =>
      orderTopics([topic("a", { prerequisiteIds: ["missing"] })]),
    ).toThrow("missing");
  });
  it("reports every learning minute that does not fit rather than hiding topics", () => {
    const r = buildStudySchedule([topic("a", { minutes: 480 }), topic("b")], {
      ...settings,
      exam: "2026-12-15",
      minutes: 30,
    });
    expect(r.unscheduled).toContain(
      "Topic a: 450 minutes of learning do not fit.",
    );
    expect(r.unscheduled.some((s) => s.startsWith("Topic b:"))).toBe(true);
    expect(r.sessions.reduce((a, s) => a + s.minutes, 0)).toBe(30);
  });
  it("preserves completed sessions and redistributes only unfinished work", () => {
    const done = {
      id: "a-learn-0-0",
      topicId: "a",
      kind: "learn" as const,
      date: "2026-12-14",
      minutes: 20,
      done: true,
    };
    const r = buildStudySchedule([topic()], settings, [done], "2026-12-18");
    expect(r.sessions).toContainEqual(done);
    expect(
      r.sessions
        .filter((s) => s.kind === "learn")
        .reduce((a, s) => a + s.minutes, 0),
    ).toBe(45);
    expect(
      r.sessions.filter((s) => !s.done).every((s) => s.date >= "2026-12-18"),
    ).toBe(true);
  });
  it("brings reviews forward when exam is sooner with explicit warning", () => {
    const r = buildStudySchedule([topic()], {
      ...settings,
      exam: "2026-12-16",
    });
    expect(r.warnings.some((s) => s.includes("brought forward"))).toBe(true);
    expect(r.sessions.every((s) => s.date < "2026-12-16")).toBe(true);
  });
  it("invalid and nonfuture exam dates cannot generate schedules", () => {
    expect(
      scheduleSchema.safeParse({ ...settings, exam: settings.start }).success,
    ).toBe(false);
    expect(
      scheduleSchema.safeParse({ ...settings, exam: "2027-02-30" }).success,
    ).toBe(false);
    expect(scheduleSchema.safeParse({ ...settings, days: [] }).success).toBe(
      false,
    );
  });
  it("exports stable IDs, nonoverlapping times, reminders and escaped content", () => {
    const data = {
      settings,
      topics: [topic()],
      sessions: buildStudySchedule([topic()], settings).sessions,
      warnings: [],
      notes: "Notes",
      chat: [],
    };
    const calendar = planCalendar("plan-1", "Bio, 101", data);
    expect(calendar).toContain("UID:a-learn-0-0-plan-1@robassister");
    expect(calendar).toContain("SUMMARY:Bio\\, 101: Study Topic a");
    expect(calendar).toContain("TRIGGER:-PT10M");
    expect(calendar).toContain("DTSTART:20261214T180000");
    expect(calendar).toContain("DTEND:20261214T184500");
    expect(calendar).toMatch(/DTSTAMP:\d{8}T\d{6}Z/);
    expect(
      calendar
        .split("\r\n")
        .every((l) => new TextEncoder().encode(l).length <= 75),
    ).toBe(true);
  });
  it("rebalancing never reuses a retained non-first chunk ID", () => {
    const retained = {
      id: "a-learn-0-1",
      topicId: "a",
      kind: "learn" as const,
      date: "2026-12-15",
      minutes: 15,
      done: true,
    };
    const r = buildStudySchedule([topic()], settings, [retained], "2026-12-18");
    expect(new Set(r.sessions.map((s) => s.id)).size).toBe(r.sessions.length);
    expect(r.sessions.filter((s) => s.id === retained.id)).toEqual([retained]);
  });
  it("review flags on learning, review and unfinished sessions schedule another review", () => {
    for (const kind of ["learn", "review"] as const) {
      const prev = {
        id: `a-${kind}-0-4`,
        topicId: "a",
        kind,
        date: "2026-12-14",
        minutes: 15,
        done: kind === "review",
        needsReview: true,
      };
      const r = buildStudySchedule([topic()], settings, [prev], "2026-12-18");
      expect(
        r.sessions.some(
          (s) =>
            s.kind === "review" && s.reviewDay === 0 && s.date === "2026-12-18",
        ),
      ).toBe(true);
    }
  });
  it("late calendar starts cannot roll work into unavailable or exam days", () => {
    expect(
      scheduleSchema.safeParse({ ...settings, time: "23:30" }).success,
    ).toBe(false);
    expect(
      scheduleSchema.safeParse({ ...settings, time: "21:00" }).success,
    ).toBe(true);
  });
  it("extracts saved document paragraphs with boundaries", () => {
    expect(
      documentPlainText({
        type: "doc",
        content: [
          { type: "paragraph", content: [{ text: "First" }] },
          { type: "paragraph", content: [{ text: "Second" }] },
        ],
      }),
    ).toBe("First\nSecond");
  });
});
