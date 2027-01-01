-- Phone notifications and the access log.

create table public.push_subscriptions (
  endpoint text primary key check (length(endpoint) < 1000),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  p256dh text not null check (length(p256dh) < 200),
  auth text not null check (length(auth) < 100),
  created_at timestamptz not null default now()
);
create index on public.push_subscriptions (user_id);
alter table public.push_subscriptions enable row level security;
revoke all on public.push_subscriptions from anon, authenticated;
grant select, insert, update, delete on public.push_subscriptions to authenticated;
create policy own_push on public.push_subscriptions for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Server only: no policies and no grants, so only the service role can read it.
create table public.server_keys (id int primary key check (id = 1), public_key text not null, private_key text not null);
alter table public.server_keys enable row level security;
revoke all on public.server_keys from anon, authenticated;

-- Who created, changed or removed a check or a review, and when. No health details are copied.
create table public.audit_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor uuid, action text not null, table_name text not null, row_id uuid
);
alter table public.audit_log enable row level security;
revoke all on public.audit_log from anon, authenticated;
create function private.log_change() returns trigger language plpgsql security definer set search_path = '' as $$
declare r jsonb := to_jsonb(case when tg_op = 'DELETE' then old else new end);
begin
  insert into public.audit_log (actor, action, table_name, row_id) values (auth.uid(), tg_op, tg_table_name, coalesce(r->>'case_id', r->>'id')::uuid);
  return null;
end $$;
revoke execute on function private.log_change() from public;
create trigger log_cases after insert or update or delete on public.cases for each row execute function private.log_change();
create trigger log_reviews after insert or update or delete on public.reviews for each row execute function private.log_change();
