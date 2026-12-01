# Agent rules

- Humanizer edge function: primary model openai/gpt-5.4-mini with frequency/presence penalties; fallback google/gemini-3.8-flash gets NO penalties. Why: Gemini rejects penalty params with HTTP 400 ("Penalty is not enabled"), which previously broke the Humanizer.
- Humanizer changes are documented with numbered `// GAP N FIX:` comments in supabase/functions/humanizer/index.ts. Why: the user tracks Humanizer iterations this way.
