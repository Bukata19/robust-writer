# Agent rules

- Humanizer edge function: primary model openai/gpt-5.4-mini with frequency/presence penalties; fallback google/gemini-3.8-flash gets NO penalties. Why: Gemini rejects penalty params with HTTP 400 ("Penalty is not enabled"), which previously broke the Humanizer.
- Humanizer changes are documented with numbered `// GAP N FIX:` comments in supabase/functions/humanizer/index.ts. Why: the user tracks Humanizer iterations this way.
- Public legal pages (/terms, /privacy) share src/components/legal/LegalLayout.tsx. Why: one animated shell keeps both pages consistent.
- Humanizer uses 2 styles (normal / structured) with a single plain-text output, few-shot Clever AI example pairs, and [[E#]] entity locking for citations/numbers/quotes; no random synonym swapping. Why: the 3-variation JSON and word swaps produced detectable, broken output.
