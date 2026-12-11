-- ════════════════════════════════════════════════════════════════════════════
-- Version history — 04_harden.sql   (run once after 01 and 03; safe to re-run)
--  1. Pruning only touches history of the SAME subject + scope, so nobody can delete another
--     teacher's history by inserting rows with a forged scope.
--  2. created_at / created_by / created_by_email are set by the database on insert — they can't
--     be forged from the app.
--  3. Undo/Restore lock the step first, so two clicks at the same moment can't both apply it.
--  4. Undo/Restore never write `id` or `created_at` from a snapshot.
-- Nothing else changes.
-- ════════════════════════════════════════════════════════════════════════════
begin;

-- 1. Prune: per (subject_id, scope).
create or replace function public.aura_versions_prune() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  delete from public."Aura_Versions" v
  using (select distinct subject_id, scope from inserted) k
  where v.subject_id = k.subject_id and v.scope = k.scope
    and (v.created_at < now() - interval '7 days'
         or v.batch_id in (
           select b.batch_id from (
             select batch_id,
                    row_number() over (order by max(created_at) desc) as rn
             from public."Aura_Versions"
             where subject_id = k.subject_id and scope = k.scope
             group by batch_id
           ) b where b.rn > 100));
  return null;
end $$;

-- 2. Stamp who/when on the server.
create or replace function public.aura_versions_stamp() returns trigger
language plpgsql security invoker set search_path = public as $$
begin
  new.created_at       := now();
  new.created_by       := auth.uid();
  new.created_by_email := auth.jwt() ->> 'email';
  new.undone_at        := null;
  return new;
end $$;
drop trigger if exists aura_versions_stamp on public."Aura_Versions";
create trigger aura_versions_stamp before insert on public."Aura_Versions"
  for each row execute function public.aura_versions_stamp();

-- 3 + 4. Apply with a row lock and without id / created_at.
create or replace function public.aura_versions_apply(p_batch_id uuid, p_mode text, p_label text default '')
returns jsonb
language plpgsql security invoker set search_path = public as $$
declare
  r         record;
  cols      text;
  cur       jsonb;
  n         int;
  new_batch uuid := gen_random_uuid();
  out       jsonb := '[]'::jsonb;
begin
  if p_mode not in ('undo', 'restore') then raise exception 'Unknown mode %', p_mode; end if;
  -- Lock this step's rows; a second Undo of the same step waits here, then sees undone_at below.
  perform 1 from "Aura_Versions" where batch_id = p_batch_id for update;
  if not found then raise exception 'This history step no longer exists.'; end if;
  if p_mode = 'undo' and exists (select 1 from "Aura_Versions" where batch_id = p_batch_id and undone_at is not null) then
    raise exception 'This step was already undone.';
  end if;

  for r in select * from "Aura_Versions" where batch_id = p_batch_id order by created_at, id loop
    select string_agg(format('%I', k), ', ') into cols
    from jsonb_object_keys(r.snapshot) k where k not in ('id', 'created_at');
    if cols is null then continue; end if;

    if p_mode = 'restore' then
      execute format('select to_jsonb(t) from (select %s from public.%I where id::text = $1 for update) t', cols, r.entity_table)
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

commit;

-- Check: select tgname from pg_trigger where tgrelid = 'public."Aura_Versions"'::regclass and not tgisinternal;
--   → aura_versions_prune, aura_versions_stamp
