-- Healing check-ins, earlier openings, treatment plans and visit preparation.
create table public.checkins (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients on delete cascade,
  doctor_id uuid not null references public.doctors on delete cascade,
  procedure text not null default '' check (length(procedure) <= 120),
  day int not null default 0 check (day between 0 and 90),
  pain int not null check (pain between 1 and 5),
  swelling boolean not null default false, bleeding boolean not null default false, fever boolean not null default false,
  note text not null default '' check (length(note) <= 500),
  photo text check (length(photo) <= 200000),
  has_photo boolean generated always as (photo is not null) stored,
  handled boolean not null default false,
  created_at timestamptz not null default now()
);
create table public.waitlist (
  patient_id uuid not null references public.patients on delete cascade,
  doctor_id uuid not null references public.doctors on delete cascade,
  days int[] not null default '{}' check (cardinality(days) <= 7),
  parts text[] not null default '{}' check (cardinality(parts) <= 2),
  created_at timestamptz not null default now(),
  primary key (patient_id, doctor_id)
);
create table public.offers (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients on delete cascade,
  doctor_id uuid not null references public.doctors on delete cascade,
  starts_at text not null check (length(starts_at) <= 40),
  type text not null check (length(type) <= 120),
  status text not null default 'open' check (status in ('open','taken','gone')),
  created_at timestamptz not null default now()
);
create table public.plans (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients on delete cascade,
  doctor_id uuid not null references public.doctors on delete cascade,
  items jsonb not null check (jsonb_typeof(items) = 'array' and pg_column_size(items) < 20000),
  if_wait text not null default '' check (length(if_wait) <= 500),
  currency text not null default 'USD' check (currency in ('USD','COP')),
  status text not null default 'sent' check (status in ('sent','approved','question')),
  question text not null default '' check (length(question) <= 500),
  opened_at timestamptz,
  created_at timestamptz not null default now()
);
create table public.prep (
  visit_id uuid primary key references public.visits on delete cascade,
  consent_name text not null default '' check (length(consent_name) <= 120),
  consent_text text not null default '' check (length(consent_text) <= 2000),
  consent_at timestamptz,
  nervous text not null default '' check (nervous in ('','little','very')),
  wants text[] not null default '{}' check (cardinality(wants) <= 4),
  arrived_at timestamptz,
  late_min int not null default 0 check (late_min between 0 and 120)
);
create index on public.checkins (doctor_id, created_at);
create index on public.checkins (patient_id);
create index on public.waitlist (doctor_id);
create index on public.offers (doctor_id, starts_at);
create index on public.offers (patient_id);
create index on public.plans (doctor_id);
create index on public.plans (patient_id);

alter table public.checkins enable row level security;
alter table public.waitlist enable row level security;
alter table public.offers enable row level security;
alter table public.plans enable row level security;
alter table public.prep enable row level security;
revoke all on public.checkins, public.waitlist, public.offers, public.plans, public.prep from anon, authenticated;
grant select, insert, delete on public.checkins to authenticated;
grant update (handled) on public.checkins to authenticated;
grant select, insert, update, delete on public.waitlist to authenticated;
grant select, insert, delete on public.offers to authenticated;
grant select, insert, delete on public.plans to authenticated;
grant update (status, question, opened_at) on public.plans to authenticated;
grant select, insert, update on public.prep to authenticated;

-- A patient who sends a check-in or joins a dentist's opening list is linked to that dentist too.
create or replace function private.linked(p uuid) returns boolean language sql stable security definer set search_path = '' as
  $$ select private.is_doctor() and (
       exists (select 1 from public.cases where patient_id = p and doctor_id = auth.uid())
    or exists (select 1 from public.visits where patient_id = p and doctor_id = auth.uid())
    or exists (select 1 from public.checkins where patient_id = p and doctor_id = auth.uid())
    or exists (select 1 from public.waitlist where patient_id = p and doctor_id = auth.uid())
    or exists (select 1 from public.messages where patient_id = p and doctor_id = auth.uid() and not from_doctor)) $$;

create policy see_checkins on public.checkins for select to authenticated using (private.owns_patient(patient_id) or (doctor_id = (select auth.uid()) and private.is_doctor()));
create policy send_checkin on public.checkins for insert to authenticated with check (not handled and private.owns_patient(patient_id) and private.verified(doctor_id));
create policy handle_checkin on public.checkins for update to authenticated using (doctor_id = (select auth.uid()) and private.is_doctor()) with check (doctor_id = (select auth.uid()));
create policy drop_checkin on public.checkins for delete to authenticated using (private.owns_patient(patient_id));

create policy own_wait on public.waitlist for all to authenticated using (private.owns_patient(patient_id)) with check (private.owns_patient(patient_id) and private.verified(doctor_id));
create policy see_wait on public.waitlist for select to authenticated using (doctor_id = (select auth.uid()) and private.is_doctor());

create policy see_offers on public.offers for select to authenticated using (private.owns_patient(patient_id) or (doctor_id = (select auth.uid()) and private.is_doctor()));
create policy make_offer on public.offers for insert to authenticated with check (status = 'open' and doctor_id = (select auth.uid()) and private.is_doctor()
  and exists (select 1 from public.waitlist w where w.patient_id = offers.patient_id and w.doctor_id = offers.doctor_id));
create policy drop_offer on public.offers for delete to authenticated using (doctor_id = (select auth.uid()) and private.is_doctor());

create policy see_plans on public.plans for select to authenticated using (private.owns_patient(patient_id) or (doctor_id = (select auth.uid()) and private.is_doctor()));
create policy send_plan on public.plans for insert to authenticated with check (status = 'sent' and doctor_id = (select auth.uid()) and private.linked(patient_id));
create policy answer_plan on public.plans for update to authenticated using (private.owns_patient(patient_id)) with check (private.owns_patient(patient_id));
create policy drop_plan on public.plans for delete to authenticated using (doctor_id = (select auth.uid()) and private.is_doctor());

create policy see_prep on public.prep for select to authenticated using (exists (select 1 from public.visits v where v.id = visit_id
  and (private.owns_patient(v.patient_id) or (v.doctor_id = (select auth.uid()) and private.is_doctor()))));
create policy add_prep on public.prep for insert to authenticated with check (exists (select 1 from public.visits v where v.id = visit_id and private.owns_patient(v.patient_id)));
create policy edit_prep on public.prep for update to authenticated using (exists (select 1 from public.visits v where v.id = visit_id and private.owns_patient(v.patient_id)))
  with check (exists (select 1 from public.visits v where v.id = visit_id and private.owns_patient(v.patient_id)));

-- Booking an offered time confirms it, and tells everyone else the time is gone.
create function private.take_offer() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.offers set status = 'taken' where patient_id = new.patient_id and doctor_id = new.doctor_id and starts_at = new.starts_at and status = 'open';
  if found then update public.visits set status = 'confirmed' where id = new.id; end if;
  update public.offers set status = 'gone' where doctor_id = new.doctor_id and starts_at = new.starts_at and status = 'open';
  return null;
end $$;
revoke execute on function private.take_offer() from public;
create trigger toothview_take_offer after insert on public.visits for each row execute function private.take_offer();

-- A signed consent cannot be changed afterwards, and the server sets its time.
create function private.keep_consent() returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and old.consent_at is not null then
    new.consent_name := old.consent_name; new.consent_text := old.consent_text; new.consent_at := old.consent_at;
  elsif new.consent_at is not null then new.consent_at := now();
  end if;
  return new;
end $$;
revoke execute on function private.keep_consent() from public;
create trigger toothview_keep_consent before insert or update on public.prep for each row execute function private.keep_consent();
