import ReactMarkdown from 'react-markdown';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';

/**
 * The single way AI-generated text is rendered anywhere in the app.
 *
 * Every AI-output surface (Tools tab, editor chat, Answer Mode, flashcards,
 * summaries) goes through this helper so a rendering fix applies everywhere
 * from one place. Protections baked in:
 * - `skipHtml` + disallowed elements: raw HTML/script injection from model
 *   output is never rendered.
 * - `remark-math` + `rehype-katex`: any math notation that slips through is
 *   rendered properly instead of showing raw LaTeX.
 *
 * Only use this for AI-generated content — never for user-typed input or
 * plain UI copy.
 */
export function renderAiMarkdown(text: string) {
  return (
    <div className="prose prose-sm dark:prose-invert max-w-none">
      <ReactMarkdown
        skipHtml
        disallowedElements={['script', 'style', 'iframe']}
        remarkPlugins={[remarkMath]}
        rehypePlugins={[rehypeKatex]}
      >
        {text}
      </ReactMarkdown>
    </div>
  );
}
