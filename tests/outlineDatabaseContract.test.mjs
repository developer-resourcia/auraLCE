import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';

const curriculumSource = readFileSync('src/utils/outlineCurriculum.ts', 'utf8');
const replacementSchema = readFileSync(
  'supabase/sql/outline/02_fresh_curriculum_architecture.sql',
  'utf8',
);
const staleWorkflowPatch = readFileSync(
  'supabase/sql/outline/05_workflow_stale_revision_noop.sql',
  'utf8',
);
const phase6ArrayPatch = readFileSync(
  'supabase/sql/outline/06_phase6_array_reports_and_identity.sql',
  'utf8',
);
const phaseCardDeletePatch = readFileSync(
  'supabase/sql/outline/07_phase_card_delete.sql',
  'utf8',
);

test('Outline persistence uses only the replacement curriculum contract', () => {
  assert.equal(
    existsSync('src/utils/outlineWorkflows.ts'),
    false,
    'the pre-curriculum persistence module must not be restored',
  );
  assert.doesNotMatch(curriculumSource, /['"]aura_outline_workflows_sync['"]/);
  assert.match(curriculumSource, /['"]aura_outline_workflows_sync_v2['"]/);
  assert.match(curriculumSource, /\.in\('unit_id', unitRows\.map\(row => row\.id\)\)/);
  assert.doesNotMatch(curriculumSource, /\.eq\('user_id'/);
});

test('replacement migration explicitly removes the legacy workflow RPC and table shape', () => {
  assert.match(
    replacementSchema,
    /drop function if exists public\.aura_outline_workflows_sync\(jsonb\)/,
  );
  assert.match(
    replacementSchema,
    /drop table if exists public\."Aura_OutlineWorkflows" cascade/,
  );
  assert.match(
    replacementSchema,
    /create or replace function public\.aura_outline_workflows_sync_v2\(p_rows jsonb\)/,
  );
});

test('workflow stale-revision patch returns the authoritative row instead of raising 40001', () => {
  assert.match(
    staleWorkflowPatch,
    /expected_revision is null or expected_revision <> existing_row\.revision[\s\S]*saved_row := existing_row/,
  );
  assert.doesNotMatch(staleWorkflowPatch, /errcode\s*=\s*'40001'/);
  assert.match(
    staleWorkflowPatch,
    /create or replace function public\.aura_outline_workflows_sync_v2\(p_rows jsonb\)/,
  );
});

test('Phase 6 migration stores canonical Outline arrays and scopes deduplication by proposal', () => {
  assert.match(
    phase6ArrayPatch,
    /phase = 6 and jsonb_typeof\(report\) in \('array', 'object'\)/,
  );
  assert.match(
    phase6ArrayPatch,
    /p_phase = 6 and nullif\(trim\(p_proposal_id\), ''\) is null/,
  );
  assert.match(
    phase6ArrayPatch,
    /p_phase <> 6[\s\S]*proposal_id = nullif\(trim\(p_proposal_id\), ''\)/,
  );
  assert.match(phase6ArrayPatch, /hash_value := md5\(p_report::text\)/);
  assert.match(
    phase6ArrayPatch,
    /set status = 'rejected',\s*approved_by = null,\s*approved_at = null,\s*rejected_by = auth\.uid\(\)/,
  );
  assert.match(
    phase6ArrayPatch,
    /if position\(':decline:' in new\.proposal_id\) > 0 then[\s\S]*perform public\.aura_outline_report_decide\([\s\S]*'rejected'/,
  );
});

test('Phase Pane deletion verifies ownership, removes downstream reports, and resets workflow revision', () => {
  assert.match(
    phaseCardDeletePatch,
    /create or replace function public\.aura_outline_phase_delete/,
  );
  assert.match(phaseCardDeletePatch, /teacher_owns_subject\(subject_value\)/);
  assert.match(
    phaseCardDeletePatch,
    /delete from public\."Aura_OutlineReports"[\s\S]*phase >= p_phase/,
  );
  assert.match(phaseCardDeletePatch, /revision = revision \+ 1/);
  assert.match(phaseCardDeletePatch, /grant execute[\s\S]*to authenticated/);
});
