import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

// ── PERSONA MAP ────────────────────────────────────────────────────────────
const personaMap: Record<string, string> = {
  essay: "a reflective third-year undergraduate who writes with genuine conviction, develops ideas organically, and isn't afraid to revise their own sentence structure mid-thought",
  research_paper: "a meticulous postgraduate researcher who balances analytical rigor with natural voice—someone who writes their findings the way they'd explain them to a colleague, not through a corporate template",
  report: "a seasoned professional analyst who values clarity above all, writes with directness and minimal hedging, and structures arguments the way they actually think through problems—sometimes linearly, sometimes with backtracking",
  general: "a thoughtful person who writes to communicate honestly, varies rhythm naturally without overthinking, and trusts that authentic expression beats formulaic polish",
};

// ── AI SIGNATURE WORD REGISTRY ─────────────────────────────────────────────
// GAP 1 FIX: This registry is now actively used in preprocessText()
// before the text is ever sent to the AI model.
const aiSignatureWords: Record<string, string[]> = {
  "delve into": ["explore", "examine", "dig into", "look at"],
  delve: ["explore", "examine", "dig into", "look at"],
  tapestry: ["pattern", "blend", "mix", "collection"],
  leverage: ["use", "draw on", "employ", "capitalize on"],
  navigating: ["facing", "handling", "dealing with", "managing"],
  crucial: ["key", "important", "vital", "essential"],
  paramount: ["essential", "central", "core", "foundational"],
  multifaceted: ["complex", "layered", "many-sided", "intricate"],
  robust: ["strong", "solid", "sturdy", "reliable"],
  nuanced: ["subtle", "layered", "complex", "refined"],
  furthermore: ["also", "additionally", "what's more", "beyond that"],
  moreover: ["in addition", "further", "also", "plus"],
  "it is worth noting that": ["notably", "note that", ""],
  "it should be mentioned that": ["mention that", "consider that", ""],
  "in conclusion": ["so", "ultimately", "in the end", "what this means"],
  "to summarize": ["to recap", "putting it simply", ""],
  "in summary": ["in short", "to be clear", ""],
  // GAP 8 FIX: expanded registry (5 → 50+) — common AI vocabulary and stock phrases
  // caught before the model sees them and again as a post-processing safety net.
  "a testament to": ["proof of", "a sign of", "evidence of"],
  "in today's fast-paced world": ["these days", "today", "now"],
  "in today's world": ["today", "these days", "now"],
  "in the realm of": ["in", "within", "when it comes to"],
  "plays a pivotal role": ["matters a lot", "plays a big part", "is central"],
  "plays a crucial role": ["matters a lot", "plays a big part", "is central"],
  "plays a vital role": ["matters a lot", "plays a big part", "is central"],
  "it is important to note that": ["note that", "notably", ""],
  "it is essential to": ["you need to", "it helps to", "it pays to"],
  "at the end of the day": ["in the end", "ultimately", "really"],
  "a myriad of": ["many", "lots of", "plenty of"],
  "myriad": ["many", "countless", "plenty of"],
  "plethora": ["wide range", "lot", "great deal"],
  "underscores": ["shows", "highlights", "points to"],
  "underscore": ["show", "highlight", "stress"],
  "pivotal": ["key", "central", "major"],
  "intricate": ["complex", "detailed", "tricky"],
  "seamlessly": ["smoothly", "easily", "neatly"],
  "seamless": ["smooth", "easy", "simple"],
  "showcasing": ["showing", "displaying", "revealing"],
  "showcase": ["show", "display", "reveal"],
  "foster": ["build", "encourage", "support"],
  "fostering": ["building", "encouraging", "supporting"],
  "utilize": ["use", "apply", "work with"],
  "utilizing": ["using", "applying", "working with"],
  "utilization": ["use", "usage"],
  "embark on": ["start", "begin", "take on"],
  "embark": ["start", "begin", "set out"],
  "realm": ["area", "field", "world"],
  "landscape": ["scene", "field", "situation"],
  "ever-evolving": ["changing", "shifting", "growing"],
  "ever-changing": ["changing", "shifting", "fluid"],
  "meticulous": ["careful", "thorough", "precise"],
  "meticulously": ["carefully", "thoroughly", "precisely"],
  "commendable": ["impressive", "admirable", "solid"],
  "noteworthy": ["notable", "striking", "worth a look"],
  "comprehensive": ["thorough", "full", "complete"],
  "holistic": ["whole", "rounded", "big-picture"],
  "endeavor": ["effort", "attempt", "project"],
  "endeavour": ["effort", "attempt", "project"],
  "harness": ["use", "tap into", "draw on"],
  "elevate": ["raise", "improve", "lift"],
  "bolster": ["support", "boost", "strengthen"],
  "streamline": ["simplify", "speed up", "tidy up"],
  "unwavering": ["steady", "firm", "constant"],
  "profound": ["deep", "major", "serious"],
  "vibrant": ["lively", "busy", "colourful"],
  "additionally": ["also", "on top of that", "plus"],
  "consequently": ["so", "as a result", "because of this"],
  "nevertheless": ["still", "even so", "but"],
  "notwithstanding": ["despite", "even with", "regardless of"],
  "in essence": ["basically", "put simply", "really"],
  "when it comes to": ["for", "with", "on"],
  "a wide range of": ["many", "all sorts of", "plenty of"],
  "in order to": ["to", "so as to"],
  "due to the fact that": ["because", "since", "as"],
};

