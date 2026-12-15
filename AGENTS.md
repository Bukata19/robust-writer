# Agent rules

- Humanizer edge function: primary model openai/gpt-5.4 with frequency/presence penalties; fallback google/gemini-3.8-flash gets NO penalties. Why: Gemini rejects penalty params with HTTP 400 ("Penalty is not enabled"), which previously broke the Humanizer.
- Humanizer changes are documented with numbered `// GAP N FIX:` comments in supabase/functions/humanizer/index.ts. Why: the user tracks Humanizer iterations this way.
- Public legal pages (/terms, /privacy) share src/components/legal/LegalLayout.tsx. Why: one animated shell keeps both pages consistent.
- Humanizer uses 2 styles (normal / structured) with a single plain-text output, few-shot Clever AI example pairs, and [[E#]] entity locking for citations/numbers/quotes; no random synonym swapping. Why: the 3-variation JSON and word swaps produced detectable, broken output.
- Humanizer few-shot examples are skipped per request when the input overlaps their "before" text (trigram overlap). Why: the model otherwise pasted the stored "after" verbatim.

- Dashboard flashcard browse and quiz views share StudyFlipCard with content-sized faces; hidden faces are excluded from accessibility. Why: generated answers can be longer than preview samples.
- Summarizer formats and list normalisation live in summaryFormats; result labels track the generated format, not the pending selection. Why: preserve consistent copy/editor content without extra AI calls on tab changes.
- Chat caller messages and document context remain user-role content, including quoted prior replies; Humanizer validates target lengths before adding them to user content. Why: callers must not supply trusted model roles or unbounded length directives.
- Writing Polish reads AI streams through src/lib/polishUtils (buffered SSE lines, outermost-JSON extraction, input capped under the chat 4k limit) and calls chat with preset "polish" (low temperature + fallback). Why: unbuffered chunk parsing dropped split lines and broke Clarity Check on mobile.
- AI waiting screens without dedicated progress bars share AiProgress and aiProgress estimates; mount only for active requests and never report estimated progress as server completion. Why: honest wait feedback, timer cleanup and consistent reduced-motion styling.

- Study Planner scheduling and ICS export live in studyPlanner; preserve unique session IDs, completed work, prerequisites, daily capacity and explicit overflow. Why: rebalancing must never silently lose learning.
- Study Planner AI uses the Gateway SDK in its authenticated function; notes and quoted replies stay user-role content, and stream completion is mandatory. Why: prevent role injection and partial-response success.
- Dashboard study tools accept prefilled inputs without automatic generation; planner stays mounted while tools switch, tutor threads persist privately. Why: preserve study context without surprise AI charges.
- Tutor exchanges use owner-scoped atomic append with turn deduplication. Why: concurrent tabs must not overwrite saved conversations.
- PDF imports bundle the PDF.js worker via a URL import and reject unreadable pages. Why: avoid broken worker paths and silently missing source content.
- Study Planner screens come from one `View` value in StudyPlanner (list, creating steps, saved, viewing, rebalance, lesson); saving never changes the screen itself, each caller decides. Why: independent booleans stacked screens and a background save could yank the student elsewhere.
- Lesson status, "Continue" target, sections and exercises are derived in studyLesson; in-lesson progress and self-check ratings live on each session inside plan_data. Why: no extra tables, and roadmap and lesson can never disagree.
- Reviews that cannot sit on their target day are brought forward to the latest free study time after learning; the scheduler also reports missing minutes and a daily-minutes suggestion. Why: pinning late reviews to the final day blocked saving for ordinary plans.
- Roles live in `user_roles` and are checked with `has_role`; `useIsAdmin` only decides what is shown, the feedback table's policies enforce access. Why: role columns or client checks can be changed by the user.
- Feedback options, length limits and validation live in src/lib/feedback and mirror the `user_feedback` constraints; senders have no read access, so inserts never ask for the row back. Why: a returning insert fails for non-admins.
