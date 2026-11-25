import { Copy, AlertTriangle } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Accordion, AccordionItem, AccordionTrigger, AccordionContent } from '@/components/ui/accordion';
import { parseAnswerSections } from '@/lib/decoderChat';
import { renderAiMarkdown } from '@/lib/renderAiMarkdown';

export function fullSolutionText(raw: string): string {
  const s = parseAnswerSections(raw);
  if (!s) return raw;
  return [`Final Answer\n${s.finalAnswer}`, `Worked Steps\n${s.workedSteps}`,
    s.verification ? `Quick check\n${s.verification}` : '',
    s.pitfall ? `Common Pitfall\n${s.pitfall}` : ''].filter(Boolean).join('\n\n');
}

export default function AnswerSolution({ text }: { text: string }) {
  const sections = parseAnswerSections(text);
  const copy = async (value: string) => {
    try { await navigator.clipboard.writeText(value); toast.success('Copied to clipboard'); }
    catch { toast.error('Copy failed'); }
  };
  if (!sections) return <div className="space-y-3">{renderAiMarkdown(text)}
    <Button variant="ghost" size="sm" onClick={() => void copy(text)}><Copy className="mr-1.5 h-3.5 w-3.5" />Copy Full Solution</Button>
  </div>;
  return <div className="space-y-3 min-w-0 break-words">
    <section className="border-l-2 border-primary bg-primary/5 p-3" aria-label="Final Answer">
      <h3 className="text-sm font-semibold text-primary mb-2">Final Answer</h3>
      {renderAiMarkdown(sections.finalAnswer)}
      <div className="flex flex-wrap gap-1 mt-3">
        <Button variant="outline" size="sm" onClick={() => void copy(sections.finalAnswer)}><Copy className="mr-1.5 h-3.5 w-3.5" />Copy Final Answer</Button>
        <Button variant="ghost" size="sm" onClick={() => void copy(fullSolutionText(text))}><Copy className="mr-1.5 h-3.5 w-3.5" />Copy Full Solution</Button>
      </div>
    </section>
    <Accordion type="single" collapsible>
      <AccordionItem value="steps">
        <AccordionTrigger className="text-sm py-3 motion-reduce:transition-none">Worked Steps</AccordionTrigger>
        <AccordionContent className="[&_*]:motion-reduce:animate-none">{renderAiMarkdown(sections.workedSteps)}</AccordionContent>
      </AccordionItem>
    </Accordion>
    {sections.verification && <section className="text-xs text-muted-foreground" aria-label="Quick check"><h4 className="font-medium mb-1">Quick check</h4>{renderAiMarkdown(sections.verification)}</section>}
    {sections.pitfall && <aside className="border-l-2 border-warning bg-warning/10 p-3 text-sm" aria-label="Common Pitfall"><h4 className="flex items-center gap-1.5 text-warning font-medium mb-1"><AlertTriangle className="h-3.5 w-3.5" />Common Pitfall</h4>{renderAiMarkdown(sections.pitfall)}</aside>}
  </div>;
}