create table public.school_members (
  user_id uuid primary key references auth.users(id) on delete cascade
);
alter table public.school_members enable row level security;
create policy own_membership on public.school_members for select to authenticated using (user_id = (select auth.uid()));

create table public.instructors (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  phone text
);
create table public.vehicles (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  registration text not null unique check (length(trim(registration)) > 0)
);
create table public.candidates (
  id uuid primary key default gen_random_uuid(),
  registration_year integer,
  registration_number integer,
  legacy_code text,
  first_name text not null check (length(trim(first_name)) > 0),
  last_name text not null check (length(trim(last_name)) > 0),
  category text not null check (length(trim(category)) > 0),
  phone text,
  status text not null default 'registered' check (status in ('registered','training','completed','archived')),
  instructor_id uuid references public.instructors,
  vehicle_id uuid references public.vehicles,
  unique (registration_year, registration_number)
);
create table public.lessons (
  id uuid primary key default gen_random_uuid(),
  candidate_id uuid not null references public.candidates,
  instructor_id uuid references public.instructors,
  vehicle_id uuid references public.vehicles,
  lesson_date date not null,
  kind text not null check (kind in ('theory','practical','additional','mock')),
  minutes integer not null check (minutes between 1 and 1440),
  notes text
);
create index lessons_candidate_idx on public.lessons(candidate_id);
create table public.registration_counters (
  registration_year integer primary key,
  last_number integer not null check (last_number > 0)
);
alter table public.registration_counters enable row level security;

do $$
declare t text;
begin
  foreach t in array array['instructors','vehicles','candidates','lessons'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy school_member_read on public.%I for select to authenticated using (exists (select 1 from public.school_members))', t);
    execute format('create policy school_member_write on public.%I for update to authenticated using (exists (select 1 from public.school_members)) with check (exists (select 1 from public.school_members))', t);
    if t <> 'candidates' then
      execute format('create policy school_member_insert on public.%I for insert to authenticated with check (exists (select 1 from public.school_members))', t);
    end if;
  end loop;
end $$;

create function public.register_candidate(first text, last text, licence text, phone_number text, assigned_instructor uuid, assigned_vehicle uuid)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  school_year integer := extract(year from now() at time zone 'Europe/Skopje');
  next_number integer;
  candidate uuid;
begin
  if not exists (select 1 from public.school_members where user_id = auth.uid()) then
    raise exception 'School membership required' using errcode = '42501';
  end if;
  insert into public.registration_counters as counters values (school_year, 1)
  on conflict (registration_year) do update set last_number = counters.last_number + 1
  returning last_number into next_number;
  insert into public.candidates(registration_year, registration_number, first_name, last_name, category, phone, instructor_id, vehicle_id)
  values (school_year, next_number, first, last, licence, phone_number, assigned_instructor, assigned_vehicle)
  returning id into candidate;
  return candidate;
end $$;
revoke all on function public.register_candidate(text,text,text,text,uuid,uuid) from public;
grant execute on function public.register_candidate(text,text,text,text,uuid,uuid) to authenticated;
create function public.candidate_years()
returns table(year integer) language sql stable set search_path = ''
as $$
  select distinct registration_year from public.candidates where registration_year is not null;
$$;

create function public.candidate_choices(term text, selected uuid)
returns table(id uuid, first_name text, last_name text, legacy_code text, registration_year integer, registration_number integer)
language sql stable set search_path = ''
as $$
  select c.id, c.first_name, c.last_name, c.legacy_code, c.registration_year, c.registration_number
  from public.candidates c
  where c.id = selected or term = '' or concat_ws(' ', c.first_name, c.last_name, c.legacy_code, c.registration_year || '/' || c.registration_number) ilike '%' || term || '%'
  order by (c.id is distinct from selected), c.last_name, c.first_name, c.id
  limit 50;
$$;
revoke all on function public.candidate_years() from public;
revoke all on function public.candidate_choices(text,uuid) from public;
grant execute on function public.candidate_years() to authenticated;
grant execute on function public.candidate_choices(text,uuid) to authenticated;
revoke update on public.candidates from authenticated;
grant update(first_name,last_name,category,phone,status,instructor_id,vehicle_id) on public.candidates to authenticated;
alter table public.candidates add column search_text text generated always as
  (first_name || ' ' || last_name || ' ' || last_name || ' ' || first_name || ' ' ||
   coalesce(legacy_code, '') || ' ' ||
   coalesce(registration_year::text || '/' || registration_number::text, '')) stored;
grant select on public.school_members to authenticated;
grant select on public.candidates to authenticated;
grant select, insert, update on public.instructors, public.vehicles, public.lessons to authenticated;
