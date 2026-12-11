-- Apply after 03_outline_reports_and_approvals.sql.
-- This is an additive hardening migration for databases that already ran 03.
begin;

-- Defense in depth: no caller may move a Phase 6 report to approved unless the
-- exact canonical Outline value has a receipt in the same transaction.
create or replace function public.aura_outline_phase6_approval_guard()
returns trigger
language plpgsql
security invoker
set search_path = public, pg_temp
set row_security = on
as $$
begin
  if new.phase = 6
     and new.status = 'approved'
     and old.status is distinct from 'approved'
     and not exists (
       select 1
       from public."Aura_ReviewReceipts" as receipt
       where receipt.actor_id = auth.uid()
         and receipt.subject_id = new.subject_id
         and receipt.stage = 'Outline'
         and receipt.target_id = new.source_id
         and receipt.proposal_id = new.proposal_id
         and receipt.value_hash = new.report_hash
     ) then
    raise exception 'Phase 6 must be approved with the canonical Outline commit.';
  end if;
  return new;
end;
$$;

drop trigger if exists aura_outline_phase6_approval_guard
  on public."Aura_OutlineReports";
create trigger aura_outline_phase6_approval_guard
  before update on public."Aura_OutlineReports"
  for each row execute function public.aura_outline_phase6_approval_guard();

revoke all on function public.aura_outline_phase6_approval_guard()
  from public, anon, authenticated;

-- Match the receipt to the exact Source and exact canonical JSON hash, not only
-- to a proposal label.
create or replace function public.aura_outline_phase6_receipt_decide()
returns trigger
language plpgsql
security invoker
set search_path = public, pg_temp
set row_security = on
as $$
declare
  report_row public."Aura_OutlineReports"%rowtype;
begin
  if new.stage <> 'Outline' then
    return new;
  end if;
  select * into report_row
  from public."Aura_OutlineReports"
  where proposal_id = new.proposal_id
    and phase = 6
    and subject_id = new.subject_id
    and source_id = new.target_id
    and report_hash = new.value_hash
    and status in ('awaiting_review', 'approved')
  order by report_revision desc
  limit 1;
  if not found then
    raise exception 'The Phase 6 report is not ready for approval. Wait for it to finish saving.';
  end if;
  perform public.aura_outline_report_decide(
    report_row.id,
    report_row.report_hash,
    'approved',
    'Approved with canonical Outline commit'
  );
  return new;
end;
$$;

revoke all on function public.aura_outline_phase6_receipt_decide()
  from public, anon, authenticated;

commit;
