import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Circle,
  CircleDot,
  Download,
  Play,
  RefreshCw,
  Settings2,
} from "lucide-react";
import { format, parseISO, addDays } from "date-fns";
import {
  todayDate,
  type StudyPlanData,
  type StudySettings,
} from "@/lib/studyPlanner";
import {
  STATUS_LABEL,
  formatMinutes,
  nextSession,
  planStats,
  sessionKind,
  sessionStatus,
  weekKey,
  type LessonStatus,
} from "@/lib/studyLesson";
import StudySetupFields from "./StudySetupFields";

export const STATUS_STYLE: Record<
  LessonStatus,
  { chip: string; edge: string; icon: string; Icon: typeof Circle }
> = {
  done: {
    chip: "bg-primary/15 border-primary/40",
    edge: "border-l-primary",
    icon: "text-primary",
    Icon: CheckCircle2,
  },
  progress: {
    chip: "bg-secondary border-primary/60",
    edge: "border-l-primary/60",
    icon: "text-primary",
    Icon: CircleDot,
  },
  today: {
    chip: "bg-warning/15 border-warning/60",
    edge: "border-l-warning",
    icon: "text-warning",
    Icon: CalendarClock,
  },
  upcoming: {
    chip: "bg-muted border-border",
    edge: "border-l-border",
    icon: "text-muted-foreground",
    Icon: Circle,
  },
  missed: {
    chip: "bg-destructive/10 border-destructive/50",
    edge: "border-l-destructive",
    icon: "text-destructive",
    Icon: AlertCircle,
  },
};