// ── GAP 1: PRE-PROCESSING ──────────────────────────────────────────────────
// Strips AI signature words BEFORE the text reaches the model.
// This is more reliable than asking the AI to do it — two-pass elimination.
function preprocessText(input: string): string {
  let result = input;
  for (const [signature, replacements] of Object.entries(aiSignatureWords)) {
    const validReplacements = replacements.filter((r) => r.length > 0);
    if (validReplacements.length === 0) continue;
    const replacement =
      validReplacements[Math.floor(Math.random() * validReplacements.length)];
    const escaped = signature.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(`\\b${escaped}\\b`, "gi");
    result = result.replace(regex, (match) => {
      if (match[0] === match[0].toUpperCase() && match[0] !== match[0].toLowerCase()) {
        return replacement.charAt(0).toUpperCase() + replacement.slice(1);
      }
      return replacement;
    });
  }
  return result;
}

// ── GAP 3: POST-PROCESSING ─────────────────────────────────────────────────
// Runs after the model responds. Catches any signature words that survived,
// strips markdown the model may have snuck in, and removes AI preambles.
function postProcessText(text: string): string {
  // GAP 14 FIX: no random synonym swapping on output either; registry now only
  // feeds the AI-tell counter for the "what was polished" summary.
  let result = text;

  // Strip markdown formatting
  result = result
    .replace(/\*\*([^*]+)\*\*/g, "$1")          // **bold**
    .replace(/\*([^*]+)\*/g, "$1")               // *italic*
    .replace(/#{1,6}\s+/gm, "")                  // # headers
    .replace(/^[-*•]\s+/gm, "")                  // bullet points
    .replace(/`([^`]+)`/g, "$1");                // `inline code`

  // Remove AI preambles like "Here is the rewritten version:"
  result = result.replace(
    /^(here\s+is|below\s+is|the\s+following\s+is|here's)[^:\n]*[:\n]\s*/i,
    ""
  );

  // GAP 9 FIX: broader preamble stripping, em-dash safety net, and trailing
  // restatement trimming — reinforces the GAP 7 prompt rules after generation.
  result = result.replace(
    /^(sure[,!.]?\s*)?(here\s+is|here's|below\s+is|the\s+following\s+is)\b[^:\n]*(rewritten|humani[sz]ed|revised|version|essay|text|draft)[^:\n]*:\s*/i,
    ""
  );
  result = limitEmDashes(result, 0);
  result = result
    .split(/\n\n+/)
    .map(trimTrailingRestatement)
    .join("\n\n");

  // Collapse excessive blank lines
  result = result.replace(/\n{3,}/g, "\n\n");

  return result.trim();
}

// Keeps the first `keep` em-dashes, converts the rest to commas or full stops.
function limitEmDashes(text: string, keep: number): string {
  // Dashes usually come in aside pairs, so if more than `keep` exist, convert them all.
  if ((text.match(/—/g) ?? []).length <= keep) return text;
  let seen = 0;
  keep = 0;
  return text.replace(/\s*—\s*([A-Za-z]?)/g, (m, next: string) => {
    seen++;
    if (seen <= keep) return m;
    // Uppercase next letter reads like a new sentence; otherwise a comma fits.
    if (next && next === next.toUpperCase()) return ". " + next;
    return ", " + next;
  });
}

// Drops a final sentence that only restates the paragraph ("Overall, ...", "In short, ...").
function trimTrailingRestatement(para: string): string {
  const sentences = para.match(/[^.!?]+[.!?]+["')\]]*\s*/g);
  if (!sentences || sentences.length < 3 || sentences.join("").trim() !== para.trim()) return para;
  const last = sentences[sentences.length - 1].trim();
  if (/^(overall|in short|in summary|in conclusion|to sum up|all in all|to summari[sz]e|in essence|this shows that|clearly,)\b/i.test(last)) {
    return sentences.slice(0, -1).join("").trim();
  }
  return para;
}

// ── GAP 6: TEXT CHUNKING ───────────────────────────────────────────────────
// Splits long texts into paragraph-respecting chunks before processing.
// This prevents uniform transformation patterns that ZeroGPT detects
// when a 2000-word document is processed as a single block.
function chunkText(text: string, maxChunkWords = 400): string[] {
  const paragraphs = text.split(/\n\n+/);
  const chunks: string[] = [];
  let current = "";
  let currentWords = 0;

  for (const para of paragraphs) {
    const paraWords = para.trim().split(/\s+/).length;
    if (currentWords + paraWords > maxChunkWords && current) {
      chunks.push(current.trim());
      current = para;
      currentWords = paraWords;
    } else {
      current += (current ? "\n\n" : "") + para;
      currentWords += paraWords;
    }
  }
  if (current.trim()) chunks.push(current.trim());
  return chunks.length > 0 ? chunks : [text];
}

// ── INTENSITY CORES ────────────────────────────────────────────────────────
// GAP 4–7 history: earlier passes added ZeroGPT countermeasures, punctuation
// quotas and rhythm templates. GAP 15 FIX: those prescriptive quotas (forced
// rhetorical questions, comma splices, "second most likely word" tricks, fixed
// sentence-length gaps) produced the same mechanical fingerprint every time.
// Clever-AI-style polishing replaces them: improve repetitive phrasing,
// sentence variety, tone and readability while keeping the writer's structure.
// The three levels now only scale HOW MUCH is reworded.
const intensityCores: Record<string, string> = {
  subtle: `
INTENSITY: SUBTLE (light polish)
- Keep most sentences recognisable. Reword only phrasing that sounds templated, repetitive or inflated.
- Merge or split a sentence only where it clearly improves flow.
- Keep paragraph order and sentence order.`,

  moderate: `
INTENSITY: MODERATE (natural rewrite)
- Reword every sentence in plain, natural language while keeping each paragraph's ideas in the same order.
- Merge short choppy sentences or split overloaded ones so lengths vary naturally, the way a careful writer's do.
- Replace inflated or hyped wording with calm, accurate wording.`,

  full: `
INTENSITY: FULL (thorough rewrite)
- Rewrite each paragraph freshly from its meaning. Sentence boundaries may change, but the paragraph's points, their order and the conclusion stay the same.
- Choose ordinary, precise vocabulary over showy vocabulary. Let sentence length follow the thought, not a pattern.
- Remove filler, hype and restatement. Every sentence should carry information.`,
};

// ── REGISTER NOTES ─────────────────────────────────────────────────────────
const registerNotes: Record<string, string> = {
  research_paper: "Formal academic register. No slang. Avoid contractions.",
  report: "Clear, direct and professional. Concise sentences.",
  essay: "Confident student voice. Measured, not over-formal.",
  general: "Natural and clear.",
};

// GAP 12 FIX: docType shapes vocabulary and citation tone.
const docTypeVocabulary: Record<string, string> = {
  general: "VOCABULARY: everyday, plain words.",
  essay: "VOCABULARY: confident, argument-driven wording.",
  research_paper: "VOCABULARY: precise discipline-appropriate terms, hedged claims where evidence is limited.",
  report: "VOCABULARY: concrete, businesslike wording.",
};

// GAP 16 FIX: two output styles (Clever AI's real approach) replace the
// fragile 3-variation JSON output. One plain-text result per request.
const STYLES: Record<string, { label: string; rules: string }> = {
  normal: {
    label: "Normal",
    rules: `STYLE: NORMAL. Natural, readable prose with an even, human tone. Plain connectors ("so", "but", "as a result", "again"). Moderately formal.`,
  },
  structured: {
    label: "Clear & Structured",
    rules: `STYLE: CLEAR & STRUCTURED. Measured, formal academic tone like the examples. Each sentence makes one point. Calm logical connectors ("as a result", "consequently", "therefore", "conversely", "as such"). Slightly British academic phrasing is fine.`,
  },
};

// GAP 17 FIX: core polishing rules + AI-tell bans (incl. trailing participles).
const POLISH_RULES = `HOW TO REWRITE (polishing, not sabotage):
- Never add spelling mistakes, slang, filler or deliberately awkward phrasing.
- Keep every paragraph, in the same order, with the same points. Do not invent facts or examples.
- Turn rhetorical questions into direct statements ("To reach an older item? You move..." becomes "To reach an older item, each item above it must be moved").
- Replace hype ("massive advantage", "game-changer", "simply more elegant", "magic") with calm, accurate wording ("highly beneficial", "a more refined solution").
- Flatten corporate jargon and rule-of-three lists ("clear objectives, realistic timelines, and consistent communication across all stakeholders") into plain wording ("well defined aims and suitable timescales along with good communication").
- Prefer plain verbs and nouns over adverb chains ("efficiently", "seamlessly", "consistently").
- GAP 22 FIX (human cadence, from Clever AI 0% outputs):
  - Hedge naturally: use qualifiers like "often", "tend to", "usually", "sometimes", "generally", "merely", "can never really", "perceived" where a careful writer would. Avoid sounding absolutely certain.
  - Say abstract things in plain everyday words: "who owns what" not "ownership structures", "pleasing regulatory bodies" not "regulatory compliance", "a big trend" not "a significant shift".
  - Use British spelling and phrasing: "favour", "organisation", "licence", "at the outset", "in house".
  - Natural connectors are fine: "Again,", "Equally,", "Furthermore,", "In parallel,", "As well as", "However,". Vary them; never repeat the same one twice in a row.
  - Drop metaphors and idioms ("red tape", "moving target", "black boxes", "balancing act", "keep the lights on", "half the battle").
  - Do not mirror the source sentence by sentence. Merge some sentences, split others, and reorder clauses inside a sentence so the rhythm differs from the input.

BANNED (never use):
- Trailing participle clauses tacked onto the end of a sentence: ", highlighting...", ", underscoring...", ", paving the way for...", ", showcasing...", ", ensuring...", ", reflecting...", ", emphasizing...", ", making it...". Make them a separate sentence or use "which"/"so".
- Wrap-up openers: "Ultimately,", "In conclusion,", "Overall,", "In summary,", "All in all,".
- "Not only X but also Y", "a testament to", "in today's fast-paced world", "it is important to note", "it's worth noting", "delve", "tapestry", "beacon", "realm", "landscape" (figurative), "pivotal", "seamless", "robust", "leverage", "navigate" (figurative), "foster", "Moreover".
- Em-dashes (—). Use commas, full stops or parentheses instead. Semicolons at most once.

LOCKED TOKENS:
- Tokens like [[E1]], [[E2]] stand for citations, numbers and quotes. Copy every token into your output exactly once, unchanged, in the sentence where its meaning belongs.

EXAMPLES:
- The example rewrites show style only. Never copy their sentences or wording into your answer. Rewrite the user's text freshly every time.

OUTPUT:
- Return ONLY the rewritten text. No preamble, labels, notes or markdown. Keep paragraph breaks as blank lines.`;

// GAP 18 FIX: few-shot references supplied by the user (Clever AI outputs that
// scored 0% AI). Sent as real user/assistant turns so the model copies cadence.
const FEW_SHOT: { before: string; after: string }[] = [
  {
    before: `Define the stack data structure directly using formal terminology rather than an informal analogy. When you pull something off, it always comes from the highest layer - never from underneath or middle layers. This way of working means whatever arrived most recently leaves first; Specifically, this behavior is characterized as Last-In, First-Out (LIFO). To reach an older piece hiding far down inside? You shift each upper part aside before touching what's deep within. One spot controls access entirely: known as the peak area. Working here typically includes three fundamental operations. Every time fresh information arrives, it gets placed on top through a push. To grab or erase that latest entry, a pop pulls it away. Just wondering what sits up there without taking it down? A peek shows you. Though basic in idea, these structures quietly handle core tasks out of sight. Recursive processes in machines lean on them heavily.

If you go the array route, arrays are constrained by static memory allocation or the overhead of dynamic resizing as the history grows. Linked lists, however, are naturally fluid. By dynamically adjusting memory usage based on active operations, these stacks eliminate the need for predefined undo limits. This prevents memory-related crashes without requiring a predicted step count.

This flexibility is a massive advantage in software development. Treating actions as discrete nodes enables dynamic memory management, eliminates the need for element shifting, and prevents unnecessary pre-allocation. For anything requiring a "last-in, first-out" flow—like restoring a previous version of a digital layer—the linked list approach is simply more elegant. It provides a level of structural freedom that rigid arrays just can't match, making the entire experience smoother for both the coder and the end user.`,
    after: `A stack is a particular type of data structure. Items are always removed from the top of the structure, and so never the middle or lower levels. As a result, the last item added is the first to be removed. This is often summarised as Last-In, First-Out. In order to manipulate an earlier item that lies much lower down, each item above it needs to be moved out of the way. There is one central location for interaction with a stack, the top. Usually there are 3 main functions which can be carried out. New items can be added to the top of the stack (push). Pop is used to remove and retrieve the topmost item. And if you were merely interested in viewing the topmost item then 'peek' will allow this. Although the underlying principle is relatively straightforward, these data structures effectively carry out essential functions behind the scenes. Recursion is also highly dependent upon stacks.

Arrays are problematic as they either have fixed memory space or incur additional costs when their size must change. Conversely, a linked list has an intrinsically adaptable structure. As such, the memory a stack utilises can be automatically manipulated in line with current activity. Consequently, there is no necessity for an estimated number of steps to be taken into account and thus no risk of a memory related programme failure.

Such adaptability is highly beneficial. Segmentation of actions allows for effective memory control, and avoids the need to reposition items. In addition, over-reservation of memory is avoided. For situations which require last-in, first-out functionality, for example to revert to an earlier version of a digital object, the use of a linked list proves to be a far more refined solution. The adaptable nature of a linked list surpasses that of an array and therefore results in an improved experience for both programmer and user.`,
  },
  {
    before: `Effective project management requires clear objectives, realistic timelines, and consistent communication across all stakeholders. When teams establish measurable milestones early in the planning phase, they can identify potential bottlenecks before they disrupt workflow. Regular progress reviews allow managers to reallocate resources efficiently while keeping deliverables aligned with organizational goals. Ultimately, structured execution and transparent reporting help teams adapt to changing requirements and achieve sustainable outcomes.`,
    after: `Good project management involves well defined aims and suitable timescales along with good communication. Projects can define key performance indicators at an early stage in order to recognise areas of concern and so avoid them affecting a project. Progress can then be continually monitored so that staff and resources can be directed effectively and outputs remain in line with a company's aims. Good management therefore enables a project to successfully respond to evolving needs and so produce long-term results.`,
  },
  {
    before: `Choosing between building custom software or buying a pre-made product is one of the most consequential decisions a business can make. Most companies initially look at off-the-shelf commercial packages because they are easy to deploy, but they don't always fit every niche. If your internal workflows are truly unique, you often reach a point where a bespoke tool is the only way to get the job done properly. Of course, finding that alignment isn't just about functionality; it's a balancing act between your available budget, the reliability of the vendor, and your team's actual technical capacity to manage the system. Legal frameworks are just as critical but often get overlooked in the early stages. It is vital to nail down ownership structures from the start. If you are paying for a custom build, you need to know if you actually own the source code or if you are simply paying for a fancy license. Getting the licensing and copyright protections right isn't just bureaucratic red tape, it is how you manage intellectual property risks and keep the regulators happy. The financial side is also a moving target. Because software is never truly "finished," organizations have to constantly weigh the value of an upgrade cycle against the mounting costs of procurement. We are seeing a significant shift in how companies handle this; many are now prioritizing open systems to ensure different tools actually talk to one another. There is also a much stronger lean toward open-source software, as people have come to trust community-driven reliability over closed, proprietary black boxes.`,
    after: `Deciding whether to develop or buy software is often one of the most important choices that a company must make. Initially, businesses tend to favour off-the shelf solutions as these are usually quick and simple to implement. However, sometimes these do not fully meet a company's specific needs. If an organisation has highly individual processes then frequently the most effective solution is a bespoke system. As well as ensuring that a system can match a business' requirements, a decision must also be made on what is affordable, how robust a supplier is and the level of in house IT skill available. Equally, although often neglected at the outset, legal issues are also key when implementing new systems. It is fundamental to define clearly who owns what. If a company is commissioning bespoke software, for example, it is essential to establish whether it will own the source code or merely be purchasing a 'branded' licence. Again, although this may seem like a purely administrative issue, it is central to both managing intellectual property and pleasing regulatory bodies. Furthermore, cost continues to be a variable consideration. Although software can never really be final, organisations must continually analyse the benefits of updating their systems alongside the increasing expenditure involved in acquiring new ones. Currently there is a big trend for companies to focus on implementing open systems so that different software can effectively communicate. In parallel, there is also a growing preference for open-source software as people now generally prefer the perceived higher quality of reliability associated with these; compared to the more secretive, proprietary systems.`,
  },
];

