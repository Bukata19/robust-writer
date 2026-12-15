import { Button } from "@/components/ui/button";
import { AlertTriangle, Lock, SlidersHorizontal } from "lucide-react";
import { format, parseISO } from "date-fns";
import type { StudyPlanData } from "@/lib/studyPlanner";
import { formatMinutes, sessionKind } from "@/lib/studyLesson";

export interface PreviewIssues {
  problems: string[];
  shortMinutes: number;
  suggestedMinutes: number | null;
}

export default function SchedulePreview({
  preview,
  issues,
  rebalancing,
  saving,
  onSave,
  onBack,
  onAdjust,
  onUseSuggested,
}: {
  preview: StudyPlanData;
  issues: PreviewIssues;
  rebalancing: boolean;
  saving: boolean;
  onSave: () => void;
  onBack: () => void;
  onAdjust: () => void;
  onUseSuggested: (minutes: number) => void;
}) {
  const blocked = issues.problems.length > 0;
  const upcoming = preview.sessions.filter((s) => !s.done);
  return (
    <section className="space-y-4" aria-label="Schedule preview">
      <div className="surface-card p-4 sm:p-5 space-y-3">
        <h3 className="t-section">
          {rebalancing ? "Your new schedule" : "Your schedule preview"}
        </h3>
        <dl className="grid grid-cols-3 gap-2 text-center">
          {[
            [upcoming.length, "sessions to do"],
            [
              formatMinutes(upcoming.reduce((a, s) => a + s.minutes, 0)),
              "study time",
            ],
            [format(parseISO(preview.settings.exam), "d MMM"), "exam date"],
          ].map(([value, label]) => (
            <div key={label} className="rounded-lg bg-muted p-2.5 min-w-0">
              <dd className="text-sm font-semibold break-words">{value}</dd>
              <dt className="text-[11px] text-muted-foreground">{label}</dt>
            </div>
          ))}
        </dl>
        <p className="text-xs text-muted-foreground">
          Completed work stays done.
          {!blocked &&
            !rebalancing &&
            " Nothing is saved until you tap Save study plan."}
        </p>
        <details>
          <summary className="text-sm cursor-pointer text-primary">
            See proposed dates
          </summary>
          <ul className="text-xs space-y-1.5 mt-3">
            {preview.sessions.map((s) => (
              <li key={s.id} className="break-words">
                <span className="text-muted-foreground">
                  {format(parseISO(s.date), "EEE d MMM")} ·
                </span>{" "}
                {preview.topics.find((t) => t.id === s.topicId)?.title} ·{" "}
                {sessionKind(s)} · {s.minutes} min{s.done ? " · Done" : ""}
              </li>
            ))}
          </ul>
        </details>
        {preview.warnings.slice(-6).map((w, i) => (
          <p key={i} className="text-xs text-muted-foreground">
            {w}
          </p>
        ))}
      </div>

      {blocked && (
        <div
          role="alert"
          data-testid="save-blocked"
          className="rounded-xl border-2 border-destructive bg-destructive/10 p-4 sm:p-5 space-y-3"
        >
          <div className="flex items-start gap-3">
            <span className="shrink-0 rounded-full bg-destructive text-destructive-foreground p-2">
              <AlertTriangle className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <h3 className="text-base font-display font-semibold">
                This plan is not saved yet
              </h3>
              <p className="text-sm mt-1">
                {issues.problems.length} part{issues.problems.length > 1 ? "s" : ""} of your plan{" "}
                {issues.problems.length > 1 ? "don't" : "doesn't"} fit before your exam
                {issues.shortMinutes > 0 &&
                  ` — you're about ${formatMinutes(issues.shortMinutes)} short`}
                . Saving is locked so no topic gets dropped without you knowing.
              </p>
            </div>
          </div>
          <div>
            <p className="text-xs font-semibold mb-1.5">What doesn't fit:</p>
            <ul className="list-disc pl-5 space-y-1 text-sm max-h-48 overflow-y-auto">
              {issues.problems.map((p, i) => (
                <li key={i} className="break-words">
                  {p}
                </li>
              ))}
            </ul>
          </div>
          <p className="text-sm">
            <strong>Why:</strong> you chose {preview.settings.minutes} minutes
            on {preview.settings.days.length} day
            {preview.settings.days.length > 1 ? "s" : ""} a week until{" "}
            {format(parseISO(preview.settings.exam), "d MMM")}. That is less
            time than these topics and their revision need.
          </p>
          <div className="flex flex-col sm:flex-row gap-2">
            {issues.suggestedMinutes && (
              <Button
                className="h-auto min-h-10 whitespace-normal"
                onClick={() => onUseSuggested(issues.suggestedMinutes!)}
              >
                Use {issues.suggestedMinutes} minutes per study day
              </Button>
            )}
            <Button
              variant={issues.suggestedMinutes ? "outline" : "default"}
              className="h-auto min-h-10 whitespace-normal"
              onClick={onAdjust}
            >
              <SlidersHorizontal className="w-4 h-4 mr-2 shrink-0" />
              Adjust time settings
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            You can also add study days, move your start date earlier, or remove
            topics yourself in the topic list.
          </p>
        </div>
      )}

      <div className="space-y-2">
        <div className="flex flex-col sm:flex-row gap-2">
          <Button
            size="lg"
            disabled={blocked || saving}
            aria-describedby={blocked ? "save-locked-reason" : undefined}
            onClick={onSave}
          >
            {blocked && <Lock className="w-4 h-4 mr-2" />}
            {saving
              ? "Saving…"
              : rebalancing
                ? "Apply new schedule"
                : "Save study plan"}
          </Button>
          <Button
            size="lg"
            variant="outline"
            disabled={saving}
            onClick={onBack}
          >
            {rebalancing ? "Keep current schedule" : "Back to topics"}
          </Button>
        </div>
        {blocked && (
          <p
            id="save-locked-reason"
            className="text-sm font-medium text-destructive"
          >
            Save is locked until everything fits. Fix the time settings above
            first.
          </p>
        )}
      </div>
    </section>
  );
}
