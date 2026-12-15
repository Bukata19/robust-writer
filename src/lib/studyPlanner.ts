import { z } from "zod";
import {
  addDays,
  format,
  parseISO,
  differenceInCalendarDays,
  isValid,
} from "date-fns";

export const STUDY_MAX_CHARS = 24000;
export const topicSchema = z.object({
  id: z.string().min(1).max(80),
  title: z.string().trim().min(1).max(160),
  concepts: z.array(z.string().max(500)).max(10),
  source: z.string().max(2000),
  minutes: z.number().int().min(15).max(480),
  prerequisiteIds: z.array(z.string().max(80)).max(40),
  priority: z.enum(["foundation", "practice", "priority"]),
  priorityReason: z.string().max(500),
  priorityEvidence: z.string().max(500).default(""),
  task: z.string().max(1000),
  questions: z
    .array(
      z.object({ question: z.string().max(500), answer: z.string().max(1000) }),
    )
    .max(3),
  mistake: z.string().max(700),
  explanation: z.string().max(700),
  difficult: z.boolean().default(false),
});
export type StudyTopic = z.infer<typeof topicSchema>;
export const topicResultSchema = z.object({
  topics: z.array(topicSchema).min(1).max(40),
  warnings: z.array(z.string().max(1000)).max(10),
});
const dateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine(
    (v) => isValid(parseISO(v)) && format(parseISO(v), "yyyy-MM-dd") === v,
    "Choose a valid date",
  );
export const scheduleSchema = z
  .object({
    start: dateSchema,
    exam: dateSchema,
    days: z.array(z.number().int().min(0).max(6)).min(1).max(7),
    minutes: z.number().int().min(30).max(360),
    time: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/),
  })
  .refine(
    (v) =>
      v.exam > v.start &&
      differenceInCalendarDays(parseISO(v.exam), parseISO(v.start)) <= 366,
    "Exam must be after start and within one year",
  )
  .refine((v) => {
    const [h, m] = v.time.split(":").map(Number);
    return h * 60 + m + v.minutes <= 1440;
  }, "Choose an earlier start time: study sessions must finish before midnight.");
export type StudySettings = z.infer<typeof scheduleSchema>;
export interface StudySession {
  id: string;
  topicId: string;
  date: string;
  minutes: number;
  kind: "learn" | "review";
  reviewDay?: number;
  done: boolean;
  needsReview?: boolean;
  /** Where the student stopped inside the lesson, and their self-check ratings. */
  progress?: { section: number; ratings: ("got" | "partly" | "missed")[] };
}
export interface StudyPlanData {
  settings: StudySettings;
  topics: StudyTopic[];
  sessions: StudySession[];
  warnings: string[];
  notes: string;
  chat: { role: "user" | "assistant"; content: string }[];
  tutorTopicId?: string;
}
export const todayDate = () => format(new Date(), "yyyy-MM-dd");

/** Stable prerequisite order. Invalid graphs are rejected, never silently reordered. */
export function orderTopics(topics: StudyTopic[]) {
  const byId = new Map(topics.map((t) => [t.id, t]));
  if (byId.size !== topics.length)
    throw new Error("Each topic needs a unique ID.");
  const ordered: StudyTopic[] = [],
    active = new Set<string>(),
    visited = new Set<string>();
  const visit = (t: StudyTopic) => {
    if (active.has(t.id))
      throw new Error(
        "Topic prerequisites form a loop. Remove the conflicting prerequisite.",
      );
    if (visited.has(t.id)) return;
    active.add(t.id);
    for (const id of t.prerequisiteIds) {
      const p = byId.get(id);
      if (!p) throw new Error("A topic refers to a missing prerequisite.");
      visit(p);
    }
    active.delete(t.id);
    visited.add(t.id);
    ordered.push(t);
  };
  topics.forEach(visit);
  return ordered;
}

