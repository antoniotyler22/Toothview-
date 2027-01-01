-- ToothView server. Every table has row level security; signed-out visitors get nothing.
create schema if not exists private;

create table public.accounts (
  id uuid primary key references auth.users on delete cascade,
  role text not null check (role in ('patient','doctor')),
  name text not null default '' check (length(name) <= 120),
  created_at timestamptz not null default now()
);
-- verified is set only by the app owner (dashboard or SQL), never from the app.
create table public.doctors (
  id uuid primary key references public.accounts on delete cascade,
  verified boolean not null default false,
  data jsonb not null default '{}' check (pg_column_size(data) < 20000)
);
create table public.patients (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null default auth.uid() references public.accounts on delete cascade,
  name text not null check (length(name) between 1 and 120),
  data jsonb not null default '{}' check (pg_column_size(data) < 20000),
  created_at timestamptz not null default now()
);
create table public.cases (
  id uuid primary key,
  patient_id uuid not null references public.patients on delete cascade,
  doctor_id uuid not null references public.doctors,
  data jsonb not null check (pg_column_size(data) < 100000),
  booked text,
  created_at timestamptz not null default now()
);
create table public.reviews (
  case_id uuid primary key references public.cases on delete cascade,
  data jsonb not null default '{}' check (pg_column_size(data) < 200000),
  seen_at timestamptz,
  reviewed_at timestamptz
);
create table public.messages (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients on delete cascade,
  doctor_id uuid not null references public.doctors on delete cascade,
  from_doctor boolean not null,
  body text not null check (length(body) between 1 and 1000),
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create table public.visits (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients on delete cascade,
  doctor_id uuid not null references public.doctors on delete cascade,
  type text not null check (length(type) <= 120),
  starts_at text not null check (length(starts_at) <= 40),
  note text not null default '' check (length(note) <= 1000),
  status text not null default 'requested' check (status in ('requested','confirmed','declined')),
  created_at timestamptz not null default now()
);
create index on public.patients (owner);
create index on public.cases (patient_id);
create index on public.cases (doctor_id);
create index on public.messages (patient_id, doctor_id, created_at);
create index on public.messages (doctor_id);
create index on public.visits (patient_id);
create index on public.visits (doctor_id);

-- Helpers live outside the exposed schema so row rules can use them without recursion.
create function private.is_doctor() returns boolean language sql stable security definer set search_path = '' as
  $$ select exists (select 1 from public.doctors where id = auth.uid() and verified) $$;
create function private.verified(d uuid) returns boolean language sql stable security definer set search_path = '' as
  $$ select exists (select 1 from public.doctors where id = d and verified) $$;
create function private.owns_patient(p uuid) returns boolean language sql stable security definer set search_path = '' as
  $$ select exists (select 1 from public.patients where id = p and owner = auth.uid()) $$;
-- A dentist is linked to a patient only after the patient sent a check, a message or a visit request.
create function private.linked(p uuid) returns boolean language sql stable security definer set search_path = '' as
  $$ select private.is_doctor() and (
       exists (select 1 from public.cases where patient_id = p and doctor_id = auth.uid())
    or exists (select 1 from public.visits where patient_id = p and doctor_id = auth.uid())
    or exists (select 1 from public.messages where patient_id = p and doctor_id = auth.uid() and not from_doctor)) $$;
create function private.case_owner(c uuid) returns boolean language sql stable security definer set search_path = '' as
  $$ select exists (select 1 from public.cases x join public.patients p on p.id = x.patient_id where x.id = c and p.owner = auth.uid()) $$;
create function private.case_doctor(c uuid) returns boolean language sql stable security definer set search_path = '' as
  $$ select private.is_doctor() and exists (select 1 from public.cases where id = c and doctor_id = auth.uid()) $$;
grant usage on schema private to authenticated;
revoke execute on all functions in schema private from public;
grant execute on all functions in schema private to authenticated;

create function private.new_account() returns trigger language plpgsql security definer set search_path = '' as $$
declare r text := case when new.raw_user_meta_data->>'role' = 'doctor' then 'doctor' else 'patient' end;
        n text := left(coalesce(new.raw_user_meta_data->>'name',''), 120);
begin
  insert into public.accounts (id, role, name) values (new.id, r, n);
  if r = 'doctor' then insert into public.doctors (id, data) values (new.id, jsonb_build_object('name', n)); end if;
  return new;
end $$;
revoke execute on function private.new_account() from public;
create trigger toothview_new_account after insert on auth.users for each row execute function private.new_account();

alter table public.accounts enable row level security;
alter table public.doctors enable row level security;
alter table public.patients enable row level security;
alter table public.cases enable row level security;
alter table public.reviews enable row level security;
alter table public.messages enable row level security;
alter table public.visits enable row level security;

revoke all on all tables in schema public from anon, authenticated;
grant select on public.accounts, public.doctors to authenticated;
grant update (data) on public.doctors to authenticated;
grant select, insert, delete on public.patients to authenticated;
grant update (name, data) on public.patients to authenticated;
grant select, insert, delete on public.cases to authenticated;
grant update (data, booked) on public.cases to authenticated;
grant select, insert, update on public.reviews to authenticated;
grant select, insert on public.messages to authenticated;
grant update (read_at) on public.messages to authenticated;
grant select, insert, delete on public.visits to authenticated;
grant update (status) on public.visits to authenticated;

create policy own_account on public.accounts for select to authenticated using (id = (select auth.uid()));

create policy see_doctors on public.doctors for select to authenticated using (verified or id = (select auth.uid()));
create policy edit_own_doctor on public.doctors for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy see_patients on public.patients for select to authenticated using (owner = (select auth.uid()) or private.linked(id));
create policy add_patient on public.patients for insert to authenticated with check (owner = (select auth.uid()));
create policy edit_patient on public.patients for update to authenticated using (owner = (select auth.uid())) with check (owner = (select auth.uid()));
create policy drop_patient on public.patients for delete to authenticated using (owner = (select auth.uid()));

create policy see_cases on public.cases for select to authenticated using (private.owns_patient(patient_id) or (doctor_id = (select auth.uid()) and private.is_doctor()));
create policy send_case on public.cases for insert to authenticated with check (private.owns_patient(patient_id) and private.verified(doctor_id));
create policy edit_case on public.cases for update to authenticated using (private.owns_patient(patient_id)) with check (private.owns_patient(patient_id));
create policy drop_case on public.cases for delete to authenticated using (private.owns_patient(patient_id));

create policy see_reviews on public.reviews for select to authenticated using (private.case_owner(case_id) or private.case_doctor(case_id));
create policy add_review on public.reviews for insert to authenticated with check (private.case_doctor(case_id));
create policy edit_review on public.reviews for update to authenticated using (private.case_doctor(case_id)) with check (private.case_doctor(case_id));

create policy see_messages on public.messages for select to authenticated using (private.owns_patient(patient_id) or (doctor_id = (select auth.uid()) and private.is_doctor()));
create policy send_message on public.messages for insert to authenticated with check (
  (not from_doctor and private.owns_patient(patient_id) and private.verified(doctor_id))
  or (from_doctor and doctor_id = (select auth.uid()) and private.linked(patient_id)));
create policy read_message on public.messages for update to authenticated using (
  (from_doctor and private.owns_patient(patient_id)) or (not from_doctor and doctor_id = (select auth.uid()) and private.is_doctor()));

create policy see_visits on public.visits for select to authenticated using (private.owns_patient(patient_id) or (doctor_id = (select auth.uid()) and private.is_doctor()));
create policy ask_visit on public.visits for insert to authenticated with check (status = 'requested' and private.owns_patient(patient_id) and private.verified(doctor_id));
create policy answer_visit on public.visits for update to authenticated using (doctor_id = (select auth.uid()) and private.is_doctor()) with check (doctor_id = (select auth.uid()));
create policy cancel_visit on public.visits for delete to authenticated using (private.owns_patient(patient_id));

-- Photos, video and voice notes: private bucket, path is <owner id>/<check id>/<file>.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('media', 'media', false, 52428800, array['image/jpeg','image/png','video/*','audio/*']);
create policy media_add on storage.objects for insert to authenticated with check (bucket_id = 'media' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy media_update on storage.objects for update to authenticated using (bucket_id = 'media' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy media_drop on storage.objects for delete to authenticated using (bucket_id = 'media' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy media_see on storage.objects for select to authenticated using (bucket_id = 'media' and (
  (storage.foldername(name))[1] = (select auth.uid())::text
  or exists (select 1 from public.cases c join public.patients p on p.id = c.patient_id
             where c.id::text = (storage.foldername(name))[2] and p.owner::text = (storage.foldername(name))[1]
               and c.doctor_id = (select auth.uid()) and private.is_doctor())));

-- A check the dentist has answered is part of the dental record: the patient can no longer delete it or its files.
create function private.case_reviewed(c text) returns boolean language sql stable security definer set search_path = '' as
  $$ select exists (select 1 from public.reviews where case_id::text = c and data->>'status' = 'reviewed') $$;
create function private.patient_reviewed(p uuid) returns boolean language sql stable security definer set search_path = '' as
  $$ select exists (select 1 from public.cases x join public.reviews r on r.case_id = x.id where x.patient_id = p and r.data->>'status' = 'reviewed') $$;
revoke execute on function private.case_reviewed(text), private.patient_reviewed(uuid) from public;
grant execute on function private.case_reviewed(text), private.patient_reviewed(uuid) to authenticated;
alter policy drop_case on public.cases using (private.owns_patient(patient_id) and not private.case_reviewed(id::text));
alter policy drop_patient on public.patients using (owner = (select auth.uid()) and not private.patient_reviewed(id));
alter policy media_drop on storage.objects using (bucket_id = 'media' and (storage.foldername(name))[1] = (select auth.uid())::text and not private.case_reviewed((storage.foldername(name))[2]));
alter policy media_update on storage.objects using (bucket_id = 'media' and (storage.foldername(name))[1] = (select auth.uid())::text and not private.case_reviewed((storage.foldername(name))[2]));

-- The dentist branch compared the patient's name instead of the file path, so dentists saw no photos.
alter policy media_see on storage.objects using (bucket_id = 'media' and (
  (storage.foldername(name))[1] = (select auth.uid())::text
  or exists (select 1 from public.cases c join public.patients p on p.id = c.patient_id
             where c.id::text = (storage.foldername(objects.name))[2] and p.owner::text = (storage.foldername(objects.name))[1]
               and c.doctor_id = (select auth.uid()) and private.is_doctor())));
-- After sending, a patient can only change the booked time.
revoke update (data) on public.cases from authenticated;
