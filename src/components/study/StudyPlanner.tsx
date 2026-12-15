import React, { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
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
  BookOpen,
  Trash2,
  CheckCircle2,
  ChevronRight,
} from "lucide-react";
import { format, addDays, parseISO } from "date-fns";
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
  suggestDailyMinutes,
  planCalendar,
  type StudyTopic,
  type StudyPlanData,
  type StudySession,
  type StudySettings,
} from "@/lib/studyPlanner";
import { formatMinutes } from "@/lib/studyLesson";
import { importStudyFile } from "@/lib/studyImport";
import { studyAi } from "@/lib/studyAi";
import type { TutorContext } from "./QuickTutor";
import type { Json } from "@/integrations/supabase/types";
import StudySetupFields, { studyInputClass } from "./StudySetupFields";
import SchedulePreview, { type PreviewIssues } from "./SchedulePreview";
import PlanRoadmap from "./PlanRoadmap";
import LessonRoom from "./LessonRoom";

/**
 * The one source of truth for which Study Planner screen is showing.
 * Exactly one of these renders at a time; nothing else decides visibility.
 */
type View =
  | { mode: "list" }
  | { mode: "creating"; step: "setup" | "topics" | "preview" }
  | {
      mode: "saved";
      id: string;
      name: string;
      sessions: number;
      minutes: number;
      first: string;
    }
  | { mode: "viewing"; id: string }
  | { mode: "rebalance"; id: string }
  | { mode: "lesson"; id: string; sessionId: string };

const NO_ISSUES: PreviewIssues = {
  problems: [],
  shortMinutes: 0,
  suggestedMinutes: null,
};
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const defaultSettings = (): StudySettings => ({
  start: todayDate(),
  exam: format(addDays(new Date(), 28), "yyyy-MM-dd"),
  days: [1, 3, 5],
  minutes: 60,
  time: "18:00",
});
const CREATE_STEPS = [
  ["setup", "Notes & time"],
  ["topics", "Check topics"],
  ["preview", "Preview & save"],
] as const;

