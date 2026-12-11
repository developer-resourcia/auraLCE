begin;

create table public."Aura_ReviewReceipts" (
  actor_id uuid not null default auth.uid(),
  proposal_id text not null check (length(proposal_id) between 1 and 200),
  subject_id uuid not null,
  stage text not null,
  target_id uuid not null,
  expected_revision text not null,
  value_hash text not null,
  created_at timestamptz not null default now(),
  primary key (actor_id, proposal_id)
);
alter table public."Aura_ReviewReceipts" enable row level security;
create policy review_receipt_access on public."Aura_ReviewReceipts"
  for select to authenticated using (actor_id = auth.uid() and public.teacher_owns_subject(subject_id));
create policy review_receipt_insert on public."Aura_ReviewReceipts"
  for insert to authenticated with check (actor_id = auth.uid() and public.teacher_owns_subject(subject_id));
revoke all on public."Aura_ReviewReceipts" from public, anon, authenticated;
grant select, insert on public."Aura_ReviewReceipts" to authenticated;

create function public.aura_review_target(p_stage text, p_target_id uuid, p_lock boolean default false)
returns jsonb language plpgsql security invoker set search_path = public, pg_temp set row_security = on as $$
declare
  entity text;
  content_column text;
  current_row jsonb;
  subject uuid;
  chapter uuid;
  scope_name text;
begin
  if auth.uid() is null then raise exception 'Sign in before reviewing content.'; end if;
  case p_stage
    when 'Resource' then entity := 'Aura_Resources'; content_column := 'content';
    when 'Practice' then entity := 'Aura_Practice'; content_column := 'questions';
    when 'Quiz' then entity := 'Aura_QuizBank'; content_column := 'questions';
    when 'Lesson' then entity := 'Aura_Lessons'; content_column := 'contents';
    when 'Present' then entity := 'Aura_Segments'; content_column := 'presentation';
    when 'Outline' then entity := 'Aura_Source'; content_column := 'final_structure';
    else raise exception 'Unsupported review stage.';
  end case;
  if not exists (select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname = entity and c.relrowsecurity) then
    raise exception 'Review target requires row-level security.';
  end if;
  if not exists (select 1 from information_schema.columns
    where table_schema = 'public' and table_name = entity and column_name = content_column and data_type = 'jsonb') then
    raise exception 'Review target requires a JSONB content column.';
  end if;
  execute format('select to_jsonb(t) from public.%I t where id = $1 %s', entity, case when p_lock then 'for update' else '' end)
    into current_row using p_target_id;
  if current_row is null then raise exception 'Content does not exist or is not accessible.'; end if;
  if current_row->>'archived_at' is not null then raise exception 'Archived content cannot be reviewed.'; end if;
  if p_stage = 'Outline' then
    subject := (current_row->>'subject_id')::uuid;
    scope_name := 'outline:' || p_target_id::text;
  else
    if p_stage = 'Present' then
      select chapter_id into chapter from public."Aura_Lessons" where id = (current_row->>'part_id')::uuid and archived_at is null;
    else chapter := (current_row->>'chapter_id')::uuid;
    end if;
    select u.subject_id into subject from public."Aura_Chapters" c join public."Aura_Units" u on u.id = c.unit_id
      where c.id = chapter and c.archived_at is null and u.archived_at is null;
    scope_name := p_stage || ':' || chapter::text;
  end if;
  if subject is null or not public.teacher_owns_subject(subject) then raise exception 'You cannot approve content for this subject.'; end if;
  return jsonb_build_object('targetId', p_target_id, 'revision', md5(current_row::text), 'value', current_row->content_column,
    'entity', entity, 'column', content_column, 'subjectId', subject, 'scope', scope_name);
end $$;

create function public.aura_review_read(p_stage text, p_target_id uuid)
returns jsonb language sql security invoker set search_path = public, pg_temp as $$
  select public.aura_review_target(p_stage, p_target_id, false) - 'entity' - 'column' - 'subjectId' - 'scope';
$$;

