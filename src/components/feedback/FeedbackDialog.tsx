import { useEffect, useId, useRef, useState } from 'react';
import { Check, Frown, Heart, Loader2, Meh, type LucideIcon } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { useIsMobile } from '@/hooks/use-mobile';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { cn } from '@/lib/utils';
import {
  FEEDBACK_CATEGORIES, FEEDBACK_MAX, FEEDBACK_MIN, FEEDBACK_SENTIMENTS, FEEDBACK_TOOLS,
  feedbackSendError, parseFeedback,
  type FeedbackCategory, type FeedbackInput, type FeedbackSentiment, type FeedbackTool,
} from '@/lib/feedback';

interface FeedbackDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Screen the feedback was sent from, saved with the message. */
  sourcePage: string;
  defaultTool?: FeedbackTool;
}

const SENTIMENT_ICONS: Record<FeedbackSentiment, LucideIcon> = { love: Heart, neutral: Meh, bad: Frown };
const TITLE = 'Share your feedback';
const SUBTITLE = 'Tell us what you love, what is broken, or what you want next.';
const CONFETTI = [
  [-70, -60, 140], [-40, -90, -120], [0, -100, 200], [40, -90, -160], [70, -60, 120],
  [-85, -10, 220], [85, -10, -220], [-50, 40, 90], [50, 40, -90], [0, 60, 180],
];

const chip = (active: boolean) =>
  cn(
    'focus-ring rounded-full border px-3 py-2 text-sm font-medium transition-[transform,background-color,border-color,color] duration-200 active:scale-95 motion-reduce:transition-none motion-reduce:active:scale-100',
    active
      ? 'border-primary bg-primary/15 text-primary'
      : 'border-border bg-card text-muted-foreground hover:border-primary/50 hover:text-foreground',
  );

