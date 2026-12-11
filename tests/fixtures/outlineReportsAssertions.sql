\set ON_ERROR_STOP on

insert into public."Aura_OutlineDomains" (
  id, subject_id, source_id, domain_key, title, status
) values (
  '50000000-0000-4000-8000-000000000001',
  '33333333-3333-4333-8333-333333333333',
  '44444444-4444-4444-8444-444444444444',
  'domain-1', 'Domain 1', 'awaiting_review'
);

insert into public."Aura_OutlineUnits" (
  id, domain_id, unit_key, title, status
) values
  ('50000000-0000-4000-8000-000000000002', '50000000-0000-4000-8000-000000000001', 'unit-1', 'Unit 1', 'awaiting_review'),
  ('50000000-0000-4000-8000-000000000003', '50000000-0000-4000-8000-000000000001', 'unit-2', 'Unit 2', 'awaiting_review');

insert into public."Aura_OutlineWorkflows" (id, unit_id) values
  ('50000000-0000-4000-8000-000000000004', '50000000-0000-4000-8000-000000000002'),
  ('50000000-0000-4000-8000-000000000005', '50000000-0000-4000-8000-000000000003');

set role authenticated;
select set_config(
  'request.jwt.claims',
  '{"sub":"11111111-1111-4111-8111-111111111111","email":"owner@example.test"}',
  false
);

do $test$
declare
  domain_id constant uuid := '50000000-0000-4000-8000-000000000001';
  unit_1 constant uuid := '50000000-0000-4000-8000-000000000002';
  unit_2 constant uuid := '50000000-0000-4000-8000-000000000003';
  workflow_1 constant uuid := '50000000-0000-4000-8000-000000000004';
  workflow_2 constant uuid := '50000000-0000-4000-8000-000000000005';
  source_id constant uuid := '44444444-4444-4444-8444-444444444444';
  p1 uuid;
  p2a uuid;
  u1p2 uuid;
  u2p2 uuid;
  u1p3a uuid;
  u1p4a uuid;
  u1p5a uuid;
  u1p6a uuid;
  u1p3b uuid;
  u1p4_rejected uuid;
  u1p4b uuid;
  u1p5b uuid;
  u1p6b uuid;
  u1p6b_copy uuid;
  u2p3 uuid;
  result jsonb;
  revision text;
