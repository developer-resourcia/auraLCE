-- Disable RLS and grant public read access on Demo tables so shared preview links
-- (/preview/practice/:topicId, etc.) work publicly for anyone without login.
begin;

alter table if exists public."Aura_DemoTopics" disable row level security;
alter table if exists public."Aura_DemoContents" disable row level security;

alter table if exists public."Aura_DemoContents"
  add column if not exists scores jsonb not null default '[]'::jsonb;

-- Drop any restrictive check constraint on scores if present so object payloads always succeed
alter table if exists public."Aura_DemoContents"
  drop constraint if exists "Aura_DemoContents_scores_check";

drop policy if exists "aura_demo_topics_public_all" on public."Aura_DemoTopics";
create policy "aura_demo_topics_public_all" on public."Aura_DemoTopics"
  for all to anon, authenticated
  using (true)
  with check (true);

drop policy if exists "aura_demo_contents_public_all" on public."Aura_DemoContents";
create policy "aura_demo_contents_public_all" on public."Aura_DemoContents"
  for all to anon, authenticated
  using (true)
  with check (true);

grant select on public."Aura_DemoTopics" to anon, authenticated;
grant select, insert, update on public."Aura_DemoContents" to anon, authenticated;

grant insert, update, delete on public."Aura_DemoTopics" to authenticated;
grant insert, update, delete on public."Aura_DemoContents" to authenticated;

create or replace function public.aura_record_demo_score(
  p_topic_id uuid,
  p_entry jsonb
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public."Aura_DemoContents"%rowtype;
  v_owner uuid;
  v_attempts jsonb;
  v_started text;
  v_payload jsonb;
begin
  select * into v_row
  from public."Aura_DemoContents"
  where topic_id = p_topic_id or id = p_topic_id
  limit 1;

  if v_row.id is not null and jsonb_typeof(v_row.scores) = 'array' then
    v_attempts := v_row.scores;
  elsif v_row.id is not null and jsonb_typeof(v_row.scores) = 'object' and jsonb_typeof(v_row.scores->'attempts') = 'array' then
    v_attempts := v_row.scores->'attempts';
  else
    v_attempts := '[]'::jsonb;
  end if;

  v_started := p_entry->>'startedAt';
  if v_started is not null then
    select coalesce(jsonb_agg(elem), '[]'::jsonb)
    into v_attempts
    from jsonb_array_elements(v_attempts) as elem
    where elem->>'startedAt' is distinct from v_started;
  end if;

  v_attempts := v_attempts || jsonb_build_array(p_entry);

  v_payload := jsonb_build_object(
    'type', coalesce(p_entry->>'type', 'practice'),
    'status', coalesce(p_entry->>'status', 'completed'),
    'timestamp', p_entry->>'timestamp',
    'startedAt', coalesce(p_entry->>'startedAt', p_entry->>'timestamp'),
    'completedAt', p_entry->>'completedAt',
    'score', coalesce((p_entry->>'score')::int, 0),
    'total', coalesce((p_entry->>'total')::int, 0),
    'percentage', coalesce((p_entry->>'percentage')::int, 0),
    'scores', jsonb_build_object(
      'score', coalesce((p_entry->>'score')::int, 0),
      'total', coalesce((p_entry->>'total')::int, 0),
      'percentage', coalesce((p_entry->>'percentage')::int, 0)
    ),
    'breakdownByType', coalesce(p_entry->'breakdownByType', '{}'::jsonb),
    'timeTakenSeconds', coalesce((p_entry->>'timeTakenSeconds')::int, 0),
    'timeTakenFormatted', coalesce(p_entry->>'timeTakenFormatted', '0:00'),
    'attempts', v_attempts
  );

  if v_row.id is not null then
    update public."Aura_DemoContents"
    set scores = v_payload,
        updated_at = now()
    where id = v_row.id;
    return true;
  end if;

  select user_id into v_owner
  from public."Aura_DemoTopics"
  where id = p_topic_id
  limit 1;

  if v_owner is not null then
    insert into public."Aura_DemoContents" (topic_id, user_id, scores)
    values (p_topic_id, v_owner, v_payload)
    on conflict (topic_id) do update
      set scores = excluded.scores,
          updated_at = now();
    return true;
  end if;

  return false;
end;
$$;

grant execute on function public.aura_record_demo_score(uuid, jsonb) to anon, authenticated;

commit;
