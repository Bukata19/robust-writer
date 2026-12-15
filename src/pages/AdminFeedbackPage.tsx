import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Check, Frown, Heart, Inbox, Loader2, Mail, Meh, RotateCcw, Trash2, type LucideIcon } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import type { Tables } from '@/integrations/supabase/types';
import { useIsAdmin } from '@/hooks/useIsAdmin';
import { usePageTitle } from '@/hooks/usePageTitle';
import { Button } from '@/components/ui/button';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { cn } from '@/lib/utils';
import { FEEDBACK_CATEGORIES, FEEDBACK_SENTIMENTS, FEEDBACK_TOOLS, labelFor } from '@/lib/feedback';

type Feedback = Tables<'user_feedback'>;
type StatusFilter = 'new' | 'resolved' | 'all';

const PAGE_SIZE = 20;
const STATUS_FILTERS: { id: StatusFilter; label: string }[] = [
  { id: 'new', label: 'New' },
  { id: 'resolved', label: 'Resolved' },
  { id: 'all', label: 'All' },
];
const SENTIMENT_ICONS: Record<string, LucideIcon> = { love: Heart, neutral: Meh, bad: Frown };

const formatDate = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

const pill = (active: boolean) =>
  cn(
    'focus-ring rounded-full border px-3 py-1.5 text-sm font-medium transition-colors duration-200',
    active
      ? 'border-primary bg-primary/15 text-primary'
      : 'border-border bg-card text-muted-foreground hover:border-primary/50 hover:text-foreground',
  );

const Spinner = () => (
  <div className="flex min-h-screen items-center justify-center bg-background">
    <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
  </div>
);