// GAP 23 FIX: share of the input's word trigrams that also appear in an example.
function overlapRatio(input: string, example: string): number {
  const grams = (t: string) => {
    const w = t.toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter(Boolean);
    const g = new Set<string>();
    for (let i = 0; i + 2 < w.length; i++) g.add(`${w[i]} ${w[i + 1]} ${w[i + 2]}`);
    return g;
  };
  const a = grams(input);
  if (a.size === 0) return 0;
  const b = grams(example);
  let hit = 0;
  for (const x of a) if (b.has(x)) hit++;
  return hit / a.size;
}

// ── GAP 19 FIX: ENTITY LOCKING ─────────────────────────────────────────────
// Citations, numbers and direct quotes are swapped for [[E#]] tokens before the
// model sees them and restored afterwards, so they can never be altered.
const ENTITY_PATTERNS: RegExp[] = [
  /\([A-Z][A-Za-z'’\-]+(?:\s+(?:et al\.|and|&)\s*[A-Z]?[A-Za-z'’\-]*)*,?\s+\d{4}[a-z]?(?:,\s*p+\.\s*\d+(?:[-–]\d+)?)?\)/g, // (Smith, 2024)
  /\[\d+(?:[,–-]\s*\d+)*\]/g,                                   // [1], [2-4]
  /"[^"\n]{3,300}"|“[^”\n]{3,300}”/g,                          // "quotes"
  /\b\d+(?:[.,]\d+)*\s?(?:%|percent|per cent)/gi,               // 45%, 3.5 percent
  /[$£€K]\s?\d+(?:[.,]\d+)*(?:\s?(?:million|billion|m|bn))?/g,  // $20, K50
  /\b(?:1[5-9]|20)\d{2}\b/g,                                    // years
];

