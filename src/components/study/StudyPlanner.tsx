import React, { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import {
  CalendarDays,
  Plus,
  ArrowLeft,
  Upload,
  Sparkles,
  RefreshCw,
  Download,
  BookOpen,
  MessageCircle,
  Layers,
  Trash2,
} from "lucide-react";
import { format, addDays, parseISO, startOfWeek } from "date-fns";
import AiProgress from "@/components/AiProgress";
import { startAiProgress, type AiProgressRequest } from "@/lib/aiProgress";
import {
  STUDY_MAX_CHARS,
  todayDate,
  documentPlainText,
  topicResultSchema,
  topicSchema,
  scheduleSchema,
  buildStudySchedule,
  planCalendar,
  type StudyTopic,
  type StudyPlanData,
  type StudySettings,
} from "@/lib/studyPlanner";
import { importStudyFile } from "@/lib/studyImport";
import { studyAi } from "@/lib/studyAi";
import type { TutorContext } from "./QuickTutor";
import type { Json } from "@/integrations/supabase/types";

const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const inputClass =
  "w-full rounded-lg bg-background border border-border p-2.5 text-sm focus:outline-none focus:ring-1 focus:ring-primary";
export default function StudyPlanner({
  onBridge,
  onTutor,
}: {
  onBridge: (tool: "answer" | "flashcards", text: string) => void;
  onTutor: (context: TutorContext) => void;
}) {
  const { user } = useAuth(),
    cache = useQueryClient();
  const [selected, setSelected] = useState<string | null>(null),
    [creating, setCreating] = useState(false),
    [page, setPage] = useState(0);
  const [course, setCourse] = useState(""),
    [notes, setNotes] = useState(""),
    [settings, setSettings] = useState<StudySettings>({
      start: todayDate(),
      exam: format(addDays(new Date(), 28), "yyyy-MM-dd"),
      days: [1, 3, 5],
      minutes: 60,
      time: "18:00",
    });
  const [topics, setTopics] = useState<StudyTopic[]>([]),
    [warnings, setWarnings] = useState<string[]>([]),
    [request, setRequest] = useState<AiProgressRequest | null>(null),
    [importing, setImporting] = useState(false);
  const [timeDraft, setTimeDraft] = useState<StudySettings | null>(null);
  const [sourcePage, setSourcePage] = useState(0),
    [showDocs, setShowDocs] = useState(false),
    [preview, setPreview] = useState<StudyPlanData | null>(null),
    [previewProblems, setPreviewProblems] = useState<string[]>([]);
  const list = useQuery({
    queryKey: ["study-plans", user?.id, page],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("study_plans")
        .select("id,course_name,created_at")
        .order("created_at", { ascending: false })
        .order("id")
        .range(page * 12, page * 12 + 11);
      if (error) throw error;
      return data;
    },
  });
  const detail = useQuery({
    queryKey: ["study-plan", user?.id, selected],
    enabled: !!selected && !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("study_plans")
        .select("*")
        .eq("id", selected!)
        .single();
      if (error) throw error;
      return data;
    },
  });
  const docs = useQuery({
    queryKey: ["study-documents", user?.id, sourcePage],
    enabled: showDocs && !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("documents")
        .select("id,title,content")
        .order("updated_at", { ascending: false })
        .order("id")
        .range(sourcePage * 10, sourcePage * 10 + 9);
      if (error) throw error;
      return data;
    },
  });
  const plan = detail.data?.plan_data as unknown as StudyPlanData | undefined;
  const save = useMutation({
    mutationFn: async ({
      data,
      name,
      id,
    }: {
      data: StudyPlanData;
      name: string;
      id?: string;
    }) => {
      if (!user) throw new Error("Please sign in.");
      const payload = {
        course_name: name,
        plan_data: data as unknown as Json,
        updated_at: new Date().toISOString(),
      };
      const res = id
        ? await supabase
            .from("study_plans")
            .update(payload)
            .eq("id", id)
            .select("id")
            .single()
        : await supabase
            .from("study_plans")
            .insert({ ...payload, user_id: user.id })
            .select("id")
            .single();
      if (res.error) throw res.error;
      return res.data.id;
    },
    onMutate: async (payload) => {
      if (!payload.id) return;
      const key = ["study-plan", user?.id, payload.id];
      await cache.cancelQueries({ queryKey: key });
      const previous = cache.getQueryData(key);
      cache.setQueryData(key, (old: typeof detail.data) =>
        old ? { ...old, plan_data: payload.data as unknown as Json } : old,
      );
      return { key, previous };
    },
    onSuccess: (id) => {
      void cache.invalidateQueries({ queryKey: ["study-plans"] });
      void cache.invalidateQueries({ queryKey: ["study-plan", user?.id, id] });
      setSelected(id);
      setCreating(false);
      setPreview(null);
    },
    onError: (_error, _payload, context) => {
      if (context) cache.setQueryData(context.key, context.previous);
      toast.error(
        "Could not save. Your original plan is unchanged; please retry.",
      );
    },
  });
  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from("study_plans")
        .delete()
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      setSelected(null);
      void cache.invalidateQueries({ queryKey: ["study-plans"] });
    },
    onError: () => toast.error("Could not delete plan."),
  });
  const append = (text: string) => {
    const next = notes ? `${notes}\n\n${text}` : text;
    if (next.length > STUDY_MAX_CHARS) {
      toast.error("Combined notes exceed 24,000 characters. Nothing was cut.");
      return;
    }
    setPreview(null);
    setNotes(next);
    setTopics([]);
  };
  const upload = async (files: FileList | null) => {
    if (!files) return;
    setImporting(true);
    try {
      const texts = [];
      for (const file of Array.from(files))
        texts.push(`[File: ${file.name}]\n${await importStudyFile(file)}`);
      append(texts.join("\n\n"));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "File import failed.");
    } finally {
      setImporting(false);
    }
  };
  const generate = async () => {
    if (
      !course.trim() ||
      course.trim().length > 120 ||
      notes.trim().length < 20 ||
      notes.length > STUDY_MAX_CHARS
    ) {
      toast.error("Enter a course name and 20–24,000 characters of notes.");
      return;
    }
    setRequest(startAiProgress(notes.length));
    try {
      const output = topicResultSchema.parse(
        JSON.parse(await studyAi("topics", course.trim(), notes)),
      );
      const checked = output.topics.map((t) => ({
        ...t,
        source: t.source && notes.includes(t.source) ? t.source : "",
        priority:
          t.priority === "priority" &&
          (!t.priorityEvidence || !notes.includes(t.priorityEvidence))
            ? ("practice" as const)
            : t.priority,
      }));
      setTopics(checked);
      setWarnings([
        ...output.warnings,
        "Suggested priorities are not exam predictions. Confirm important topics using lecturer guidance.",
        ...(checked.some((t) => !t.source)
          ? [
              "Some topics lack a verified source quotation. Check them carefully.",
            ]
          : []),
      ]);
    } catch (e) {
      toast.error(
        e instanceof Error && e.message.length < 200
          ? e.message
          : "Could not organise notes. Your input is safe; try again.",
      );
    } finally {
      setRequest(null);
    }
  };
  const updateTopic = (index: number, patch: Partial<StudyTopic>) => {
    setPreview(null);
    setTopics((old) =>
      old.map((t, i) => (i === index ? { ...t, ...patch } : t)),
    );
  };
  const makePreview = (existing?: StudyPlanData) => {
    const ts = existing?.topics ?? topics,
      ss = existing?.settings ?? settings;
    try {
      if (!ts.length) throw new Error("Add at least one topic.");
      ts.forEach((t) => topicSchema.parse(t));
      scheduleSchema.parse(ss);
      if (!existing && ss.start < todayDate())
        throw new Error("Choose today or a future start date.");
      const built = buildStudySchedule(
        ts,
        ss,
        existing?.sessions ?? [],
        existing ? todayDate() : ss.start,
      );
      setPreview({
        settings: ss,
        topics: ts,
        sessions: built.sessions,
        warnings: [...(existing?.warnings ?? warnings), ...built.warnings],
        notes: existing?.notes ?? notes,
        chat: existing?.chat ?? [],
      });
      setPreviewProblems(built.unscheduled);
    } catch (e) {
      toast.error(
        e instanceof Error && e.message.length < 180
          ? e.message
          : "Check topic names, times, dates and prerequisites.",
      );
    }
  };
  const changeSession = (
    id: string,
    patch: Partial<StudyPlanData["sessions"][number]>,
  ) => {
    if (plan && detail.data)
      save.mutate({
        id: selected!,
        name: detail.data.course_name,
        data: {
          ...plan,
          sessions: plan.sessions.map((s) =>
            s.id === id ? { ...s, ...patch } : s,
          ),
        },
      });
  };
  const exportCalendar = () => {
    if (!plan || !detail.data) return;
    const blob = new Blob(
      [planCalendar(selected!, detail.data.course_name, plan)],
      { type: "text/calendar;charset=utf-8" },
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "study-plan.ics";
    a.click();
    URL.revokeObjectURL(url);
  };
  const setupFields = (
    value: StudySettings,
    onChange: (s: StudySettings) => void,
  ) => (
    <div className="grid sm:grid-cols-2 gap-3">
      <label className="text-xs space-y-1 block">
        Start date
        <input
          aria-label="Start date"
          type="date"
          value={value.start}
          onChange={(e) => onChange({ ...value, start: e.target.value })}
          className={inputClass}
        />
      </label>
      <label className="text-xs space-y-1 block">
        Exam date
        <input
          aria-label="Exam date"
          type="date"
          value={value.exam}
          onChange={(e) => onChange({ ...value, exam: e.target.value })}
          className={inputClass}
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
          className={inputClass}
        />
      </label>
      <label className="text-xs space-y-1 block">
        Preferred start time
        <input
          aria-label="Preferred start time"
          type="time"
          value={value.time}
          onChange={(e) => onChange({ ...value, time: e.target.value })}
          className={inputClass}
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
              className={`rounded-lg px-3 py-2 text-xs border ${value.days.includes(i) ? "bg-primary/15 text-primary border-primary/40" : "border-border text-muted-foreground"}`}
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
  const previewPanel = preview && (
    <section
      className="surface-card p-4 space-y-3 border-primary/30"
      aria-label="Schedule preview"
    >
      <h3 className="font-semibold">
        {selected ? "Rebalance preview" : "Your schedule preview"}
      </h3>
      <p className="text-sm text-muted-foreground">
        {preview.sessions.filter((s) => !s.done).length} upcoming sessions ·{" "}
        {preview.sessions.reduce((a, s) => a + s.minutes, 0)} total minutes ·
        completed work stays done.
      </p>
      {previewProblems.length > 0 && (
        <div className="rounded-lg bg-destructive/10 p-3 text-sm">
          <p className="font-semibold mb-2">
            Not all work fits. Nothing will be dropped silently.
          </p>
          <ul className="list-disc pl-4 space-y-1">
            {previewProblems.map((p, i) => (
              <li key={i}>{p}</li>
            ))}
          </ul>
          <p className="mt-2">
            Increase study time, move exam date if possible, or explicitly
            remove topics in topic review.
          </p>
        </div>
      )}
      {preview.warnings.slice(-8).map((w, i) => (
        <p key={i} className="text-xs text-muted-foreground">
          {w}
        </p>
      ))}
      <details>
        <summary className="text-sm cursor-pointer">See proposed dates</summary>
        <ul className="text-xs space-y-1 mt-2">
          {preview.sessions.map((s) => (
            <li key={s.id}>
              {s.date} · {preview.topics.find((t) => t.id === s.topicId)?.title}{" "}
              · {s.kind} · {s.minutes} min {s.done ? "· Done" : ""}
            </li>
          ))}
        </ul>
      </details>
      <div className="flex flex-wrap gap-2">
        <Button
          disabled={!!previewProblems.length || save.isPending}
          onClick={() =>
            save.mutate({
              id: selected ?? undefined,
              name: detail.data?.course_name ?? course.trim(),
              data: preview,
            })
          }
        >
          {save.isPending
            ? "Saving…"
            : selected
              ? "Apply new schedule"
              : "Save study plan"}
        </Button>
        <Button variant="outline" onClick={() => setPreview(null)}>
          Keep editing
        </Button>
      </div>
    </section>
  );
  return (
    <div className="space-y-5 animate-fade-in motion-reduce:animate-none">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="t-section flex items-center gap-2">
            <CalendarDays className="w-5 h-5 text-primary" />
            Study Planner
          </h2>
          <p className="text-sm text-muted-foreground mt-1">
            Your notes. A clear weekly plan. Time to remember what you learn.
          </p>
        </div>
        {!creating && !selected && (
          <Button
            onClick={() => {
              setCreating(true);
              setTopics([]);
              setPreview(null);
            }}
          >
            <Plus className="w-4 h-4 mr-1" />
            New study plan
          </Button>
        )}
        {(creating || selected) && (
          <Button
            variant="outline"
            onClick={() => {
              setSelected(null);
              setCreating(false);
              setPreview(null);
            }}
          >
            <ArrowLeft className="w-4 h-4 mr-1" />
            My plans
          </Button>
        )}
      </div>
      {!creating && !selected && (
        <>
          {list.isLoading && <p role="status">Loading your plans…</p>}
          {list.isError && (
            <div>
              <p>Could not load plans.</p>
              <Button variant="outline" onClick={() => void list.refetch()}>
                Try again
              </Button>
            </div>
          )}
          {!list.isLoading && !list.isError && !list.data?.length && (
            <div className="surface-card p-8 text-center">
              <BookOpen className="w-9 h-9 text-primary mx-auto mb-3" />
              <h3 className="font-semibold">Less cramming. More direction.</h3>
              <p className="text-sm text-muted-foreground mt-2">
                Import notes, review topics, then build study and revision
                sessions around your exam.
              </p>
            </div>
          )}
          <div className="grid sm:grid-cols-2 gap-3">
            {list.data?.map((p) => (
              <button
                key={p.id}
                data-testid={`study-plan-${p.id}`}
                className="surface-card p-4 text-left hover:border-primary/50 transition-colors"
                onClick={() => {
                  setSelected(p.id);
                  setTimeDraft(null);
                  setPreview(null);
                }}
              >
                <CalendarDays className="w-5 h-5 text-primary mb-3" />
                <h3 className="font-medium break-words">{p.course_name}</h3>
                <p className="text-xs text-muted-foreground mt-1">
                  Open your study schedule
                </p>
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            <Button
              variant="ghost"
              disabled={!page}
              onClick={() => setPage((p) => p - 1)}
            >
              Previous plans
            </Button>
            <Button
              variant="ghost"
              disabled={(list.data?.length ?? 0) < 12}
              onClick={() => setPage((p) => p + 1)}
            >
              More plans
            </Button>
          </div>
        </>
      )}
      {creating && (
        <>
          <div className="surface-card p-4 sm:p-5 space-y-4">
            <h3 className="font-medium">1. Course and study material</h3>
            <label className="block text-xs space-y-1">
              Course name
              <input
                aria-label="Course name"
                value={course}
                maxLength={120}
                onChange={(e) => setCourse(e.target.value)}
                placeholder="e.g. Biology 101"
                className={inputClass}
              />
            </label>
            <div className="flex flex-wrap gap-2">
              <label className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-xs cursor-pointer">
                <Upload className="w-4 h-4" />
                {importing ? "Reading files…" : "Import PDF, DOCX or TXT"}
                <input
                  aria-label="Import study files"
                  type="file"
                  accept=".pdf,.docx,.txt"
                  multiple
                  disabled={importing || !!request}
                  className="sr-only"
                  onChange={(e) => {
                    void upload(e.target.files);
                    e.target.value = "";
                  }}
                />
              </label>
              <Button
                variant="outline"
                size="sm"
                disabled={!!request}
                onClick={() => setShowDocs(!showDocs)}
              >
                Pick from My Docs
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              Files read on your device. Max 10 MB each, PDF up to 50
              text-readable pages. Scanned pages need text recognition first.
            </p>
            {showDocs && (
              <div className="rounded-lg border border-border p-3 space-y-2">
                {docs.isLoading && <p>Loading documents…</p>}
                {docs.isError && (
                  <Button onClick={() => void docs.refetch()}>
                    Retry documents
                  </Button>
                )}
                {docs.data?.map((d) => (
                  <Button
                    key={d.id}
                    variant="ghost"
                    className="w-full justify-start truncate"
                    onClick={() =>
                      append(
                        `[Document: ${d.title}]\n${documentPlainText(d.content)}`,
                      )
                    }
                  >
                    {d.title}
                  </Button>
                ))}
                {!docs.isLoading && !docs.data?.length && (
                  <p className="text-xs">No saved documents on this page.</p>
                )}
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={!sourcePage}
                    onClick={() => setSourcePage((p) => p - 1)}
                  >
                    Previous documents
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={(docs.data?.length ?? 0) < 10}
                    onClick={() => setSourcePage((p) => p + 1)}
                  >
                    More documents
                  </Button>
                </div>
              </div>
            )}
            <label className="block text-xs space-y-1">
              Notes and course outline
              <textarea
                aria-label="Notes and course outline"
                value={notes}
                disabled={!!request}
                onChange={(e) => {
                  setPreview(null);
                  setNotes(e.target.value);
                  setTopics([]);
                }}
                className={`${inputClass} min-h-[180px]`}
                placeholder="Paste notes here, or import them above. Add lecturer guidance and past-paper information if available."
              />
            </label>
            <p
              className={`text-xs ${notes.length > STUDY_MAX_CHARS ? "text-destructive" : "text-muted-foreground"}`}
            >
              {notes.length.toLocaleString()} / 24,000 characters · Review
              extracted text before continuing. Nothing is silently cut.
            </p>
            <h3 className="font-medium">2. Your available time</h3>
            {setupFields(settings, (ss) => {
              setSettings(ss);
              setPreview(null);
            })}
            <p className="text-xs text-muted-foreground">
              One course at a time. Allow time for other courses when choosing
              your daily minutes.
            </p>
            <Button
              disabled={!!request || importing}
              onClick={() => void generate()}
            >
              <Sparkles className="w-4 h-4 mr-2" />
              Organise my topics
            </Button>
            <p className="text-xs text-muted-foreground">
              AI generation uses credits. Saving, checking tasks and date-only
              rebalancing do not.
            </p>
            {request && <AiProgress task="study" request={request} />}
          </div>
          {!!topics.length && (
            <section className="space-y-3">
              <h3 className="font-semibold">
                3. Check your topics before scheduling
              </h3>
              {warnings.map((w, i) => (
                <p key={i} className="text-xs text-muted-foreground">
                  {w}
                </p>
              ))}
              {topics.map((t, i) => (
                <div key={t.id} className="surface-card p-4 space-y-3">
                  <div className="flex gap-2 items-center">
                    <span className="text-primary text-xs">{i + 1}</span>
                    <input
                      aria-label={`Topic ${i + 1} name`}
                      className={inputClass}
                      value={t.title}
                      onChange={(e) =>
                        updateTopic(i, { title: e.target.value })
                      }
                    />
                    <Button
                      size="icon"
                      variant="ghost"
                      aria-label={`Remove ${t.title}`}
                      onClick={() => {
                        setPreview(null);
                        setTopics((old) =>
                          old
                            .filter((x) => x.id !== t.id)
                            .map((x) => ({
                              ...x,
                              prerequisiteIds: x.prerequisiteIds.filter(
                                (id) => id !== t.id,
                              ),
                            })),
                        );
                      }}
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    {t.concepts.join(" · ")}
                  </p>
                  <details>
                    <summary className="text-xs cursor-pointer text-primary">
                      Source and study task
                    </summary>
                    <p className="text-xs mt-2 whitespace-pre-wrap">
                      {t.source ||
                        "Added topic or no verified quotation. Check coverage yourself."}
                    </p>
                    <label className="block text-xs mt-2">
                      Study task
                      <textarea
                        aria-label={`Topic ${i + 1} task`}
                        className={inputClass}
                        value={t.task}
                        onChange={(e) =>
                          updateTopic(i, { task: e.target.value })
                        }
                      />
                    </label>
                    <p className="text-xs mt-2">
                      Priority reason: {t.priorityReason}
                      {t.priorityEvidence &&
                        ` · Supplied evidence: ${t.priorityEvidence}`}
                    </p>
                  </details>
                  <div className="flex flex-wrap gap-4">
                    <label className="text-xs flex items-center gap-2">
                      Learning minutes
                      <input
                        aria-label={`Topic ${i + 1} minutes`}
                        type="number"
                        min="15"
                        max="480"
                        className={`${inputClass} !w-24`}
                        value={t.minutes}
                        onChange={(e) =>
                          updateTopic(i, { minutes: Number(e.target.value) })
                        }
                      />
                    </label>
                    <label className="text-xs flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={t.difficult}
                        onChange={(e) =>
                          updateTopic(i, { difficult: e.target.checked })
                        }
                      />
                      Needs extra practice
                    </label>
                  </div>
                  <label className="block text-xs">
                    Prerequisites
                    <select
                      aria-label={`Topic ${i + 1} prerequisites`}
                      multiple
                      className={`${inputClass} mt-1`}
                      value={t.prerequisiteIds}
                      onChange={(e) =>
                        updateTopic(i, {
                          prerequisiteIds: Array.from(
                            e.target.selectedOptions,
                          ).map((o) => o.value),
                        })
                      }
                    >
                      {topics
                        .filter((x) => x.id !== t.id)
                        .map((x) => (
                          <option key={x.id} value={x.id}>
                            {x.title}
                          </option>
                        ))}
                    </select>
                  </label>
                </div>
              ))}
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  onClick={() => {
                    setPreview(null);
                    setTopics((old) => [
                      ...old,
                      {
                        id: crypto.randomUUID(),
                        title: "New topic",
                        concepts: [],
                        source: "",
                        minutes: 45,
                        prerequisiteIds: [],
                        priority: "practice",
                        priorityReason: "Student added this topic.",
                        priorityEvidence: "",
                        task: "Read your notes, then explain the main idea from memory.",
                        questions: [],
                        mistake: "Check definitions against your notes.",
                        explanation:
                          "Explain the main idea in three simple sentences.",
                        difficult: false,
                      },
                    ]);
                  }}
                >
                  Add topic
                </Button>
                <Button onClick={() => makePreview()}>
                  Preview study schedule
                </Button>
              </div>
            </section>
          )}
          {previewPanel}
        </>
      )}
      {selected && (
        <>
          {detail.isLoading && <p role="status">Loading study schedule…</p>}
          {detail.isError && (
            <div>
              <p>Could not open this plan.</p>
              <Button onClick={() => void detail.refetch()}>Retry plan</Button>
            </div>
          )}
          {plan && detail.data && (
            <>
              <div className="surface-card p-4 sm:p-5 space-y-4">
                <div className="flex flex-wrap justify-between gap-3">
                  <div>
                    <h3 className="text-lg font-semibold">
                      {detail.data.course_name}
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      Exam: {plan.settings.exam} · {plan.settings.minutes}{" "}
                      minutes per study day
                    </p>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={remove.isPending}
                    onClick={() => {
                      if (
                        window.confirm(
                          "Delete this study plan? This cannot be undone.",
                        )
                      )
                        remove.mutate(selected);
                    }}
                  >
                    Delete plan
                  </Button>
                </div>
                <div>
                  <div className="flex justify-between text-xs mb-2">
                    <span>Plan completion</span>
                    <span>
                      {plan.sessions.filter((s) => s.done).length}/
                      {plan.sessions.length} sessions
                    </span>
                  </div>
                  <div className="h-2 bg-muted rounded-full overflow-hidden">
                    <div
                      className="h-full bg-primary transition-[width] duration-300 motion-reduce:transition-none"
                      style={{
                        width: `${plan.sessions.length ? (100 * plan.sessions.filter((s) => s.done).length) / plan.sessions.length : 0}%`,
                      }}
                    />
                  </div>
                  <p className="text-[11px] text-muted-foreground mt-2">
                    Completion tracks tasks, not guaranteed exam readiness.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="outline"
                    disabled={save.isPending}
                    onClick={() =>
                      makePreview({
                        ...plan,
                        settings: timeDraft ?? plan.settings,
                      })
                    }
                  >
                    <RefreshCw className="w-4 h-4 mr-2" />
                    Rebalance schedule
                  </Button>
                  <Button variant="outline" onClick={exportCalendar}>
                    <Download className="w-4 h-4 mr-2" />
                    Export Calendar
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => {
                      setSelected(null);
                      setCreating(true);
                      setCourse(detail.data!.course_name);
                      setNotes(plan.notes);
                      setSettings({ ...plan.settings, start: todayDate() });
                      setTopics(plan.topics);
                      setWarnings(plan.warnings);
                      setPreview(null);
                    }}
                  >
                    Edit topics / make a copy
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground">
                  Calendar file needs manual import. Reminders depend on your
                  calendar. Rebalancing does not update imported events; remove
                  old events before importing again.
                </p>
                <details>
                  <summary className="text-sm cursor-pointer">
                    Change available time before rebalancing
                  </summary>
                  <div className="mt-3">
                    {setupFields(timeDraft ?? plan.settings, (ss) => {
                      setTimeDraft(ss);
                      setPreview(null);
                    })}
                  </div>
                  <p className="text-xs mt-2">
                    Choose new time, then tap Rebalance schedule to preview
                    recalculated dates.
                  </p>
                </details>
              </div>
              {preview && <>{previewPanel}</>}
              {plan.warnings.slice(0, 5).map((w, i) => (
                <p key={i} className="text-xs text-muted-foreground">
                  {w}
                </p>
              ))}
              {[
                ...new Set(
                  plan.sessions.map((s) =>
                    format(
                      startOfWeek(parseISO(s.date), { weekStartsOn: 1 }),
                      "yyyy-MM-dd",
                    ),
                  ),
                ),
              ].map((week) => (
                <details
                  key={week}
                  open
                  className="surface-card overflow-hidden"
                >
                  <summary className="p-4 font-medium cursor-pointer">
                    Week of {format(parseISO(week), "d MMM")}
                  </summary>
                  <div className="px-4 pb-4 space-y-3">
                    {plan.sessions
                      .filter(
                        (s) =>
                          format(
                            startOfWeek(parseISO(s.date), { weekStartsOn: 1 }),
                            "yyyy-MM-dd",
                          ) === week,
                      )
                      .map((s) => {
                        const t = plan.topics.find((t) => t.id === s.topicId);
                        if (!t) return null;
                        return (
                          <article
                            key={s.id}
                            className="rounded-xl border border-border bg-background/50 p-3 sm:p-4 space-y-3"
                          >
                            <div className="flex gap-3 items-start">
                              <input
                                aria-label={`Complete ${t.title} ${s.date} ${s.id}`}
                                type="checkbox"
                                disabled={save.isPending}
                                checked={s.done}
                                onChange={(e) =>
                                  changeSession(s.id, {
                                    done: e.target.checked,
                                  })
                                }
                                className="mt-1 accent-primary w-4 h-4"
                              />
                              <div className="flex-1 min-w-0">
                                <div className="flex flex-wrap gap-2 text-[11px] text-muted-foreground">
                                  <span>
                                    {format(parseISO(s.date), "EEE, d MMM")} ·{" "}
                                    {s.minutes} min
                                  </span>
                                  <span className="text-primary">
                                    {s.done
                                      ? "Done"
                                      : s.date === todayDate()
                                        ? "Due today"
                                        : s.date < todayDate()
                                          ? "Needs catch-up"
                                          : "Upcoming"}{" "}
                                    ·{" "}
                                    {s.kind === "learn"
                                      ? "Learn"
                                      : s.reviewDay
                                        ? `Day ${s.reviewDay} review`
                                        : "Mixed practice"}
                                  </span>
                                </div>
                                <h4 className="font-medium mt-1 break-words">
                                  {t.title}
                                </h4>
                                <p className="text-[11px] text-primary mt-1">
                                  {t.priority === "foundation"
                                    ? "Foundation"
                                    : t.priority === "priority"
                                      ? "Priority · supplied exam guidance"
                                      : "Practice"}
                                </p>
                                <p className="text-sm text-muted-foreground mt-1">
                                  {s.kind === "learn"
                                    ? t.task
                                    : "Without looking at notes, explain the key ideas and answer the self-test questions. Then check what you missed."}
                                </p>
                              </div>
                            </div>
                            <details>
                              <summary className="text-xs text-primary cursor-pointer">
                                Test yourself · answers hidden
                              </summary>
                              <div className="mt-2 space-y-2">
                                {t.questions.map((q, i) => (
                                  <div key={i}>
                                    <p className="text-sm">
                                      {i + 1}. {q.question}
                                    </p>
                                    <details>
                                      <summary className="text-xs text-muted-foreground cursor-pointer">
                                        Show suggested answer
                                      </summary>
                                      <p className="text-sm mt-1">{q.answer}</p>
                                    </details>
                                  </div>
                                ))}
                                <p className="text-xs">
                                  Explain it simply: {t.explanation}
                                </p>
                                <p className="text-xs text-muted-foreground">
                                  Common mistake (general advice): {t.mistake}
                                </p>
                              </div>
                            </details>
                            <div className="flex flex-wrap gap-2">
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() =>
                                  onBridge(
                                    "answer",
                                    `${t.title}\n${t.questions[0]?.question ?? "Explain the main idea and show an example."}\n\nNotes: ${t.source}`,
                                  )
                                }
                              >
                                <BookOpen className="w-3 h-3 mr-1" />
                                Ask Question
                              </Button>
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() =>
                                  onBridge(
                                    "flashcards",
                                    `${t.title}\n${t.source}\n${t.concepts.join("\n")}`,
                                  )
                                }
                              >
                                <Layers className="w-3 h-3 mr-1" />
                                Make Flashcards
                              </Button>
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() =>
                                  onTutor({
                                    key: `${selected}-${t.id}`,
                                    course: detail.data!.course_name,
                                    title: t.title,
                                    notes: `Topic: ${t.title}\nNotes: ${t.source}\nKey ideas: ${t.concepts.join("\n")}\nTask: ${t.task}`,
                                  })
                                }
                              >
                                <MessageCircle className="w-3 h-3 mr-1" />
                                Quick Tutor
                              </Button>
                            </div>
                            <label className="text-xs text-muted-foreground flex gap-2">
                              <input
                                type="checkbox"
                                disabled={save.isPending}
                                checked={!!s.needsReview}
                                onChange={(e) =>
                                  changeSession(s.id, {
                                    needsReview: e.target.checked,
                                  })
                                }
                              />
                              Needs another review — included when you rebalance
                            </label>
                          </article>
                        );
                      })}
                  </div>
                </details>
              ))}
            </>
          )}
        </>
      )}
    </div>
  );
}
