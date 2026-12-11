-- ════════════════════════════════════════════════════════════════════════════
-- Version history — 03_apply_batch.sql   (run once; safe to re-run)
-- All-or-nothing Undo / Restore. One function writes every row of a history step inside a
-- single transaction: either all rows go back, or (on any error) none do.
--   p_mode = 'undo'    → write the step's snapshots, mark the step undone.
--   p_mode = 'restore' → first save the rows' current values as a new step (so the restore can
--                        be undone), then write the step's snapshots.
-- SECURITY INVOKER: runs as the signed-in user, so the normal RLS of every table still applies.
-- A row that can't be updated (missing / no permission) aborts the whole step.
-- Returns the written rows: [{ table, id, snapshot }].
-- ════════════════════════════════════════════════════════════════════════════
create or replace function public.aura_versions_apply(p_batch_id uuid, p_mode text, p_label text default '')
returns jsonb
language plpgsql security invoker set search_path = public as $$
declare
  r        record;
  cols     text;
  cur      jsonb;
  n        int;
  new_batch uuid := gen_random_uuid();
  out      jsonb := '[]'::jsonb;
begin
  if p_mode not in ('undo', 'restore') then raise exception 'Unknown mode %', p_mode; end if;
  if not exists (select 1 from "Aura_Versions" where batch_id = p_batch_id) then
    raise exception 'This history step no longer exists.';
  end if;
  if p_mode = 'undo' and exists (select 1 from "Aura_Versions" where batch_id = p_batch_id and undone_at is not null) then
    raise exception 'This step was already undone.';
  end if;

  for r in select * from "Aura_Versions" where batch_id = p_batch_id order by created_at, id loop
    select string_agg(format('%I', k), ', ') into cols from jsonb_object_keys(r.snapshot) k;
    if cols is null then continue; end if;

    if p_mode = 'restore' then
      execute format('select to_jsonb(t) from (select %s from public.%I where id::text = $1) t', cols, r.entity_table)
        into cur using r.entity_id;
      if cur is not null then
        insert into "Aura_Versions" (scope, batch_id, subject_id, entity_table, entity_id, snapshot, label)
        values (r.scope, new_batch, r.subject_id, r.entity_table, r.entity_id, cur, coalesce(p_label, ''));
      end if;
    end if;

    execute format('update public.%I set (%s) = (select %s from jsonb_populate_record(null::public.%I, $1)) where id::text = $2',
                   r.entity_table, cols, cols, r.entity_table)
      using r.snapshot, r.entity_id;
    get diagnostics n = row_count;
    if n = 0 then
      raise exception 'Could not update % (%): it was deleted or you no longer have access. Nothing was changed.', r.entity_table, r.entity_id;
    end if;
    out := out || jsonb_build_array(jsonb_build_object('table', r.entity_table, 'id', r.entity_id, 'snapshot', r.snapshot));
  end loop;

  if p_mode = 'undo' then
    update "Aura_Versions" set undone_at = now() where batch_id = p_batch_id;
  end if;
  return out;
end $$;

grant execute on function public.aura_versions_apply(uuid, text, text) to authenticated;

-- Rollback: drop function if exists public.aura_versions_apply(uuid, text, text);