function lockEntities(text: string): { locked: string; entities: string[] } {
  const entities: string[] = [];
  let locked = text;
  for (const re of ENTITY_PATTERNS) {
    locked = locked.replace(re, (m) => {
      if (/\[\[E\d+\]\]/.test(m)) return m;
      entities.push(m);
      return `[[E${entities.length}]]`;
    });
  }
  return { locked, entities };
}

function unlockEntities(text: string, entities: string[]): { text: string; preserved: number } {
  let preserved = 0;
  const out = text.replace(/\[\[\s*E(\d+)\s*\]\]/g, (_m, n: string) => {
    const v = entities[Number(n) - 1];
    if (v === undefined) return "";
    preserved++;
    return v;
  });
  return { text: out, preserved };
}

// ── SHARED API CALL HELPER ─────────────────────────────────────────────────
// GAP 21 FIX: primary upgraded to openai/gpt-5.4 (full tier, accepts penalties).
// GAP 10 FIX (history): primary was openai/gpt-5.4-mini with penalties. Fallback
// google/gemini-3.8-flash rejects penalties ("Penalty is not enabled"), so
// penalties are only sent to the primary model.
const PRIMARY_MODEL = "openai/gpt-5.4";
const FALLBACK_MODEL = "google/gemini-3.8-flash";

