import React, { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import type { Json } from "@/integrations/supabase/types";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { useIsMobile } from "@/hooks/use-mobile";
import AiProgress from "@/components/AiProgress";
import { startAiProgress, type AiProgressRequest } from "@/lib/aiProgress";
import { studyAi } from "@/lib/studyAi";
import { renderAiMarkdown } from "@/lib/renderAiMarkdown";
import { toast } from "sonner";
import { Send } from "lucide-react";
export interface TutorContext {
  key: string;
  course: string;
  notes: string;
  title: string;
}
export default function QuickTutor({
  open,
  onOpenChange,
  context,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  context: TutorContext;
}) {
  const mobile = useIsMobile();
  const { user } = useAuth();
  const cache = useQueryClient();
  const saved = useQuery({
    queryKey: ["study-tutor", user?.id, context.key],
    enabled: open && !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("study_tutor_threads")
        .select("messages")
        .eq("context_key", context.key)
        .maybeSingle();
      if (error) throw error;
      return (data?.messages ?? []) as unknown as {
        role: "user" | "assistant";
        content: string;
      }[];
    },
  });
  const [threads, setThreads] = useState<
    Record<string, { role: "user" | "assistant"; content: string }[]>
  >({});
  const [input, setInput] = useState(""),
    [request, setRequest] = useState<AiProgressRequest | null>(null),
    [partial, setPartial] = useState("");
  const messages = threads[context.key] ?? saved.data ?? [];
  const send = async () => {
    if (
      !input.trim() ||
      input.length > 3000 ||
      request ||
      saved.isLoading ||
      saved.isError
    )
      return;
    const key = context.key,
      next = [...messages, { role: "user" as const, content: input.trim() }];
    setThreads((old) => ({ ...old, [key]: next }));
    setInput("");
    setRequest(startAiProgress(input.length));
    setPartial("");
    try {
      const reply = await studyAi(
        "tutor",
        context.course,
        context.notes,
        next
          .slice(-12)
          .map((m) => ({ ...m, content: m.content.slice(0, 3000) })),
        setPartial,
      );
      setPartial("");
      const completed = [
        ...next,
        { role: "assistant" as const, content: reply },
      ];
      setThreads((old) => ({ ...old, [key]: completed }));
      const { data, error } = await supabase.rpc("append_study_tutor_turn", {
        p_context_key: key,
        p_turn_id: crypto.randomUUID(),
        p_question: next.at(-1)!.content,
        p_reply: reply,
      });
      if (error)
        toast.error(
          "Reply is here, but conversation could not save for your next visit.",
        );
      else {
        cache.setQueryData(["study-tutor", user?.id, key], data);
        setThreads((old) => {
          const clean = { ...old };
          delete clean[key];
          return clean;
        });
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not get a reply.");
      setInput(next.at(-1)!.content);
      setThreads((old) => ({ ...old, [key]: messages }));
    } finally {
      setRequest(null);
      setPartial("");
    }
  };
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side={mobile ? "bottom" : "right"}
        className={`${mobile ? "h-[85dvh] rounded-t-2xl" : "w-full sm:max-w-lg"} flex flex-col p-4 motion-reduce:transition-none motion-reduce:animate-none`}
      >
        <SheetHeader className="pr-6">
          <SheetTitle>Quick Tutor</SheetTitle>
          <SheetDescription>
            {context.title} · Ask for a simple explanation or example.
          </SheetDescription>
        </SheetHeader>
        <div
          className="flex-1 min-h-0 overflow-y-auto space-y-4 py-3"
          aria-label="Tutor conversation"
        >
          {saved.isLoading && <p role="status">Loading conversation…</p>}
          {saved.isError && (
            <div>
              <p>Could not load saved conversation.</p>
              <Button variant="outline" onClick={() => void saved.refetch()}>
                Retry conversation
              </Button>
            </div>
          )}
          {!messages.length && !saved.isLoading && (
            <div className="surface-card p-4 text-sm text-muted-foreground">
              Your study material is ready. Ask a question below. Opening tutor
              does not use AI credits.
            </div>
          )}
          {messages.map((m, i) => (
            <div
              key={i}
              className={`rounded-xl p-3 text-sm break-words ${m.role === "user" ? "bg-primary/10 ml-5" : "bg-muted mr-3"}`}
            >
              <p className="text-xs text-primary mb-1">
                {m.role === "user" ? "You" : "Tutor"}
              </p>
              {m.role === "assistant" ? renderAiMarkdown(m.content) : m.content}
            </div>
          ))}
          {request && (
            <>
              <AiProgress task="chat" request={request} />
              {partial && renderAiMarkdown(partial)}
            </>
          )}
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void send();
          }}
          className="shrink-0 space-y-2 pb-[env(safe-area-inset-bottom)]"
        >
          <label htmlFor="tutor-question" className="text-xs">
            Your question · {input.length}/3,000 characters
          </label>
          <div className="flex gap-2">
            <textarea
              id="tutor-question"
              className="w-full min-h-[70px] max-h-32 rounded-lg bg-background border border-border p-2 text-sm"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Explain this topic simply…"
            />
            <Button
              type="submit"
              disabled={
                !!request ||
                saved.isLoading ||
                saved.isError ||
                !input.trim() ||
                input.length > 3000
              }
              aria-label="Send tutor question"
            >
              <Send className="w-4 h-4" />
            </Button>
          </div>
          <p className="text-[10px] text-muted-foreground">
            Replies use AI credits. AI can make mistakes; check important
            details against your notes.
          </p>
        </form>
      </SheetContent>
    </Sheet>
  );
}