begin
  p1 := (public.aura_outline_report_create('domain', domain_id, 1::smallint, '{"version":"p1"}', null, null)->>'id')::uuid;
  result := public.aura_outline_report_decide(p1, md5('{"version":"p1"}'::jsonb::text), 'approved', null);
  if result->>'nextPhase' <> '2' then raise exception 'Phase 1 did not advance to Phase 2'; end if;

  p2a := (public.aura_outline_report_create('domain', domain_id, 2::smallint, '{"version":"p2a"}', p1, null)->>'id')::uuid;
  perform public.aura_outline_report_decide(p2a, md5('{"version":"p2a"}'::jsonb::text), 'approved', null);

  u1p2 := (public.aura_outline_report_create('unit', unit_1, 2::smallint, '{"unit":"one"}', p2a, null)->>'id')::uuid;
  perform public.aura_outline_report_decide(u1p2, md5('{"unit":"one"}'::jsonb::text), 'approved', null);
  u2p2 := (public.aura_outline_report_create('unit', unit_2, 2::smallint, '{"unit":"two"}', p2a, null)->>'id')::uuid;
  perform public.aura_outline_report_decide(u2p2, md5('{"unit":"two"}'::jsonb::text), 'approved', null);

  u1p3a := (public.aura_outline_report_create('workflow', workflow_1, 3::smallint, '{"branch":"a","phase":3}', u1p2, null)->>'id')::uuid;
  perform public.aura_outline_report_decide(u1p3a, md5('{"branch":"a","phase":3}'::jsonb::text), 'approved', null);
  u1p4a := (public.aura_outline_report_create('workflow', workflow_1, 4::smallint, '{"branch":"a","phase":4}', u1p3a, null)->>'id')::uuid;
  perform public.aura_outline_report_decide(u1p4a, md5('{"branch":"a","phase":4}'::jsonb::text), 'approved', null);
  u1p5a := (public.aura_outline_report_create('workflow', workflow_1, 5::smallint, '{"branch":"a","phase":5}', u1p4a, null)->>'id')::uuid;
  perform public.aura_outline_report_decide(u1p5a, md5('{"branch":"a","phase":5}'::jsonb::text), 'approved', null);
  u1p6a := (public.aura_outline_report_create(
    'workflow',
    workflow_1,
    6::smallint,
    '[{"id":"unit-1","unit":"v1","chapters":[]}]',
    u1p5a,
    'proposal-v1'
  )->>'id')::uuid;

  begin
    perform public.aura_outline_report_decide(
      u1p6a,
      md5('[{"id":"unit-1","unit":"v1","chapters":[]}]'::jsonb::text),
      'approved',
      null
    );
    raise exception 'Direct Phase 6 approval unexpectedly succeeded';
  exception when others then
    if sqlerrm = 'Direct Phase 6 approval unexpectedly succeeded' then raise; end if;
    if position('canonical Outline commit' in sqlerrm) = 0 then raise; end if;
  end;

  revision := public.aura_review_read('Outline', source_id)->>'revision';
  perform public.aura_review_commit(
    'Outline',
    source_id,
    revision,
    '[{"id":"unit-1","unit":"v1","chapters":[]}]',
    'proposal-v1'
  );
  if (select status from public."Aura_OutlineReports" where id = u1p6a) <> 'approved' then
    raise exception 'Phase 6 report and canonical commit were not approved atomically';
  end if;

  u2p3 := (public.aura_outline_report_create('workflow', workflow_2, 3::smallint, '{"unit":2,"phase":3}', u2p2, null)->>'id')::uuid;
  perform public.aura_outline_report_decide(u2p3, md5('{"unit":2,"phase":3}'::jsonb::text), 'approved', null);

  u1p3b := (public.aura_outline_report_create('workflow', workflow_1, 3::smallint, '{"branch":"b","phase":3}', u1p2, null)->>'id')::uuid;
  if (select count(*) from public."Aura_OutlineReports" where id in (u1p3a,u1p4a,u1p5a,u1p6a) and status = 'approved') <> 4 then
    raise exception 'Generating an alternative disturbed the approved branch';
  end if;
  if (select final_structure from public."Aura_Source" where id = source_id)
     <> '[{"id":"unit-1","unit":"v1","chapters":[]}]'::jsonb then
    raise exception 'Generating an alternative disturbed published content';
  end if;

  result := public.aura_outline_report_decide(u1p3b, md5('{"branch":"b","phase":3}'::jsonb::text), 'approved', null);
  if (result->>'invalidated')::integer <> 3 then
    raise exception 'Alternative approval did not invalidate exactly three descendants: %', result;
  end if;
  if (select status from public."Aura_OutlineReports" where id = u1p3a) <> 'superseded' then
    raise exception 'Old approved report was not superseded';
  end if;
  if (select count(*) from public."Aura_OutlineReports" where id in (u1p4a,u1p5a,u1p6a) and status = 'stale') <> 3 then
    raise exception 'Old descendants were not retained as stale history';
  end if;
  if (select status from public."Aura_OutlineReports" where id = u2p3) <> 'approved' then
    raise exception 'Alternative approval invalidated another Unit';
  end if;
  if (select final_structure from public."Aura_Source" where id = source_id)
     <> '[{"id":"unit-1","unit":"v1","chapters":[]}]'::jsonb then
    raise exception 'Published content changed before replacement Phase 6 approval';
  end if;

  result := public.aura_outline_report_decide(u1p3b, md5('{"branch":"b","phase":3}'::jsonb::text), 'approved', null);
  if result->>'idempotent' <> 'true' or (result->>'invalidated')::integer <> 0 then
    raise exception 'Repeated approval was not idempotent: %', result;
  end if;

  u1p4_rejected := (public.aura_outline_report_create('workflow', workflow_1, 4::smallint, '{"branch":"rejected","phase":4}', u1p3b, null)->>'id')::uuid;
  result := public.aura_outline_report_decide(u1p4_rejected, md5('{"branch":"rejected","phase":4}'::jsonb::text), 'rejected', 'No');
  if result->>'nextPhase' is not null then raise exception 'Rejection advanced the workflow'; end if;
  if (select active_phase from public."Aura_OutlineWorkflows" where id = workflow_1) <> 4 then
    raise exception 'Rejection changed the active phase';
  end if;

  revision := public.aura_review_read('Outline', source_id)->>'revision';
  begin
    perform public.aura_review_commit(
      'Outline',
      source_id,
      revision,
      '[{"id":"unit-1","unit":"must-rollback","chapters":[]}]',
      'missing-report'
    );
    raise exception 'Commit without a Phase 6 report unexpectedly succeeded';
  exception when others then
    if sqlerrm = 'Commit without a Phase 6 report unexpectedly succeeded' then raise; end if;
    if position('not ready' in sqlerrm) = 0 then raise; end if;
  end;
  if (select final_structure from public."Aura_Source" where id = source_id)
       <> '[{"id":"unit-1","unit":"v1","chapters":[]}]'::jsonb
     or exists (select 1 from public."Aura_ReviewReceipts" where proposal_id = 'missing-report') then
    raise exception 'Failed Phase 6 commit was not fully rolled back';
  end if;

  u1p4b := (public.aura_outline_report_create('workflow', workflow_1, 4::smallint, '{"branch":"b","phase":4}', u1p3b, null)->>'id')::uuid;
  perform public.aura_outline_report_decide(u1p4b, md5('{"branch":"b","phase":4}'::jsonb::text), 'approved', null);
  u1p5b := (public.aura_outline_report_create('workflow', workflow_1, 5::smallint, '{"branch":"b","phase":5}', u1p4b, null)->>'id')::uuid;
  perform public.aura_outline_report_decide(u1p5b, md5('{"branch":"b","phase":5}'::jsonb::text), 'approved', null);
  u1p6b := (public.aura_outline_report_create(
    'workflow',
    workflow_1,
    6::smallint,
    '[{"id":"unit-1","unit":"v2","chapters":[]}]',
    u1p5b,
    'proposal-v2'
  )->>'id')::uuid;
  revision := public.aura_review_read('Outline', source_id)->>'revision';
  perform public.aura_review_commit(
    'Outline',
    source_id,
    revision,
    '[{"id":"unit-1","unit":"v2","chapters":[]}]',
    'proposal-v2'
  );
  if (select final_structure from public."Aura_Source" where id = source_id)
       <> '[{"id":"unit-1","unit":"v2","chapters":[]}]'::jsonb
     or (select status from public."Aura_OutlineReports" where id = u1p6b) <> 'approved' then
    raise exception 'Replacement Phase 6 was not published and approved atomically';
  end if;

  u1p6b_copy := (public.aura_outline_report_create(
    'workflow',
    workflow_1,
    6::smallint,
    '[{"id":"unit-1","unit":"v2","chapters":[]}]',
    u1p5b,
    'proposal-v2-copy'
  )->>'id')::uuid;
  if u1p6b_copy = u1p6b then
    raise exception 'Identical Phase 6 content reused another proposal''s report';
  end if;
  revision := public.aura_review_read('Outline', source_id)->>'revision';
  perform public.aura_review_commit(
    'Outline',
    source_id,
    revision,
    '[{"id":"unit-1","unit":"v2","chapters":[]}]',
    'proposal-v2-copy'
  );
  if (select status from public."Aura_OutlineReports" where id = u1p6b_copy) <> 'approved' then
    raise exception 'Identical Phase 6 content was not approved for its own proposal identity';
  end if;

  revision := public.aura_review_read('Outline', source_id)->>'revision';
  perform public.aura_review_commit(
    'Outline',
    source_id,
    revision,
    '[{"id":"unit-1","unit":"v1","chapters":[]}]',
    'proposal-v2-copy:decline:' || revision
  );
  if (select final_structure from public."Aura_Source" where id = source_id)
       <> '[{"id":"unit-1","unit":"v1","chapters":[]}]'::jsonb
     or (select status from public."Aura_OutlineReports" where id = u1p6b_copy) <> 'rejected'
     or (select approved_by from public."Aura_OutlineReports" where id = u1p6b_copy) is not null
     or (select approved_at from public."Aura_OutlineReports" where id = u1p6b_copy) is not null
     or (select phase_6->>'status' from public."Aura_OutlineWorkflows" where id = workflow_1) <> 'rejected' then
    raise exception 'Reverting an approved Phase 6 commit did not atomically reject the report and update workflow state';
  end if;
end
$test$;

-- RLS and ownership checks run as a different authenticated user.
reset role;
select set_config('request.jwt.claims', '{"sub":"22222222-2222-4222-8222-222222222222"}', false);
set role authenticated;
do $test$
begin
  if (select count(*) from public."Aura_OutlineReports") <> 0 then
    raise exception 'RLS exposed another teacher''s reports';
  end if;
  begin
    perform public.aura_outline_report_create(
      'domain',
      '50000000-0000-4000-8000-000000000001',
      1::smallint,
      '{"unauthorized":true}',
      null,
      null
    );
    raise exception 'Unauthorized report creation unexpectedly succeeded';
  exception when others then
    if sqlerrm = 'Unauthorized report creation unexpectedly succeeded' then raise; end if;
  end;
end
$test$;

reset role;