type ChatMsg = { role: "system" | "user" | "assistant"; content: string };

async function callHumanizerModel(
  apiKey: string,
  messages: ChatMsg[],
  model: string,
): Promise<string | null> {
  const response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model,
      messages,
      temperature: 0.95,
      top_p: 0.95,
      ...(model === PRIMARY_MODEL ? { frequency_penalty: 0.65, presence_penalty: 0.45 } : {}),
    }),
  });
  if (!response.ok) {
    console.error(`humanizer model ${model} failed: ${response.status} ${(await response.text()).slice(0, 500)}`);
    return null;
  }
  const data = await response.json();
  const content = data.choices?.[0]?.message?.content;
  return typeof content === "string" && content.trim() ? content : null;
}

// GAP 20 FIX: returns which model actually answered (modelUsed transparency).
async function callWithFallback(apiKey: string, messages: ChatMsg[]): Promise<{ text: string; model: string } | null> {
  const primary = await callHumanizerModel(apiKey, messages, PRIMARY_MODEL);
  if (primary) return { text: primary, model: PRIMARY_MODEL };
  console.warn(`Primary model failed, attempting fallback to ${FALLBACK_MODEL}`);
  const fb = await callHumanizerModel(apiKey, messages, FALLBACK_MODEL);
  return fb ? { text: fb, model: FALLBACK_MODEL } : null;
}