/** No AI needed: schedule all learning/review work within capacity, report overflow explicitly. */
export function buildStudySchedule(
  topics: StudyTopic[],
  settings: StudySettings,
  previous: StudySession[] = [],
  from = settings.start,
) {
  scheduleSchema.parse(settings);
  const ordered = orderTopics(topics),
    dates: string[] = [];
  for (
    let d = parseISO(from > settings.start ? from : settings.start);
    format(d, "yyyy-MM-dd") < settings.exam;
    d = addDays(d, 1)
  ) {
    if (settings.days.includes(d.getDay())) dates.push(format(d, "yyyy-MM-dd"));
  }
  const sessions = previous.filter((s) => s.done).map((s) => ({ ...s }));
  const reservedIds = new Set(sessions.map((s) => s.id));
  const extraReview = new Set(
    previous.filter((s) => s.needsReview).map((s) => s.topicId),
  );
  const used = new Map<string, number>();
  sessions.forEach((s) =>
    used.set(s.date, (used.get(s.date) ?? 0) + s.minutes),
  );
  const warnings: string[] = [],
    unscheduled: string[] = [];
  const finish = new Map<string, string>();
  let shortMinutes = 0;
  let cursor = dates[0] ?? settings.exam;
  /** Fill `amount` minutes using `candidates` in the order given; report what does not fit. */
  const allocate = (
    topic: StudyTopic,
    kind: "learn" | "review",
    amount: number,
    candidates: string[],
    reviewDay?: number,
  ) => {
    let left = amount,
      end = "";
    for (const date of candidates) {
      if (!left) break;
      const n = Math.min(left, settings.minutes - (used.get(date) ?? 0));
      if (n <= 0) continue;
      let count = 0;
      while (reservedIds.has(`${topic.id}-${kind}-${reviewDay ?? 0}-${count}`))
        count++;
      const id = `${topic.id}-${kind}-${reviewDay ?? 0}-${count}`;
      reservedIds.add(id);
      sessions.push({
        id,
        topicId: topic.id,
        kind,
        reviewDay,
        date,
        minutes: n,
        done: false,
      });
      used.set(date, (used.get(date) ?? 0) + n);
      left -= n;
      if (date > end) end = date;
    }
    shortMinutes += left;
    if (left)
      unscheduled.push(
        `${topic.title}: ${left} minutes of ${kind === "learn" ? "learning" : `day ${reviewDay} review`} do not fit.`,
      );
    return left ? "" : end || candidates[0] || settings.exam;
  };
  const onOrAfter = (date: string) => dates.filter((d) => d >= date);
  for (const t of ordered) {
    const done = sessions.filter(
      (s) => s.topicId === t.id && s.kind === "learn",
    );
    const need = Math.max(
      0,
      t.minutes - done.reduce((a, s) => a + s.minutes, 0),
    );
    if (t.prerequisiteIds.some((id) => !finish.has(id))) {
      unscheduled.push(`${t.title}: prerequisite learning does not fit.`);
      shortMinutes += t.minutes;
      continue;
    }
    const earliest = [cursor, ...t.prerequisiteIds.map((id) => finish.get(id)!)]
      .sort()
      .at(-1)!;
    const end = need
      ? allocate(t, "learn", need, onOrAfter(earliest))
      : done
          .map((s) => s.date)
          .sort()
          .at(-1) || earliest;
    if (!end) continue;
    finish.set(t.id, end);
    cursor = end;
    for (const offset of [3, 7, 21]) {
      const completed = sessions
        .filter(
          (s) =>
            s.topicId === t.id && s.kind === "review" && s.reviewDay === offset,
        )
        .reduce((a, s) => a + s.minutes, 0);
      const target = format(addDays(parseISO(end), offset), "yyyy-MM-dd");
      // Prefer the target day or later. If that is full or past the exam, bring the
      // review forward to the latest free study time after learning finished.
      const before = sessions.length;
      allocate(
        t,
        "review",
        Math.max(0, (t.difficult ? 25 : 15) - completed),
        [
          ...onOrAfter(target),
          ...dates.filter((d) => d >= end && d < target).reverse(),
        ],
        offset,
      );
      if (sessions.slice(before).some((s) => s.date < target))
        warnings.push(
          `${t.title}: day ${offset} review brought forward to fit before the exam.`,
        );
    }
    if (extraReview.has(t.id)) {
      const end = allocate(t, "review", 15, onOrAfter(from), 0);
      if (end)
        sessions
          .filter((s) => s.topicId === t.id)
          .forEach((s) => {
            s.needsReview = false;
          });
    }
  }
  // Use remaining final-day capacity for mixed recall, without displacing learning.
  if (!unscheduled.length && dates.length) {
    const final = dates.at(-1)!;
    for (const t of ordered) {
      const available = settings.minutes - (used.get(final) ?? 0);
      if (available < 10) break;
      allocate(t, "review", Math.min(15, available), [final], 0);
    }
  }
  return {
    sessions: sessions.sort(
      (a, b) =>
        a.date.localeCompare(b.date) ||
        ordered.findIndex((t) => t.id === a.topicId) -
          ordered.findIndex((t) => t.id === b.topicId) ||
        (a.kind === b.kind ? 0 : a.kind === "learn" ? -1 : 1),
    ),
    warnings: [...new Set(warnings)],
    unscheduled,
    shortMinutes,
  };
}