export function StatusChip({ status }: { status: LessonStatus }) {
  const s = STATUS_STYLE[status];
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium text-foreground whitespace-nowrap ${s.chip}`}
    >
      <s.Icon className={`w-3 h-3 ${s.icon}`} aria-hidden />
      {STATUS_LABEL[status]}
    </span>
  );
}

export default function PlanRoadmap({
  courseName,
  plan,
  saving,
  deleting,
  timeDraft,
  onTimeDraft,
  settingsOpen,
  onSettingsOpen,
  onOpen,
  onRebalance,
  onExport,
  onEditCopy,
  onDelete,
}: {
  courseName: string;
  plan: StudyPlanData;
  saving: boolean;
  deleting: boolean;
  timeDraft: StudySettings | null;
  onTimeDraft: (s: StudySettings) => void;
  settingsOpen: boolean;
  onSettingsOpen: (open: boolean) => void;
  onOpen: (sessionId: string) => void;
  onRebalance: () => void;
  onExport: () => void;
  onEditCopy: () => void;
  onDelete: () => void;
}) {
  const today = todayDate();
  const stats = planStats(plan.sessions);
  const next = nextSession(plan.sessions);
  const nextTopic = next && plan.topics.find((t) => t.id === next.topicId);
  const weeks = [...new Set(plan.sessions.map((s) => weekKey(s.date)))].sort();
  const missed = plan.sessions.filter(
    (s) => sessionStatus(s, today) === "missed",
  ).length;
  // Weeks start open when they still hold work; finished weeks start folded.
  const [toggled, setToggled] = useState<Record<string, boolean>>({});
  return (
    <div className="space-y-4">
      <section
        className="surface-card p-4 sm:p-5 space-y-4"
        aria-label="Course progress"
      >
        <div className="min-w-0">
          <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
            Course roadmap
          </p>
          <h3 className="text-lg font-display font-semibold break-words">
            {courseName}
          </h3>
          <p className="text-xs text-muted-foreground mt-0.5">
            Exam {format(parseISO(plan.settings.exam), "EEE, d MMM yyyy")}
          </p>
        </div>
        <div>
          <div className="flex justify-between items-baseline text-xs mb-2 gap-2">
            <span>Plan completion</span>
            <span className="font-semibold text-sm">{stats.percent}%</span>
          </div>
          <div
            className="h-2 bg-muted rounded-full overflow-hidden"
            role="progressbar"
            aria-label="Plan completion"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={stats.percent}
          >
            <div
              className="h-full bg-primary transition-[width] duration-300 motion-reduce:transition-none"
              style={{ width: `${stats.percent}%` }}
            />
          </div>
        </div>
        <dl className="grid grid-cols-3 gap-2 text-center">
          {[
            [`${stats.done}/${stats.total}`, "sessions done"],
            [formatMinutes(stats.minutesLeft), "study time left"],
            [String(missed), "missed"],
          ].map(([value, label]) => (
            <div key={label} className="rounded-lg bg-muted p-2.5 min-w-0">
              <dd className="text-sm font-semibold break-words">{value}</dd>
              <dt className="text-[11px] text-muted-foreground">{label}</dt>
            </div>
          ))}
        </dl>
        <p className="text-[11px] text-muted-foreground">
          Completion tracks tasks, not guaranteed exam readiness. Time left is
          an estimate.
        </p>
      </section>

      {next && nextTopic ? (
        <section
          className="surface-card border-primary/50 p-4 sm:p-5 space-y-3"
          aria-label="Continue"
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-primary">
              {stats.done || next.progress
                ? "Continue where you left off"
                : "Start here"}
            </p>
            <StatusChip status={sessionStatus(next, today)} />
          </div>
          <div className="min-w-0">
            <h4 className="font-medium break-words">{nextTopic.title}</h4>
            <p className="text-xs text-muted-foreground mt-1">
              {sessionKind(next)} · {format(parseISO(next.date), "EEE, d MMM")}{" "}
              · {next.minutes} min
            </p>
          </div>
          <Button
            size="lg"
            className="w-full sm:w-auto"
            data-testid="continue-lesson"
            onClick={() => onOpen(next.id)}
          >
            <Play className="w-4 h-4 mr-2" />
            {next.progress
              ? "Continue lesson"
              : stats.done
                ? "Continue"
                : "Start lesson"}
          </Button>
          {missed > 0 && (
            <p className="text-xs text-muted-foreground">
              {missed} missed session{missed > 1 ? "s" : ""}. Do them now, or
              use Rebalance schedule below to spread them over the days you have
              left.
            </p>
          )}
        </section>
      ) : (
        <section className="surface-card border-primary/50 p-5 text-center">
          <CheckCircle2 className="w-8 h-8 text-primary mx-auto mb-2" />
          <p className="font-medium">Every session in this plan is done.</p>
          <p className="text-xs text-muted-foreground mt-1">
            Open any lesson below to go over it again.
          </p>
        </section>
      )}

      {weeks.map((week, wi) => {
        const sessions = plan.sessions.filter((s) => weekKey(s.date) === week);
        const done = sessions.filter((s) => s.done).length;
        const open = toggled[week] ?? done < sessions.length;
        return (
          <section key={week} className="surface-card overflow-hidden">
            <button
              type="button"
              aria-expanded={open}
              className="focus-ring w-full flex items-center gap-3 p-4 text-left"
              onClick={() => setToggled((t) => ({ ...t, [week]: !open }))}
            >
              <div className="flex-1 min-w-0">
                <h4 className="font-medium">Week {wi + 1}</h4>
                <p className="text-xs text-muted-foreground">
                  {format(parseISO(week), "d MMM")} –{" "}
                  {format(addDays(parseISO(week), 6), "d MMM")}
                </p>
              </div>
              <span className="text-xs text-muted-foreground whitespace-nowrap">
                {done}/{sessions.length} done
              </span>
              <ChevronDown
                className={`w-4 h-4 text-muted-foreground transition-transform duration-200 motion-reduce:transition-none ${open ? "rotate-180" : ""}`}
              />
            </button>
            {open && (
              <ul className="px-3 pb-3 sm:px-4 sm:pb-4 space-y-2">
                {sessions.map((s) => {
                  const t = plan.topics.find((t) => t.id === s.topicId);
                  if (!t) return null;
                  const status = sessionStatus(s, today);
                  return (
                    <li key={s.id}>
                      <button
                        type="button"
                        data-testid={`lesson-${s.id}`}
                        aria-label={`${t.title}, ${sessionKind(s)}, ${STATUS_LABEL[status]}. Open lesson`}
                        className={`focus-ring w-full flex items-center gap-3 rounded-xl border border-border border-l-4 bg-background/50 p-3 sm:p-4 text-left transition-colors duration-200 hover:border-primary/50 motion-reduce:transition-none ${STATUS_STYLE[status].edge}`}
                        onClick={() => onOpen(s.id)}
                      >
                        <div className="flex-1 min-w-0 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                            <StatusChip status={status} />
                            <span className="text-[11px] text-muted-foreground">
                              {format(parseISO(s.date), "EEE d MMM")} ·{" "}
                              {s.minutes} min
                            </span>
                          </div>
                          <p
                            className={`text-sm font-medium leading-snug break-words ${s.done ? "text-muted-foreground" : ""}`}
                          >
                            {t.title}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {sessionKind(s)}
                            {t.priority === "foundation"
                              ? " · Foundation"
                              : t.priority === "priority"
                                ? " · Priority (your exam guidance)"
                                : ""}
                            {s.needsReview ? " · Extra review requested" : ""}
                          </p>
                        </div>
                        <ChevronRight className="w-4 h-4 shrink-0 text-muted-foreground" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        );
      })}

      <section className="surface-card overflow-hidden">
        <button
          type="button"
          aria-expanded={settingsOpen}
          className="focus-ring w-full flex items-center gap-3 p-4 text-left"
          onClick={() => onSettingsOpen(!settingsOpen)}
        >
          <Settings2 className="w-4 h-4 text-primary" />
          <span className="flex-1 font-medium text-sm">
            Plan settings, rebalance and calendar
          </span>
          <ChevronDown
            className={`w-4 h-4 text-muted-foreground transition-transform duration-200 motion-reduce:transition-none ${settingsOpen ? "rotate-180" : ""}`}
          />
        </button>
        {settingsOpen && (
          <div className="px-4 pb-4 space-y-4">
            <div>
              <p className="text-sm font-medium mb-1">
                Fallen behind or time changed?
              </p>
              <p className="text-xs text-muted-foreground mb-3">
                Change your time here if you need to, then tap Rebalance
                schedule. You'll see the new dates before anything changes.
              </p>
              <StudySetupFields
                value={timeDraft ?? plan.settings}
                onChange={onTimeDraft}
              />
            </div>
            <div className="flex flex-col sm:flex-row sm:flex-wrap gap-2">
              <Button disabled={saving} onClick={onRebalance}>
                <RefreshCw className="w-4 h-4 mr-2" />
                Rebalance schedule
              </Button>
              <Button variant="outline" onClick={onExport}>
                <Download className="w-4 h-4 mr-2" />
                Export Calendar
              </Button>
              <Button variant="outline" onClick={onEditCopy}>
                Edit topics / make a copy
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              Calendar file needs manual import. Reminders depend on your
              calendar. Rebalancing does not update imported events; remove old
              events before importing again.
            </p>
            {plan.warnings.slice(0, 5).map((w, i) => (
              <p key={i} className="text-xs text-muted-foreground">
                {w}
              </p>
            ))}
            <Button
              variant="ghost"
              size="sm"
              className="text-destructive"
              disabled={deleting}
              onClick={onDelete}
            >
              Delete plan
            </Button>
          </div>
        )}
      </section>
    </div>
  );
}
