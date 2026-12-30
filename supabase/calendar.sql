-- The linked calendar address is a secret: only that dentist can read or change it.
create table public.doctor_calendars (
  doctor_id uuid primary key references public.doctors on delete cascade,
  ics_url text check (length(ics_url) <= 1000),
  feed_token text not null unique default encode(extensions.gen_random_bytes(24), 'hex')
);
alter table public.doctor_calendars enable row level security;
revoke all on public.doctor_calendars from anon, authenticated;
grant select on public.doctor_calendars to authenticated;
grant insert (doctor_id, ics_url), update (ics_url) on public.doctor_calendars to authenticated;
create policy own_calendar on public.doctor_calendars for all to authenticated
  using (doctor_id = (select auth.uid())) with check (doctor_id = (select auth.uid()));
-- Two patients can never hold the same time.
create unique index one_visit_per_time on public.visits (doctor_id, starts_at) where status <> 'declined';