create function public.aura_review_commit(p_stage text, p_target_id uuid, p_expected_revision text, p_value jsonb, p_proposal_id text)
returns jsonb language plpgsql security invoker set search_path = public, pg_temp set row_security = on as $$
declare
  target jsonb;
  previous public."Aura_ReviewReceipts"%rowtype;
  written integer;
begin
  if auth.uid() is null then raise exception 'Sign in before approving content.'; end if;
  if p_proposal_id is null or length(p_proposal_id) not between 1 and 200 then raise exception 'Invalid proposal identity.'; end if;
  if p_value is null or jsonb_typeof(p_value) not in ('object', 'array') then raise exception 'Approval requires structured JSON.'; end if;
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text || ':' || p_proposal_id, 0));
  target := public.aura_review_target(p_stage, p_target_id, true);
  select * into previous from public."Aura_ReviewReceipts" where actor_id = auth.uid() and proposal_id = p_proposal_id;
  if found then
    if previous.stage is distinct from p_stage or previous.target_id is distinct from p_target_id
      or previous.expected_revision is distinct from p_expected_revision or previous.value_hash is distinct from md5(p_value::text)
      or md5((target->'value')::text) is distinct from previous.value_hash then
      raise exception 'This proposal was already resolved or its saved content has changed.';
    end if;
  else
    if target->>'revision' is distinct from p_expected_revision then raise exception 'Content changed after capture. Generate a new review.'; end if;
    insert into public."Aura_Versions" (scope, batch_id, subject_id, entity_table, entity_id, snapshot, label)
      values (target->>'scope', gen_random_uuid(), (target->>'subjectId')::uuid, target->>'entity', p_target_id::text,
        jsonb_build_object(target->>'column', target->'value'), 'AI approval: ' || p_proposal_id);
    execute format('update public.%I set %I = $1, updated_at = now() where id = $2', target->>'entity', target->>'column')
      using p_value, p_target_id;
    get diagnostics written = row_count;
    if written <> 1 then raise exception 'Approval could not save the target. Nothing was committed.'; end if;
    if public.aura_review_target(p_stage, p_target_id, false)->'value' is distinct from p_value then
      raise exception 'Stored content differs from the approved proposal. Nothing was committed.';
    end if;
    insert into public."Aura_ReviewReceipts" (proposal_id, subject_id, stage, target_id, expected_revision, value_hash)
      values (p_proposal_id, (target->>'subjectId')::uuid, p_stage, p_target_id, p_expected_revision, md5(p_value::text));
  end if;
  return jsonb_build_object('proposalId', p_proposal_id, 'targetId', p_target_id, 'stage', p_stage, 'saved', true);
end $$;

create function public.aura_review_status(p_stage text, p_target_id uuid, p_expected_revision text, p_value jsonb, p_proposal_id text)
returns boolean language plpgsql security invoker set search_path = public, pg_temp set row_security = on as $$
declare
  target jsonb;
begin
  target := public.aura_review_target(p_stage, p_target_id, false);
  return exists (select 1 from public."Aura_ReviewReceipts" r where r.actor_id = auth.uid() and r.proposal_id = p_proposal_id
    and r.stage = p_stage and r.target_id = p_target_id and r.expected_revision = p_expected_revision
    and r.value_hash = md5(p_value::text) and target->'value' = p_value);
end $$;

revoke all on function public.aura_review_target(text, uuid, boolean) from public, anon;
revoke all on function public.aura_review_read(text, uuid) from public, anon;
revoke all on function public.aura_review_commit(text, uuid, text, jsonb, text) from public, anon;
revoke all on function public.aura_review_status(text, uuid, text, jsonb, text) from public, anon;
grant execute on function public.aura_review_target(text, uuid, boolean) to authenticated;
grant execute on function public.aura_review_read(text, uuid) to authenticated;
grant execute on function public.aura_review_commit(text, uuid, text, jsonb, text) to authenticated;
grant execute on function public.aura_review_status(text, uuid, text, jsonb, text) to authenticated;

commit;
