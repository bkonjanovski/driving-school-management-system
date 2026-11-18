create function public.candidate_training_totals(candidate uuid)
returns table(kind text, session_count bigint, total_minutes bigint)
language sql stable set search_path = ''
as $$
  select l.kind, count(*), sum(l.minutes)
  from public.lessons l
  where l.candidate_id = candidate
  group by l.kind;
$$;
revoke all on function public.candidate_training_totals(uuid) from public, anon;
grant execute on function public.candidate_training_totals(uuid) to authenticated;
