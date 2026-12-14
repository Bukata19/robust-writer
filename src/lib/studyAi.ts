import { supabase } from "@/integrations/supabase/client";
export async function studyAi(
  mode: "topics" | "tutor",
  course: string,
  notes: string,
  messages: { role: "user" | "assistant"; content: string }[] = [],
  onText?: (text: string) => void,
) {
  const { data } = await supabase.auth.getSession();
  if (!data.session) throw new Error("Please sign in again.");
  const res = await fetch(
    `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/study-planner`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${data.session.access_token}`,
        apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
      },
      body: JSON.stringify({ mode, course, notes, messages }),
    },
  );
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || "AI request failed. Try again.");
  }
  if (!res.body) throw new Error("No AI response.");
  let buffer = "",
    output = "",
    done = false;
  const decoder = new TextDecoder(),
    reader = res.body.getReader();
  const line = (line: string) => {
    if (!line.startsWith("data:")) return;
    const event = JSON.parse(line.slice(5));
    if (event.error) throw new Error(event.error);
    if (event.text) {
      output += event.text;
      onText?.(output);
    }
    if (event.done) done = true;
  };
  try {
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      buffer += decoder.decode(chunk.value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      lines.forEach(line);
    }
    buffer += decoder.decode();
    if (buffer.trim()) line(buffer);
    if (!done)
      throw new Error("AI response stopped early. Try again when ready.");
    return output;
  } finally {
    reader.releaseLock();
  }
}
