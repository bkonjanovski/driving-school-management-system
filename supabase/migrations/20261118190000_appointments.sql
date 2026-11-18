create schema if not exists extensions;
create extension if not exists btree_gist with schema extensions;
set search_path = public, extensions;

create table public.appointments (
  id uuid primary key default gen_random_uuid(),
  candidate_id uuid not null references public.candidates,
  instructor_id uuid references public.instructors,
  vehicle_id uuid references public.vehicles,
  starts_at timestamp without time zone not null,
  ends_at timestamp without time zone not null,
  kind text not null check (kind in ('theory','practical','additional','mock','theory_exam','polygon_exam','road_exam')),
  status text not null default 'scheduled' check (status in ('scheduled','completed','cancelled')),
  notes text check (char_length(notes) <= 500),
  check (ends_at > starts_at and ends_at - starts_at <= interval '24 hours'),
  constraint appointments_candidate_overlap exclude using gist
    (candidate_id with =, tsrange(starts_at, ends_at) with &&) where (status <> 'cancelled'),
  constraint appointments_instructor_overlap exclude using gist
    (instructor_id with =, tsrange(starts_at, ends_at) with &&) where (status <> 'cancelled'),
  constraint appointments_vehicle_overlap exclude using gist
    (vehicle_id with =, tsrange(starts_at, ends_at) with &&) where (status <> 'cancelled')
);
reset search_path;

create index appointments_starts_at_idx on public.appointments(starts_at,id);
alter table public.appointments enable row level security;
revoke all on public.appointments from anon, authenticated;
grant select, insert, update on public.appointments to authenticated;
create policy school_member_appointments on public.appointments for all to authenticated
  using (exists (select 1 from public.school_members))
  with check (exists (select 1 from public.school_members));