const AdminFeedbackPage: React.FC = () => {
  usePageTitle('Feedback inbox');
  const { isAdmin, loading: roleLoading } = useIsAdmin();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();

  const statusParam = searchParams.get('status');
  const status: StatusFilter = statusParam === 'resolved' || statusParam === 'all' ? statusParam : 'new';
  const categoryParam = searchParams.get('type');
  const category = FEEDBACK_CATEGORIES.some((c) => c.id === categoryParam) ? categoryParam : null;

  const setParam = (key: string, value: string | null) =>
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      if (value) next.set(key, value); else next.delete(key);
      return next;
    }, { replace: true });

  const counts = useQuery({
    queryKey: ['admin-feedback-counts'],
    enabled: isAdmin,
    queryFn: async () => {
      const [fresh, total] = await Promise.all([
        supabase.from('user_feedback').select('id', { count: 'exact', head: true }).eq('status', 'new'),
        supabase.from('user_feedback').select('id', { count: 'exact', head: true }),
      ]);
      if (fresh.error) throw fresh.error;
      if (total.error) throw total.error;
      return { fresh: fresh.count ?? 0, total: total.count ?? 0 };
    },
  });

  const list = useInfiniteQuery({
    queryKey: ['admin-feedback', status, category],
    enabled: isAdmin,
    initialPageParam: 0,
    queryFn: async ({ pageParam }) => {
      let query = supabase
        .from('user_feedback')
        .select('*')
        .order('created_at', { ascending: false })
        .order('id', { ascending: false })
        .range(pageParam, pageParam + PAGE_SIZE - 1);
      if (status !== 'all') query = query.eq('status', status);
      if (category) query = query.eq('category', category);
      const { data, error } = await query;
      if (error) throw error;
      return data;
    },
    // Advance by the rows actually received; an empty page ends the list.
    getNextPageParam: (lastPage, pages) =>
      lastPage.length === 0 ? undefined : pages.reduce((sum, page) => sum + page.length, 0),
  });

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ['admin-feedback'] });
    void queryClient.invalidateQueries({ queryKey: ['admin-feedback-counts'] });
  };

  const setStatus = useMutation({
    mutationFn: async ({ id, next }: { id: string; next: 'new' | 'resolved' }) => {
      const { data, error } = await supabase.from('user_feedback').update({ status: next }).eq('id', id).select('id');
      if (error) throw error;
      if (!data?.length) throw new Error('not updated');
    },
    onSuccess: (_data, { next }) => { toast.success(next === 'resolved' ? 'Marked as resolved' : 'Moved back to New'); refresh(); },
    onError: () => toast.error('That did not save. Try again.'),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { data, error } = await supabase.from('user_feedback').delete().eq('id', id).select('id');
      if (error) throw error;
      if (!data?.length) throw new Error('not deleted');
    },
    onSuccess: () => { toast.success('Feedback deleted'); refresh(); },
    onError: () => toast.error('That did not delete. Try again.'),
  });

  if (roleLoading) return <Spinner />;
  if (!isAdmin) return <Navigate to="/dashboard" replace />;

  const rows: Feedback[] = list.data?.pages.flat() ?? [];

  return (
    <div className="min-h-screen bg-background page-enter">
      <header className="glass-panel sticky top-0 z-20 border-b border-border">
        <div className="mx-auto flex h-14 max-w-3xl items-center gap-3 px-4">
          <Button asChild variant="ghost" size="sm" className="-ml-2">
            <Link to="/dashboard"><ArrowLeft className="mr-1.5 h-4 w-4" /> Dashboard</Link>
          </Button>
          <span className="ml-auto text-xs font-medium uppercase tracking-wider text-muted-foreground">Admin only</span>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 pb-16 pt-6">
        <h1 className="t-page-title text-foreground">Feedback inbox</h1>
        <p className="mt-1 text-sm text-muted-foreground">Everything students send from the app lands here.</p>

        <div className="mt-5 grid grid-cols-2 gap-3">
          <div className="surface-card p-4">
            <p className="text-xs text-muted-foreground">Waiting for you</p>
            <p className="mt-1 font-display text-2xl font-bold tabular-nums text-primary" data-testid="count-new">{counts.data?.fresh ?? '–'}</p>
          </div>
          <div className="surface-card p-4">
            <p className="text-xs text-muted-foreground">All time</p>
            <p className="mt-1 font-display text-2xl font-bold tabular-nums text-foreground" data-testid="count-total">{counts.data?.total ?? '–'}</p>
          </div>
        </div>

        <div className="mt-6 space-y-3">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by status">
            {STATUS_FILTERS.map((f) => (
              <button key={f.id} type="button" aria-pressed={status === f.id} className={pill(status === f.id)} onClick={() => setParam('status', f.id === 'new' ? null : f.id)}>
                {f.label}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by type">
            <button type="button" aria-pressed={!category} className={pill(!category)} onClick={() => setParam('type', null)}>Any type</button>
            {FEEDBACK_CATEGORIES.map((c) => (
              <button key={c.id} type="button" aria-pressed={category === c.id} className={pill(category === c.id)} onClick={() => setParam('type', c.id)}>
                {c.label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-6 space-y-3">
          {list.isPending && (
            <div className="flex justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-primary" aria-label="Loading feedback" /></div>
          )}

          {list.isError && (
            <div className="surface-card border-destructive/40 p-5 text-center" role="alert">
              <p className="text-sm text-foreground">Feedback could not be loaded.</p>
              <Button variant="outline" size="sm" className="mt-3" onClick={() => list.refetch()}>Try again</Button>
            </div>
          )}

          {list.isSuccess && rows.length === 0 && (
            <div className="surface-card flex flex-col items-center gap-2 px-5 py-12 text-center">
              <Inbox className="h-8 w-8 text-muted-foreground" />
              <p className="font-display text-base font-semibold text-foreground">Nothing here yet</p>
              <p className="max-w-xs text-sm text-muted-foreground">
                {status === 'new' && !category ? 'New feedback from students will show up here.' : 'No feedback matches these filters.'}
              </p>
            </div>
          )}

          {rows.map((item) => {
            const SentimentIcon = item.sentiment ? SENTIMENT_ICONS[item.sentiment] : null;
            const resolved = item.status === 'resolved';
            const busy = (setStatus.isPending && setStatus.variables?.id === item.id) || (remove.isPending && remove.variables === item.id);
            return (
              <article key={item.id} className={cn('surface-card study-step p-4 sm:p-5', resolved && 'opacity-80')} data-testid="feedback-item">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="rounded-full bg-primary/15 px-2.5 py-1 font-medium text-primary">{labelFor(FEEDBACK_CATEGORIES, item.category) ?? item.category}</span>
                  {item.target_tool && (
                    <span className="rounded-full border border-border px-2.5 py-1 text-muted-foreground">{labelFor(FEEDBACK_TOOLS, item.target_tool) ?? item.target_tool}</span>
                  )}
                  {SentimentIcon && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-border px-2.5 py-1 text-muted-foreground">
                      <SentimentIcon className="h-3.5 w-3.5" /> {labelFor(FEEDBACK_SENTIMENTS, item.sentiment)}
                    </span>
                  )}
                  {resolved && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-border px-2.5 py-1 text-muted-foreground"><Check className="h-3.5 w-3.5" /> Resolved</span>
                  )}
                </div>

                <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-relaxed text-foreground">{item.message}</p>

                <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                  <time dateTime={item.created_at}>{formatDate(item.created_at)}</time>
                  <span>From: {item.source_page}</span>
                  {item.contact_email && (
                    <a href={`mailto:${item.contact_email}`} className="inline-flex min-w-0 items-center gap-1 text-primary hover:underline">
                      <Mail className="h-3.5 w-3.5 shrink-0" /> <span className="truncate">{item.contact_email}</span>
                    </a>
                  )}
                </div>

                <div className="mt-4 flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant={resolved ? 'outline' : 'default'}
                    disabled={busy}
                    onClick={() => setStatus.mutate({ id: item.id, next: resolved ? 'new' : 'resolved' })}
                  >
                    {resolved ? <><RotateCcw className="mr-1.5 h-3.5 w-3.5" /> Move back to New</> : <><Check className="mr-1.5 h-3.5 w-3.5" /> Mark resolved</>}
                  </Button>
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button size="sm" variant="ghost" disabled={busy} className="text-destructive hover:text-destructive">
                        <Trash2 className="mr-1.5 h-3.5 w-3.5" /> Delete
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>Delete this feedback?</AlertDialogTitle>
                        <AlertDialogDescription>It is removed for good and cannot be brought back.</AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>Keep it</AlertDialogCancel>
                        <AlertDialogAction onClick={() => remove.mutate(item.id)}>Delete</AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                </div>
              </article>
            );
          })}

          {list.hasNextPage && rows.length > 0 && (
            <div className="flex justify-center pt-2">
              <Button variant="outline" onClick={() => list.fetchNextPage()} disabled={list.isFetchingNextPage}>
                {list.isFetchingNextPage ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading…</> : 'Show more'}
              </Button>
            </div>
          )}
        </div>
      </main>
    </div>
  );
};

export default AdminFeedbackPage;