const FeedbackDialog: React.FC<FeedbackDialogProps> = ({ open, onOpenChange, sourcePage, defaultTool = 'general' }) => {
  const isMobile = useIsMobile();
  const { user } = useAuth();
  const formId = useId();

  const [category, setCategory] = useState<FeedbackCategory>('feature_request');
  const [sentiment, setSentiment] = useState<FeedbackSentiment | null>(null);
  const [tool, setTool] = useState<FeedbackTool>(defaultTool);
  const [message, setMessage] = useState('');
  const [email, setEmail] = useState('');
  const [errors, setErrors] = useState<Partial<Record<keyof FeedbackInput, string>>>({});
  const [sendError, setSendError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Start clean every time the form opens.
  useEffect(() => {
    if (!open) return;
    setCategory('feature_request');
    setSentiment(null);
    setTool(defaultTool);
    setMessage('');
    setEmail('');
    setErrors({});
    setSendError(null);
    setSending(false);
    setSent(false);
  }, [open, defaultTool]);

  // Grow the message box with its content, up to a comfortable height.
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 240)}px`;
  }, [message, open]);

  const length = message.trim().length;

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (sending || !user) return;
    const parsed = parseFeedback({ category, sentiment, target_tool: tool, message, contact_email: email });
    if (parsed.ok === false) {
      setErrors(parsed.errors);
      if (parsed.errors.message) textareaRef.current?.focus();
      return;
    }
    setErrors({});
    setSendError(null);
    setSending(true);
    const { error } = await supabase.from('user_feedback').insert({
      user_id: user.id,
      category: parsed.data.category,
      sentiment: parsed.data.sentiment,
      target_tool: parsed.data.target_tool,
      message: parsed.data.message,
      contact_email: parsed.data.contact_email,
      source_page: sourcePage.slice(0, 100),
    });
    setSending(false);
    if (error) {
      setSendError(feedbackSendError(error.message));
      return;
    }
    setSent(true);
  };

  const body = sent ? (
    <div className="study-step flex flex-col items-center gap-3 px-1 py-8 text-center" role="status" data-testid="feedback-sent">
      <div className="relative flex h-16 w-16 items-center justify-center">
        <div aria-hidden="true">
          {CONFETTI.map(([x, y, r], i) => (
            <span
              key={i}
              className="confetti-piece"
              style={{ '--cf-x': `${x}px`, '--cf-y': `${y}px`, '--cf-r': `${r}deg`, animationDelay: `${i * 25}ms` } as React.CSSProperties}
            />
          ))}
        </div>
        <span className="check-pop flex h-16 w-16 items-center justify-center rounded-full bg-primary text-primary-foreground">
          <Check className="h-8 w-8" strokeWidth={3} />
        </span>
      </div>
      <p className="font-display text-xl font-semibold text-foreground">Thanks, we got it</p>
      <p className="max-w-xs text-sm text-muted-foreground">
        Your feedback goes straight to the person building RobAssister.
      </p>
      <Button className="mt-2 w-full sm:w-auto sm:min-w-32" onClick={() => onOpenChange(false)}>Done</Button>
    </div>
  ) : (
    <form id={formId} onSubmit={submit} noValidate className="space-y-5">
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium text-foreground">How is RobAssister treating you?</legend>
        <div className="grid grid-cols-3 gap-2">
          {FEEDBACK_SENTIMENTS.map(({ id, label }) => {
            const Icon = SENTIMENT_ICONS[id];
            const active = sentiment === id;
            return (
              <button
                key={id}
                type="button"
                aria-pressed={active}
                onClick={() => setSentiment(active ? null : id)}
                className={cn(
                  'focus-ring flex flex-col items-center gap-1.5 rounded-xl border px-2 py-3 text-xs font-medium transition-[transform,background-color,border-color,color] duration-200 hover:-translate-y-0.5 active:scale-95 motion-reduce:transition-none motion-reduce:hover:translate-y-0 motion-reduce:active:scale-100',
                  active
                    ? 'border-primary bg-primary/15 text-primary'
                    : 'border-border bg-card text-muted-foreground hover:border-primary/50 hover:text-foreground',
                )}
              >
                <Icon className={cn('h-6 w-6 transition-transform duration-200 motion-reduce:transition-none', active && 'scale-110')} />
                {label}
              </button>
            );
          })}
        </div>
      </fieldset>

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium text-foreground">What is this about?</legend>
        <div className="flex flex-wrap gap-2">
          {FEEDBACK_CATEGORIES.map(({ id, label }) => (
            <button key={id} type="button" aria-pressed={category === id} onClick={() => setCategory(id)} className={chip(category === id)}>
              {label}
            </button>
          ))}
        </div>
      </fieldset>

      <div className="space-y-2">
        <Label htmlFor={`${formId}-tool`}>Which part of the app?</Label>
        <Select value={tool} onValueChange={(value) => setTool(value as FeedbackTool)}>
          <SelectTrigger id={`${formId}-tool`}><SelectValue /></SelectTrigger>
          <SelectContent className="z-[10000]">
            {FEEDBACK_TOOLS.map(({ id, label }) => <SelectItem key={id} value={id}>{label}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      <div className="space-y-2">
        <Label htmlFor={`${formId}-message`}>Your message</Label>
        <Textarea
          ref={textareaRef}
          id={`${formId}-message`}
          value={message}
          onChange={(e) => { setMessage(e.target.value); if (errors.message) setErrors((prev) => ({ ...prev, message: undefined })); }}
          maxLength={FEEDBACK_MAX}
          rows={4}
          placeholder="What would make RobAssister better for you?"
          aria-invalid={!!errors.message}
          aria-describedby={`${formId}-message-help`}
          className="min-h-[104px] resize-none text-base sm:text-sm"
        />
        <div id={`${formId}-message-help`} className="flex items-start justify-between gap-3 text-xs">
          <span className={errors.message ? 'text-destructive' : 'text-muted-foreground'} role={errors.message ? 'alert' : undefined}>
            {errors.message ?? `At least ${FEEDBACK_MIN} characters.`}
          </span>
          <span className={cn('shrink-0 tabular-nums', length > FEEDBACK_MAX - 100 ? 'text-destructive' : 'text-muted-foreground')}>
            {length}/{FEEDBACK_MAX}
          </span>
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor={`${formId}-email`}>Email for a reply <span className="font-normal text-muted-foreground">(optional)</span></Label>
        <Input
          id={`${formId}-email`}
          type="email"
          inputMode="email"
          autoComplete="email"
          value={email}
          onChange={(e) => { setEmail(e.target.value); if (errors.contact_email) setErrors((prev) => ({ ...prev, contact_email: undefined })); }}
          maxLength={255}
          placeholder="you@example.com"
          aria-invalid={!!errors.contact_email}
          className="text-base sm:text-sm"
        />
        {errors.contact_email && <p className="text-xs text-destructive" role="alert">{errors.contact_email}</p>}
      </div>

      {sendError && (
        <p className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive" role="alert">
          {sendError}
        </p>
      )}

      <Button type="submit" className="w-full" disabled={sending}>
        {sending ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Sending…</> : 'Send feedback'}
      </Button>
    </form>
  );

  if (isMobile) {
    return (
      <Drawer open={open} onOpenChange={onOpenChange}>
        <DrawerContent className="max-h-[92dvh]">
          <DrawerHeader className="text-left">
            <DrawerTitle className="font-display text-lg">{TITLE}</DrawerTitle>
            <DrawerDescription>{SUBTITLE}</DrawerDescription>
          </DrawerHeader>
          <div className="overflow-y-auto px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]">{body}</div>
        </DrawerContent>
      </Drawer>
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display text-lg">{TITLE}</DialogTitle>
          <DialogDescription>{SUBTITLE}</DialogDescription>
        </DialogHeader>
        {body}
      </DialogContent>
    </Dialog>
  );
};

export default FeedbackDialog;