export default function StudyPlanner({
  onBridge,
  onTutor,
}: {
  onBridge: (tool: "answer" | "flashcards", text: string) => void;
  onTutor: (context: TutorContext) => void;
}) {
  const { user } = useAuth(),
    cache = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const [view, setView] = useState<View>(() => {
    const id = searchParams.get("plan");
    return id && UUID.test(id) ? { mode: "viewing", id } : { mode: "list" };
  });
  const selected = "id" in view ? view.id : null;
  const [page, setPage] = useState(0);
  const [course, setCourse] = useState(""),
    [notes, setNotes] = useState(""),
    [settings, setSettings] = useState<StudySettings>(defaultSettings);
  const [topics, setTopics] = useState<StudyTopic[]>([]),
    [warnings, setWarnings] = useState<string[]>([]),
    [request, setRequest] = useState<AiProgressRequest | null>(null),
    [importing, setImporting] = useState(false);
  const [timeDraft, setTimeDraft] = useState<StudySettings | null>(null);
  const [sourcePage, setSourcePage] = useState(0),
    [showDocs, setShowDocs] = useState(false),
    [preview, setPreview] = useState<StudyPlanData | null>(null),
    [issues, setIssues] = useState<PreviewIssues>(NO_ISSUES),
    [settingsOpen, setSettingsOpen] = useState(false),
    [focusTime, setFocusTime] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  // A preview step without a preview can never show: fall back to the step before it.
  const step =
    view.mode === "creating"
      ? view.step === "preview" && !preview
        ? "topics"
        : view.step === "topics" && !topics.length
          ? "setup"
          : view.step
      : null;
  const screen = `${view.mode}-${step ?? ""}-${view.mode === "lesson" ? view.sessionId : ""}`;
  const firstScreen = useRef(true);
  useEffect(() => {
    if (firstScreen.current) {
      firstScreen.current = false;
      return;
    }
    root.current?.scrollIntoView({
      block: "start",
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "auto"
        : "smooth",
    });
  }, [screen]);
  // Keep the open plan in the address, so a reload returns to it.
  useEffect(() => {
    setSearchParams(
      (prev) => {
        if ((prev.get("plan") ?? null) === selected) return prev;
        const next = new URLSearchParams(prev);
        if (selected) next.set("plan", selected);
        else next.delete("plan");
        return next;
      },
      { replace: true },
    );
  }, [selected, setSearchParams]);
  useEffect(() => {
    if (!focusTime) return;
    const input = root.current?.querySelector<HTMLInputElement>(
      '[aria-label="Minutes per study day"]',
    );
    input?.scrollIntoView({ block: "center" });
    input?.focus({ preventScroll: true });
    input?.select();
  }, [focusTime]);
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
  // Saving never changes the screen by itself: each caller decides what happens next.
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
      return res.data.id as string;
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
    },
    onError: (_error, payload, context) => {
      if (context) cache.setQueryData(context.key, context.previous);
      toast.error(
        payload.id
          ? "Could not save. Your plan is unchanged; please try again."
          : "Your plan was NOT saved. Check your connection and tap Save study plan again.",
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
      setView({ mode: "list" });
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
      setView({ mode: "creating", step: "topics" });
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
  const makePreview = (existing?: StudyPlanData, override?: StudySettings) => {
    const ts = existing?.topics ?? topics,
      ss = override ?? existing?.settings ?? settings;
    try {
      if (!ts.length) throw new Error("Add at least one topic.");
      ts.forEach((t) => topicSchema.parse(t));
      scheduleSchema.parse(ss);
      if (!existing && ss.start < todayDate())
        throw new Error("Choose today or a future start date.");
      const previous = existing?.sessions ?? [],
        from = existing ? todayDate() : ss.start;
      const built = buildStudySchedule(ts, ss, previous, from);
      setPreview({
        ...(existing ?? {}),
        settings: ss,
        topics: ts,
        sessions: built.sessions,
        warnings: [
          ...new Set([...(existing?.warnings ?? warnings), ...built.warnings]),
        ],
        notes: existing?.notes ?? notes,
        chat: existing?.chat ?? [],
      });
      setIssues({
        problems: built.unscheduled,
        shortMinutes: built.shortMinutes,
        suggestedMinutes: built.unscheduled.length
          ? suggestDailyMinutes(ts, ss, previous, from)
          : null,
      });
      setView(
        existing && selected
          ? { mode: "rebalance", id: selected }
          : { mode: "creating", step: "preview" },
      );
    } catch (e) {
      toast.error(
        e instanceof Error && e.message.length < 180
          ? e.message
          : "Check topic names, times, dates and prerequisites.",
      );
    }
  };
  const savePreview = () => {
    if (!preview || issues.problems.length) return;
    if (view.mode === "rebalance" && detail.data)
      save.mutate(
        { id: view.id, name: detail.data.course_name, data: preview },
        {
          onSuccess: () => {
            setPreview(null);
            setTimeDraft(null);
            setView({ mode: "viewing", id: view.id });
            toast.success("New schedule applied and saved.");
          },
        },
      );
    else if (view.mode === "creating")
      save.mutate(
        { name: course.trim(), data: preview },
        {
          onSuccess: (id) => {
            const open = preview.sessions.filter((s) => !s.done);
            setView({
              mode: "saved",
              id,
              name: course.trim(),
              sessions: open.length,
              minutes: open.reduce((a, s) => a + s.minutes, 0),
              first: open[0]?.date ?? preview.settings.start,
            });
            setPreview(null);
            setCourse("");
            setNotes("");
            setTopics([]);
            setWarnings([]);
            setSettings(defaultSettings());
          },
        },
      );
  };
  const changeSession = (
    id: string,
    patch: Partial<StudySession>,
    then?: () => void,
  ) => {
    if (plan && detail.data && selected)
      save.mutate(
        {
          id: selected,
          name: detail.data.course_name,
          data: {
            ...plan,
            sessions: plan.sessions.map((s) =>
              s.id === id ? { ...s, ...patch } : s,
            ),
          },
        },
        { onSuccess: then },
      );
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
  const lessonSession =
    view.mode === "lesson"
      ? plan?.sessions.find((s) => s.id === view.sessionId)
      : undefined;
  const lessonTopic =
    lessonSession && plan?.topics.find((t) => t.id === lessonSession.topicId);
  const tutorFor = (t: StudyTopic): TutorContext => ({
    key: `${selected}-${t.id}`,
    course: detail.data?.course_name ?? "",
    title: t.title,
    notes: `Topic: ${t.title}\nNotes: ${t.source}\nKey ideas: ${t.concepts.join("\n")}\nTask: ${t.task}`,
  });
  const inLesson = view.mode === "lesson" && !!lessonSession && !!lessonTopic;
  return (
    <div ref={root} className="space-y-5 scroll-mt-16 sm:scroll-mt-28 pb-16 sm:pb-0">
      {!inLesson && (
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="t-section flex items-center gap-2">
              <CalendarDays className="w-5 h-5 text-primary" />
              Study Planner
            </h2>
            <p className="text-sm text-muted-foreground mt-1">
              Your notes. A clear weekly plan. Time to remember what you learn.
            </p>
          </div>
          {view.mode === "list" ? (
            <Button
              onClick={() => {
                setPreview(null);
                setView({ mode: "creating", step: "setup" });
              }}
            >
              <Plus className="w-4 h-4 mr-1" />
              New study plan
            </Button>
          ) : (
            view.mode !== "saved" && (
              <Button
                variant="outline"
                onClick={() => {
                  setPreview(null);
                  setView({ mode: "list" });
                }}
              >
                <ArrowLeft className="w-4 h-4 mr-1" />
                My plans
              </Button>
            )
          )}
        </div>
      )}

      {view.mode === "list" && (
        <div key="list" className="study-step space-y-5">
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
              <h3 className="font-semibold">
                {page ? "No more plans." : "Less cramming. More direction."}
              </h3>
              <p className="text-sm text-muted-foreground mt-2">
                {page
                  ? "Go back to see your saved plans."
                  : "Import notes, review topics, then build study and revision sessions around your exam. Saved plans show up here."}
              </p>
            </div>
          )}
          <div className="grid sm:grid-cols-2 gap-3">
            {list.data?.map((p) => (
              <button
                key={p.id}
                data-testid={`study-plan-${p.id}`}
                className="focus-ring surface-card p-4 text-left flex items-center gap-3 hover:border-primary/50 transition-colors duration-200"
                onClick={() => {
                  setTimeDraft(null);
                  setPreview(null);
                  setSettingsOpen(false);
                  setView({ mode: "viewing", id: p.id });
                }}
              >
                <CalendarDays className="w-5 h-5 text-primary shrink-0" />
                <div className="flex-1 min-w-0">
                  <h3 className="font-medium break-words">{p.course_name}</h3>
                  <p className="text-xs text-muted-foreground mt-1">
                    Saved {format(parseISO(p.created_at), "d MMM yyyy")} · Open
                    roadmap
                  </p>
                </div>
                <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0" />
              </button>
            ))}
          </div>
          {(page > 0 || (list.data?.length ?? 0) >= 12) && (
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
          )}
        </div>
      )}

      {view.mode === "creating" && (
        <ol
          className="flex items-center gap-2"
          aria-label="Steps to create a plan"
        >
          {CREATE_STEPS.map(([id, label], i) => {
            const at = CREATE_STEPS.findIndex(([s]) => s === step);
            return (
              <li
                key={id}
                aria-current={id === step ? "step" : undefined}
                className={`flex-1 min-w-0 rounded-lg border px-2 py-2 text-center text-[11px] sm:text-xs transition-colors duration-200 ${id === step ? "border-primary bg-primary/15 text-foreground font-semibold" : i < at ? "border-primary/40 text-primary" : "border-border text-muted-foreground"}`}
              >
                <span className="block truncate">
                  {i + 1}. {label}
                </span>
              </li>
            );
          })}
        </ol>
      )}

      {view.mode === "creating" && step === "setup" && (
        <div key="setup" className="study-step space-y-5">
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
                className={studyInputClass}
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
                className={`${studyInputClass} min-h-[180px]`}
                placeholder="Paste notes here, or import them above. Add lecturer guidance and past-paper information if available."
              />
            </label>
            <p
              className={`text-xs ${notes.length > STUDY_MAX_CHARS ? "text-destructive" : "text-muted-foreground"}`}
            >
              {notes.length.toLocaleString()} / 24,000 characters · Review
              extracted text before continuing. Nothing is silently cut.
            </p>
            <h3 className="font-medium" id="study-time-heading">
              2. Your available time
            </h3>
            <StudySetupFields
              value={settings}
              onChange={(ss) => {
                setSettings(ss);
                setPreview(null);
              }}
            />
            <p className="text-xs text-muted-foreground">
              One course at a time. Allow time for other courses when choosing
              your daily minutes.
            </p>
            {topics.length > 0 ? (
              <div className="flex flex-col sm:flex-row sm:flex-wrap gap-2">
                <Button onClick={() => makePreview()}>
                  Preview study schedule
                </Button>
                <Button
                  variant="outline"
                  onClick={() => setView({ mode: "creating", step: "topics" })}
                >
                  Back to my topics
                </Button>
                <Button
                  variant="ghost"
                  disabled={!!request || importing}
                  onClick={() => void generate()}
                >
                  <Sparkles className="w-4 h-4 mr-2" />
                  Organise topics again
                </Button>
              </div>
            ) : (
              <Button
                size="lg"
                disabled={!!request || importing}
                onClick={() => void generate()}
              >
                <Sparkles className="w-4 h-4 mr-2" />
                Organise my topics
              </Button>
            )}
            <p className="text-xs text-muted-foreground">
              AI generation uses credits. Saving, checking tasks and date-only
              rebalancing do not.
            </p>
            {request && <AiProgress task="study" request={request} />}
          </div>
        </div>
      )}

      {view.mode === "creating" && step === "topics" && (
        <div key="topics" className="study-step space-y-5">
          <section className="space-y-3">
            <h3 className="font-semibold">
              Check your topics before scheduling
            </h3>
            <p className="text-sm text-muted-foreground">
              Rename, remove or add topics so this matches your course. Then
              preview your schedule.
            </p>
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
                    className={studyInputClass}
                    value={t.title}
                    onChange={(e) => updateTopic(i, { title: e.target.value })}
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
                      className={studyInputClass}
                      value={t.task}
                      onChange={(e) => updateTopic(i, { task: e.target.value })}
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
                      className={`${studyInputClass} !w-24`}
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
                    className={`${studyInputClass} mt-1`}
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
              <Button size="lg" onClick={() => makePreview()}>
                Preview study schedule
              </Button>
              <Button
                variant="ghost"
                onClick={() => setView({ mode: "creating", step: "setup" })}
              >
                Back to notes and time
              </Button>
            </div>
          </section>
        </div>
      )}

      {((view.mode === "creating" && step === "preview") ||
        (view.mode === "rebalance" && !!detail.data)) &&
        preview && (
          <div key="preview" className="study-step">
            <SchedulePreview
              preview={preview}
              issues={issues}
              rebalancing={view.mode === "rebalance"}
              saving={save.isPending}
              onSave={savePreview}
              onBack={() => {
                if (view.mode === "rebalance") {
                  setPreview(null);
                  setView({ mode: "viewing", id: view.id });
                } else setView({ mode: "creating", step: "topics" });
              }}
              onAdjust={() => {
                if (view.mode === "rebalance") {
                  setPreview(null);
                  setSettingsOpen(true);
                  setView({ mode: "viewing", id: view.id });
                } else setView({ mode: "creating", step: "setup" });
                setFocusTime((n) => n + 1);
              }}
              onUseSuggested={(minutes) => {
                const next = { ...preview.settings, minutes };
                if (view.mode === "rebalance") {
                  setTimeDraft(next);
                  if (plan) makePreview(plan, next);
                } else {
                  setSettings(next);
                  makePreview(undefined, next);
                }
              }}
            />
          </div>
        )}

      {view.mode === "saved" && (
        <section
          key="saved"
          role="status"
          data-testid="plan-saved"
          className="study-step surface-card border-primary/50 p-6 sm:p-8 text-center space-y-4"
        >
          <CheckCircle2 className="w-14 h-14 text-primary mx-auto check-pop" />
          <div>
            <h3 className="text-xl font-display font-semibold">
              Your plan is saved
            </h3>
            <p className="text-sm text-muted-foreground mt-2 break-words">
              <strong className="text-foreground">{view.name}</strong> is saved
              to your account. It will still be here when you close the app or
              reload the page.
            </p>
          </div>
          <p className="text-sm">
            {view.sessions} sessions · {formatMinutes(view.minutes)} of study ·
            first session {format(parseISO(view.first), "EEE, d MMM")}
          </p>
          <div className="flex flex-col sm:flex-row justify-center gap-2">
            <Button
              size="lg"
              onClick={() => {
                setSettingsOpen(false);
                setView({ mode: "viewing", id: view.id });
              }}
            >
              Open my roadmap
            </Button>
            <Button
              size="lg"
              variant="outline"
              onClick={() => setView({ mode: "list" })}
            >
              Back to my plans
            </Button>
          </div>
        </section>
      )}

      {(view.mode === "viewing" ||
        view.mode === "lesson" ||
        (view.mode === "rebalance" && !detail.data)) && (
        <>
          {detail.isLoading && <p role="status">Loading study schedule…</p>}
          {detail.isError && (
            <div className="surface-card p-5 space-y-3">
              <p>Could not open this plan. It may have been deleted.</p>
              <Button onClick={() => void detail.refetch()}>Retry plan</Button>
            </div>
          )}
        </>
      )}

      {inLesson && detail.data && (
        <div key={`lesson-${lessonSession.id}`} className="study-step">
          <LessonRoom
            courseName={detail.data.course_name}
            session={lessonSession}
            topic={lessonTopic}
            saving={save.isPending}
            onBack={(progress) => {
              if (progress) changeSession(lessonSession.id, { progress });
              setView({ mode: "viewing", id: view.id });
            }}
            onSave={(patch, leave) =>
              changeSession(
                lessonSession.id,
                patch,
                leave
                  ? () => {
                      setView({ mode: "viewing", id: view.id });
                      toast.success(
                        patch.done ? "Lesson complete and saved." : "Saved.",
                      );
                    }
                  : undefined,
              )
            }
            onAsk={() =>
              onBridge(
                "answer",
                `${lessonTopic.title}\n${lessonTopic.questions[0]?.question ?? "Explain the main idea and show an example."}\n\nNotes: ${lessonTopic.source}`,
              )
            }
            onFlashcards={() =>
              onBridge(
                "flashcards",
                `${lessonTopic.title}\n${lessonTopic.source}\n${lessonTopic.concepts.join("\n")}`,
              )
            }
            onTutor={() => onTutor(tutorFor(lessonTopic))}
          />
        </div>
      )}

      {(view.mode === "viewing" || (view.mode === "lesson" && !inLesson)) &&
        plan &&
        detail.data && (
          <div key="roadmap" className="study-step">
            <PlanRoadmap
              courseName={detail.data.course_name}
              plan={plan}
              saving={save.isPending}
              deleting={remove.isPending}
              timeDraft={timeDraft}
              onTimeDraft={setTimeDraft}
              settingsOpen={settingsOpen}
              onSettingsOpen={setSettingsOpen}
              onOpen={(sessionId) =>
                setView({ mode: "lesson", id: view.id, sessionId })
              }
              onRebalance={() =>
                makePreview({ ...plan, settings: timeDraft ?? plan.settings })
              }
              onExport={exportCalendar}
              onEditCopy={() => {
                setCourse(detail.data!.course_name);
                setNotes(plan.notes);
                setSettings({ ...plan.settings, start: todayDate() });
                setTopics(plan.topics);
                setWarnings(plan.warnings);
                setPreview(null);
                setView({ mode: "creating", step: "topics" });
              }}
              onDelete={() => {
                if (
                  window.confirm(
                    "Delete this study plan? This cannot be undone.",
                  )
                )
                  remove.mutate(view.id);
              }}
            />
          </div>
        )}
    </div>
  );
}
