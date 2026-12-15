import type { StudySettings } from "@/lib/studyPlanner";

const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export const studyInputClass =
  "w-full rounded-lg bg-background border border-border p-2.5 text-sm focus:outline-none focus:ring-1 focus:ring-primary";

export default function StudySetupFields({
  value,
  onChange,
}: {
  value: StudySettings;
  onChange: (s: StudySettings) => void;
}) {
  return (
    <div className="grid sm:grid-cols-2 gap-3">
      <label className="text-xs space-y-1 block">
        Start date
        <input
          aria-label="Start date"
          type="date"
          value={value.start}
          onChange={(e) => onChange({ ...value, start: e.target.value })}
          className={studyInputClass}
        />
      </label>
      <label className="text-xs space-y-1 block">
        Exam date
        <input
          aria-label="Exam date"
          type="date"
          value={value.exam}
          onChange={(e) => onChange({ ...value, exam: e.target.value })}
          className={studyInputClass}
        />
      </label>
      <label className="text-xs space-y-1 block">
        Minutes per study day
        <input
          aria-label="Minutes per study day"
          type="number"
          min="30"
          max="360"
          value={value.minutes}
          onChange={(e) =>
            onChange({ ...value, minutes: Number(e.target.value) })
          }
          className={studyInputClass}
        />
      </label>
      <label className="text-xs space-y-1 block">
        Preferred start time
        <input
          aria-label="Preferred start time"
          type="time"
          value={value.time}
          onChange={(e) => onChange({ ...value, time: e.target.value })}
          className={studyInputClass}
        />
      </label>
      <fieldset className="sm:col-span-2">
        <legend className="text-xs mb-2">Available study days</legend>
        <div className="flex flex-wrap gap-2">
          {DAY_NAMES.map((day, i) => (
            <button
              key={day}
              type="button"
              aria-pressed={value.days.includes(i)}
              className={`focus-ring rounded-lg px-3 py-2 text-xs border transition-colors ${value.days.includes(i) ? "bg-primary/15 text-primary border-primary/40" : "border-border text-muted-foreground"}`}
              onClick={() =>
                onChange({
                  ...value,
                  days: value.days.includes(i)
                    ? value.days.filter((d) => d !== i)
                    : [...value.days, i],
                })
              }
            >
              {day}
            </button>
          ))}
        </div>
      </fieldset>
    </div>
  );
}
