-- App owners. Rows are added only with SQL or the dashboard, never from the app. No passwords are stored here.
create table public.owners (
  user_id uuid primary key references auth.users on delete cascade,
  username text not null unique check (username = lower(username)),
  failed int not null default 0,
  locked_until timestamptz
);
alter table public.owners enable row level security;
revoke all on public.owners from anon, authenticated;
grant select (user_id) on public.owners to authenticated;
create policy see_self on public.owners for select to authenticated using (user_id = (select auth.uid()));

-- To make someone the owner, after adding them under Authentication > Users:
-- insert into public.owners (user_id, username) select id, 'carolina2020' from auth.users where email = 'OWNER EMAIL HERE';
