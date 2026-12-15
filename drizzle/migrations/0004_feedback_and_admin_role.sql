create type public.app_role as enum ('admin', 'user');

create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade not null,
  role public.app_role not null,
  unique (user_id, role)
);

grant select on public.user_roles to authenticated;
grant all on public.user_roles to service_role;

alter table public.user_roles enable row level security;

create policy "Read own roles" on public.user_roles
  for select to authenticated
  using (user_id = (select auth.uid()));

create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.user_roles
    where user_id = _user_id and role = _role
  )
$$;

revoke execute on function public.has_role(uuid, public.app_role) from public, anon;
grant execute on function public.has_role(uuid, public.app_role) to authenticated, service_role;

create table public.user_feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid(),
  category text not null check (category in ('feature_request', 'bug_report', 'improvement', 'other')),
  sentiment text check (sentiment in ('love', 'neutral', 'bad')),
  message text not null check (char_length(btrim(message)) between 5 and 2000),
  target_tool text check (target_tool in ('study_planner', 'editor', 'chat', 'humanizer', 'coach', 'polish', 'decoder', 'flashcards', 'summarizer', 'general')),
  source_page text not null check (char_length(source_page) between 1 and 100),
  contact_email text check (contact_email is null or (char_length(contact_email) <= 255 and contact_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$')),
  status text not null default 'new' check (status in ('new', 'resolved')),
  created_at timestamptz not null default now()
);

create index user_feedback_created_idx on public.user_feedback (created_at desc, id desc);
create index user_feedback_user_created_idx on public.user_feedback (user_id, created_at desc);

grant select, insert, delete on public.user_feedback to authenticated;
grant update (status) on public.user_feedback to authenticated;
grant all on public.user_feedback to service_role;

alter table public.user_feedback enable row level security;

create policy "Send own feedback" on public.user_feedback
  for insert to authenticated
  with check (user_id = (select auth.uid()) and status = 'new');

create policy "Admins read feedback" on public.user_feedback
  for select to authenticated
  using ((select public.has_role((select auth.uid()), 'admin')));

create policy "Admins update feedback" on public.user_feedback
  for update to authenticated
  using ((select public.has_role((select auth.uid()), 'admin')))
  with check ((select public.has_role((select auth.uid()), 'admin')));

create policy "Admins delete feedback" on public.user_feedback
  for delete to authenticated
  using ((select public.has_role((select auth.uid()), 'admin')));

-- At most 5 feedback messages per person per hour. Senders cannot read the
-- table, so the count runs with the function owner's rights.
create or replace function public.enforce_feedback_rate_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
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

create trigger user_feedback_rate_limit
  before insert on public.user_feedback
  for each row execute function public.enforce_feedback_rate_limit();

insert into public.user_roles (user_id, role)
select id, 'admin'::public.app_role from auth.users
where lower(email) = 'jadonsashi745@gmail.com';