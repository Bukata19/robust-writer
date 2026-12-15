revoke insert on public.user_feedback from authenticated;
grant insert (user_id, category, sentiment, message, target_tool, source_page, contact_email)
  on public.user_feedback to authenticated;

create or replace function public.enforce_feedback_rate_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- One sender at a time, so two simultaneous messages cannot both pass the count.
  perform pg_advisory_xact_lock(hashtextextended('user_feedback:' || new.user_id::text, 0));
  -- Server-owned values: never trust what the sender supplied.
  new.id := gen_random_uuid();
  new.created_at := now();
  new.status := 'new';
  if (
    select count(*) from public.user_feedback
    where user_id = new.user_id and created_at > now() - interval '1 hour'
  ) >= 5 then
    raise exception 'feedback_rate_limit' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

revoke execute on function public.enforce_feedback_rate_limit() from public, anon, authenticated;