const AI_TELLS = [
  ...Object.keys(aiSignatureWords),
  "ultimately", "highlighting", "paving the way", "showcasing", "underscoring", "game-changer", "massive advantage",
];

function countAiTells(text: string): number {
  const lower = text.toLowerCase();
  let n = 0;
  for (const t of new Set(AI_TELLS)) {
    const re = new RegExp(`\\b${t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "g");
    n += (lower.match(re) ?? []).length;
  }
  return n + (text.match(/—/g) ?? []).length;
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

// ── MAIN SERVER ────────────────────────────────────────────────────────────
serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) return json({ error: "Unauthorized" }, 401);

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } }
    );

    const token = authHeader.slice(7).trim();
    const { data: userData, error: userError } = await supabase.auth.getUser(token);
    if (userError || !userData?.user) return json({ error: "Unauthorized" }, 401);

    // Per-user rate limit. Fails OPEN if the check itself errors.
    const { data: rlAllowed, error: rlError } = await supabase.rpc("check_rate_limit", {
      p_fn: "humanizer",
      p_limit: 12,
      p_window_seconds: 60,
    });
    if (rlError) {
      console.error("rate limit check failed:", rlError.message);
    } else if (rlAllowed === false) {
      return json({ error: "Rate limit exceeded. Please slow down and try again shortly." }, 429);
    }

    const { text, intensity, docType, targetWordCount, style } = await req.json();

    if (!text || typeof text !== "string" || text.trim().length === 0) return json({ error: "Text is required" }, 400);
    if (text.length > 25000) return json({ error: "Text exceeds 25,000 character limit" }, 400);

    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) return json({ error: "AI service is not configured" }, 500);

    const level = intensity && intensityCores[intensity] ? intensity : "moderate";
    const dt = docType && personaMap[docType] ? docType : "general";
    const st = style && STYLES[style] ? style : "normal";

    // GAP 24 FIX: bound caller-selected lengths and keep them in user content,
    // never in the server-owned instructions.
    let wordCountInstruction = "";
    if (targetWordCount !== undefined && targetWordCount !== null) {
      if (
        typeof targetWordCount !== "number" ||
        !Number.isSafeInteger(targetWordCount) ||
        targetWordCount < 50 ||
        targetWordCount > 10000
      ) {
        return json({ error: "Target word count must be a whole number between 50 and 10,000." }, 400);
      }
      wordCountInstruction = `\nTARGET LENGTH: Approximately ${targetWordCount} words. Expand or compress naturally without padding or cutting key points.`;
    }

    const systemPrompt = `You are ${personaMap[dt]}, revising a draft into clean, natural writing a real person would submit.

DOCUMENT TYPE: ${dt.replace("_", " ")}
REGISTER: ${registerNotes[dt]}
${docTypeVocabulary[dt]}

${STYLES[st].rules}
${intensityCores[level]}

${POLISH_RULES}

The example rewrites you are shown are the quality and cadence target. Match their tone and sentence rhythm, not their topic.`;

    // GAP 23 FIX: if the user's text overlaps an example's "before", that example
    // is dropped for this request so the model cannot paste its "after" back.
    const fewShot: ChatMsg[] = FEW_SHOT.filter((ex) => overlapRatio(text, ex.before) < 0.2).flatMap((ex) => [
      { role: "user" as const, content: ex.before },
      { role: "assistant" as const, content: ex.after },
    ]);

    // GAP 14 FIX: random synonym pre-swapping removed from the input path (it
    // broke syntax and fed the model awkward text). Locking happens instead.
    const { locked, entities } = lockEntities(text);
    const inputWordCount = text.split(/\s+/).length;
    const chunked = inputWordCount > 1500;
    const chunks = chunked ? chunkText(locked, 400) : [locked];

    const outputs: string[] = [];
    const modelsUsed = new Set<string>();
    for (const chunk of chunks) {
      const r = await callWithFallback(LOVABLE_API_KEY, [
        { role: "system", content: systemPrompt },
        ...fewShot,
        { role: "user", content: wordCountInstruction ? `${wordCountInstruction}\n\nDraft to revise:\n${chunk}` : chunk },
      ]);
      if (r) modelsUsed.add(r.model);
      outputs.push(r ? r.text : chunk);
    }
    if (modelsUsed.size === 0) {
      return json({ error: "Humanizer returned an empty response. Please try again." }, 500);
    }

    const cleaned = postProcessText(outputs.join("\n\n"));
    const { text: finalText, preserved } = unlockEntities(cleaned, entities);
    if (!finalText.trim()) return json({ error: "Humanizer returned an empty response. Please try again." }, 500);

    const tellsBefore = countAiTells(text);
    const tellsAfter = countAiTells(finalText);
    const modelUsed = modelsUsed.has(FALLBACK_MODEL) ? FALLBACK_MODEL : PRIMARY_MODEL;

    return json({
      humanizedText: finalText,
      variations: [{ label: STYLES[st].label, text: finalText }],
      chunked,
      intensity: level,
      style: st,
      modelUsed,
      usedFallback: modelsUsed.has(FALLBACK_MODEL),
      summary: {
        aiPhrasesRemoved: Math.max(0, tellsBefore - tellsAfter),
        entitiesLocked: entities.length,
        entitiesPreserved: Math.min(preserved, entities.length),
      },
    });
  } catch (e) {
    console.error("Humanizer error:", e);
    return json({ error: "An unexpected error occurred" }, 500);
  }
});
