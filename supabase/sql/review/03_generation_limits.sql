begin;

create table public."Aura_GenerationRequests" (
  actor_id uuid not null,
  request_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (actor_id, request_id)
);
create index on public."Aura_GenerationRequests" (actor_id, created_at);
alter table public."Aura_GenerationRequests" enable row level security;
revoke all on public."Aura_GenerationRequests" from public, anon, authenticated;

create function public.aura_generation_reserve(p_request_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  actor uuid := auth.uid();
begin
  if actor is null or p_request_id is null then raise exception 'Sign in required'; end if;
  perform pg_advisory_xact_lock(hashtextextended('engine-generation:' || actor::text, 0));
  if exists (select 1 from public."Aura_GenerationRequests" where actor_id = actor and request_id = p_request_id) then
    return jsonb_build_object('allowed', false, 'reason', 'duplicate');
  end if;
  if (select count(*) from public."Aura_GenerationRequests" where actor_id = actor and created_at > now() - interval '1 hour') >= 5 then
    return jsonb_build_object('allowed', false, 'reason', 'limit');
  end if;
  insert into public."Aura_GenerationRequests" (actor_id, request_id) values (actor, p_request_id);
  return jsonb_build_object('allowed', true);
end;
$$;
revoke all on function public.aura_generation_reserve(uuid) from public, anon;
grant execute on function public.aura_generation_reserve(uuid) to authenticated;

create function public.aura_generation_access(p_kind text, p_target_id uuid)
returns boolean
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
declare
  subject uuid;
begin
  if auth.uid() is null then return false; end if;
  if p_kind = 'Lesson' then
    perform public.aura_review_target('Lesson', p_target_id, false);
    return true;
  elsif p_kind = 'Chapter' then
    if not exists (select 1 from pg_class where oid = 'public."Aura_Chapters"'::regclass and relrowsecurity) then return false; end if;
    select unit.subject_id into subject from public."Aura_Chapters" chapter
      join public."Aura_Units" unit on unit.id = chapter.unit_id
      where chapter.id = p_target_id and chapter.archived_at is null and unit.archived_at is null;
  elsif p_kind = 'Bibliography' then
    if not exists (select 1 from pg_class where oid = 'public."Aura_Bibliography"'::regclass and relrowsecurity) then return false; end if;
    select source.subject_id into subject from public."Aura_Bibliography" entry
      join public."Aura_Source" source on source.id = entry.source_id
      where entry.id = p_target_id and to_jsonb(source)->>'archived_at' is null;
  else
    return false;
  end if;
  return subject is not null and public.teacher_owns_subject(subject);
end;
$$;
revoke all on function public.aura_generation_access(text, uuid) from public, anon;
grant execute on function public.aura_generation_access(text, uuid) to authenticated;

create function public.aura_generation_source(p_stage text, p_target_id uuid)
returns jsonb
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
declare
  target jsonb;
  document jsonb;
  lesson jsonb;
  chapter jsonb;
  part_id uuid;
  chapter_id uuid;
begin
  target := public.aura_review_target(p_stage, p_target_id, false);
  execute format('select to_jsonb(item) from public.%I item where id = $1', target->>'entity') into document using p_target_id;
  if p_stage = 'Outline' then return jsonb_build_object('outline', target->'value'); end if;
  if p_stage = 'Present' then part_id := (document->>'part_id')::uuid;
  elsif p_stage = 'Lesson' then part_id := p_target_id;
  else chapter_id := (document->>'chapter_id')::uuid;
  end if;
  if part_id is not null then
    select to_jsonb(item) into lesson from public."Aura_Lessons" item where item.id = part_id and item.archived_at is null;
    chapter_id := (lesson->>'chapter_id')::uuid;
  end if;
  select to_jsonb(item) into chapter from public."Aura_Chapters" item where item.id = chapter_id and item.archived_at is null;
  return jsonb_strip_nulls(jsonb_build_object('chapterTitle', chapter->'title', 'chapterContents', chapter->'contents',
    'partTitle', lesson->'part_title', 'partSource', lesson->'source',
    'segmentSource', case when p_stage = 'Present' then document->'source' else null end));
end;
$$;
revoke all on function public.aura_generation_source(text, uuid) from public, anon;
grant execute on function public.aura_generation_source(text, uuid) to authenticated;

commit;