/** Smallest daily study time (15-minute steps, max 6 hours) that fits every session, or null. */
export function suggestDailyMinutes(
  topics: StudyTopic[],
  settings: StudySettings,
  previous: StudySession[] = [],
  from = settings.start,
) {
  for (let m = Math.ceil((settings.minutes + 1) / 15) * 15; m <= 360; m += 15) {
    const next = { ...settings, minutes: m };
    if (!scheduleSchema.safeParse(next).success) return null;
    try {
      if (!buildStudySchedule(topics, next, previous, from).unscheduled.length)
        return m;
    } catch {
      return null;
    }
  }
  return null;
}

export function planCalendar(
  planId: string,
  course: string,
  data: StudyPlanData,
) {
  const escape = (s: string) =>
    s
      .replace(/\\/g, "\\\\")
      .replace(/\r?\n/g, "\\n")
      .replace(/,/g, "\\,")
      .replace(/;/g, "\\;");
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//RobAssister//Study Planner//EN",
    "CALSCALE:GREGORIAN",
  ];
  const offsets = new Map<string, number>();
  for (const s of data.sessions.filter((s) => !s.done)) {
    const t = data.topics.find((t) => t.id === s.topicId);
    if (!t) continue;
    const [hour, minute] = data.settings.time.split(":").map(Number);
    const offset = offsets.get(s.date) ?? 0;
    const start = parseISO(`${s.date}T00:00:00`);
    start.setHours(hour, minute + offset);
    const end = new Date(start.getTime() + s.minutes * 60000);
    offsets.set(s.date, offset + s.minutes);
    lines.push(
      "BEGIN:VEVENT",
      `UID:${s.id}-${planId}@robassister`,
      `DTSTAMP:${new Date()
        .toISOString()
        .replace(/[-:]/g, "")
        .replace(/\.\d{3}Z$/, "Z")}`,
      `DTSTART:${format(start, "yyyyMMdd'T'HHmmss")}`,
      `DTEND:${format(end, "yyyyMMdd'T'HHmmss")}`,
      `SUMMARY:${escape(`${course}: ${s.kind === "review" ? "Review" : "Study"} ${t.title}`)}`,
      `DESCRIPTION:${escape(t.task)}`,
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      "TRIGGER:-PT10M",
      `DESCRIPTION:${escape(t.title)}`,
      "END:VALARM",
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  // RFC 5545 folding measured in UTF-8 bytes, not characters.
  return (
    lines
      .flatMap((line) => {
        const folded: string[] = [];
        let part = "";
        for (const c of line) {
          if (new TextEncoder().encode(part + c).length > 73) {
            folded.push(part);
            part = " " + c;
          } else part += c;
        }
        folded.push(part);
        return folded;
      })
      .join("\r\n") + "\r\n"
  );
}

export function documentPlainText(node: unknown): string {
  if (!node || typeof node !== "object") return "";
  const n = node as { text?: string; content?: unknown[]; type?: string };
  if (typeof n.text === "string") return n.text;
  return (n.content ?? [])
    .map(documentPlainText)
    .join(
      ["doc", "bulletList", "orderedList", "listItem"].includes(n.type ?? "")
        ? "\n"
        : "",
    );
}
