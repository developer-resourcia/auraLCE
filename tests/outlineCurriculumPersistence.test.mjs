import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';

const require = createRequire(import.meta.url);
const { build } = createRequire(require.resolve('vite'))('esbuild');
const bundle = await build({
  entryPoints: ['src/utils/outlineCurriculum.ts'],
  bundle: true,
  platform: 'node',
  format: 'esm',
  write: false,
});
const {
  applyOutlineCurriculumStatusToOverview,
  applyOutlinePhaseDecisionFallback,
  decideOutlineReport,
  deleteOutlinePhaseCard,
  findOutlineReport,
  hasOutlineCurriculumArtifacts,
  inferPhase6OutlineWorkflow,
  isOutlineRevisionConflictError,
  loadOutlineCurriculumState,
  outlineCurriculumRowsToHistory,
  outlineCurriculumSignature,
  outlineCurriculumStateSignature,
  phase6ReportPayloadFromGeneration,
  saveOutlineCurriculumFromHistory,
} = await import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`);

test('Phase Pane deletion resolves the selected Unit workflow and calls the phase delete RPC', async () => {
  let request;
  const client = {
    async rpc(name, args) {
      request = { name, args };
      return { data: null, error: null };
    },
  };
  await deleteOutlinePhaseCard(
    client,
    {
      domains: [{ id: DOMAIN_ROW, domain_key: 'domain-1', title: 'Mechanics' }],
      units: [{ id: UNIT_ROW, domain_id: DOMAIN_ROW, unit_key: 'unit-1', title: 'Forces' }],
      workflows: [{ id: WORKFLOW_ROW, unit_id: UNIT_ROW }],
      reports: [],
    },
    {
      id: 'p4-unit-1',
      title: 'Forces',
      subtitle: 'Phase 4',
      phase: 4,
      status: 'completed',
      phase4Report: { unitId: 'unit-1', unitTitle: 'Forces', chapters: [] },
    },
  );
  assert.deepEqual(request, {
    name: 'aura_outline_phase_delete',
    args: {
      p_phase: 4,
      p_domain_id: null,
      p_unit_id: null,
      p_workflow_id: WORKFLOW_ROW,
    },
  });
});

const SUBJECT = '00000000-0000-4000-8000-000000000001';
const SOURCE = '00000000-0000-4000-8000-000000000002';
const WORKSPACE = '00000000-0000-4000-8000-000000000003';
const CHAT = '00000000-0000-4000-8000-000000000004';
const DOMAIN_ROW = '00000000-0000-4000-8000-000000000005';
const UNIT_ROW = '00000000-0000-4000-8000-000000000006';
const WORKFLOW_ROW = '00000000-0000-4000-8000-000000000007';
const REPORT_ROW = '00000000-0000-4000-8000-000000000008';

const domain = {
  id: 'domain-1',
  title: 'Mechanics',
  stats: {
    aligned: 1,
    missing: 0,
    outOfScope: 0,
    chaptersCount: 1,
    topicsCount: 1,
    headersCount: 1,
    segmentsCount: 0,
    warningsCount: 0,
  },
  summary: ['Mechanics is aligned.'],
  alignedScope: [],
  missingScope: [],
  outOfScope: [],
  warnings: [],
};
const unit = {
  domainId: domain.id,
  domainTitle: domain.title,
  unitId: 'unit-1',
  unitTitle: 'Forces and Motion',
  isExistingUnit: false,
  summary: ['One unit with one chapter.'],
  chapters: [{ id: 'chapter-1', chapter: 'Forces', rationale: 'Required.' }],
};
const phase3 = {
  unitId: unit.unitId,
  unitTitle: unit.unitTitle,
  isExistingUnit: false,
  summary: ['Chapter contents ready.'],
  chapters: [{
    id: 'chapter-1',
    chapter: 'Forces',
    description: 'Introduces forces.',
    objectives: ['Identify forces.', 'Explain forces.', 'Analyze forces.', 'Evaluate forces.'],
    prerequisites: ['I know motion.', 'I know direction.', 'I know speed.'],
    topics: [{ id: 'topic-1', title: 'Balanced Forces', sourceType: 'textbook' }],
  }],
};

test('Phase 6 candidates use the canonical compiled Outline rather than review metadata', () => {
  const compiledOutline = [
    { id: 'unit-1', index_id: 1, unit: 'Forces and Motion', chapters: [] },
  ];
  const reviewMetadata = {
    summary: ['Compiled the approved Outline.'],
    changes: [{ title: 'Outline', action: 'updated' }],
    warnings: [],
  };
  assert.deepEqual(
    phase6ReportPayloadFromGeneration({
      snapshot: {
        after: compiledOutline,
        report: reviewMetadata,
      },
    }),
    compiledOutline,
  );
  assert.equal(
    phase6ReportPayloadFromGeneration({
      snapshot: {
        report: reviewMetadata,
      },
    }),
    null,
    'a missing canonical snapshot must not create an unapprovable Phase 6 candidate',
  );
});

test('fresh Phase 1 output creates an immutable candidate without trusting chat approval wording', async () => {
  const calls = [];
  let domainRevision = 0;
  const client = {
    rpc: async (name, args) => {
      const { p_rows } = args;
      calls.push({ name, rows: structuredClone(p_rows ?? args.p_report) });
      if (name === 'aura_outline_domains_sync') {
        return {
          data: p_rows.map(row => ({
            ...row,
            id: DOMAIN_ROW,
            revision: ++domainRevision,
          })),
          error: null,
        };
      }
      if (name === 'aura_outline_units_sync') {
        return {
          data: p_rows.map(row => ({ ...row, id: UNIT_ROW, revision: 1 })),
          error: null,
        };
      }
      if (name === 'aura_outline_workflows_sync_v2') {
        return {
          data: p_rows.map(row => ({ ...row, id: WORKFLOW_ROW, revision: 1 })),
          error: null,
        };
      }
      if (name === 'aura_outline_report_create') {
        return {
          data: {
            id: REPORT_ROW,
            subject_id: SUBJECT,
            source_id: SOURCE,
            domain_id: DOMAIN_ROW,
            unit_id: null,
            workflow_id: null,
            phase: 1,
            report_kind: 'domain',
            report_revision: 1,
            report: args.p_report,
            report_hash: 'a'.repeat(32),
            status: 'awaiting_review',
            parent_report_id: null,
            supersedes_report_id: null,
            proposal_id: null,
          },
          error: null,
        };
      }
      throw new Error(`Unexpected RPC ${name}`);
    },
  };
  const history = [
    { role: 'assistant', text: 'Phase 1', phase1Domains: [domain] },
    { role: 'user', text: 'Approved Domain "Mechanics". Proceed to Phase 2.' },
  ];

  assert.equal(hasOutlineCurriculumArtifacts(history), true);
  assert.notEqual(outlineCurriculumSignature(history), outlineCurriculumSignature([]));

  const saved = await saveOutlineCurriculumFromHistory(
    client,
    history,
    { subjectId: SUBJECT, sourceId: SOURCE, workspaceId: WORKSPACE, chatId: CHAT },
    { domains: [], units: [], workflows: [], reports: [] },
  );

  assert.deepEqual(calls.map(call => call.name), [
    'aura_outline_domains_sync',
    'aura_outline_report_create',
  ]);
  assert.equal(saved.domains[0].status, 'awaiting_review');
  assert.equal(saved.units.length, 0);
  assert.equal(saved.workflows.length, 0);
  assert.equal(saved.reports[0].status, 'awaiting_review');
  const restoredBeforeApproval = outlineCurriculumRowsToHistory(saved);
  assert.equal(
    restoredBeforeApproval.some(entry => /Approved Domain/.test(entry.text)),
    false,
    'chat approval text must not become authoritative without the decision RPC',
  );

  const approved = {
    ...saved.reports[0],
    status: 'approved',
    approved_by: SUBJECT,
    approved_at: new Date().toISOString(),
  };
  const restored = outlineCurriculumRowsToHistory({
    ...saved,
    reports: [approved],
  });
  assert.equal(restored[0].phase1Domains[0].title, domain.title);
  assert.ok(restored.some(entry => /Approved Domain/.test(entry.text)));
});

test('unchanged persisted Phase 1 Domains are not re-synced', async () => {
  const calls = [];
  const currentDomain = {
    id: DOMAIN_ROW,
    subject_id: SUBJECT,
    source_id: SOURCE,
    domain_key: domain.id,
    title: domain.title,
    order_index: 0,
    domain_report: domain,
    proposed_unit_map: [],
    status: 'awaiting_review',
    revision: 7,
    archived_at: null,
  };
  const client = {
    rpc: async (name, args) => {
      calls.push(name);
      assert.equal(name, 'aura_outline_report_create');
      return {
        data: {
          id: REPORT_ROW,
          subject_id: SUBJECT,
          source_id: SOURCE,
          domain_id: DOMAIN_ROW,
          unit_id: null,
          workflow_id: null,
          phase: 1,
          report_kind: 'domain',
          report_revision: 1,
          report: args.p_report,
          report_hash: 'a'.repeat(32),
          status: 'awaiting_review',
          parent_report_id: null,
          supersedes_report_id: null,
          proposal_id: null,
        },
        error: null,
      };
    },
  };

  const saved = await saveOutlineCurriculumFromHistory(
    client,
    [{ role: 'assistant', text: 'Phase 1', phase1Domains: [structuredClone(domain)] }],
    { subjectId: SUBJECT, sourceId: SOURCE, workspaceId: WORKSPACE, chatId: CHAT },
    { domains: [currentDomain], units: [], workflows: [], reports: [] },
  );

  assert.deepEqual(calls, ['aura_outline_report_create']);
  assert.equal(saved.domains[0].revision, 7);
});

test('report decisions send the immutable report id and expected hash', async () => {
  const report = {
    id: REPORT_ROW,
    report_hash: 'b'.repeat(32),
    status: 'awaiting_review',
  };
  let request;
  const result = await decideOutlineReport(
    {
      rpc: async (name, args) => {
        assert.equal(name, 'aura_outline_report_decide');
        request = args;
        return {
          data: {
            report: { ...report, status: 'approved' },
            nextPhase: 2,
            invalidated: 3,
            idempotent: false,
          },
          error: null,
        };
      },
    },
    report,
    'approved',
  );
  assert.deepEqual(request, {
    p_report_id: REPORT_ROW,
    p_expected_hash: report.report_hash,
    p_decision: 'approved',
    p_note: null,
  });
  assert.equal(result.nextPhase, 2);
  assert.equal(result.invalidated, 3);
});

test('Phase 1 approval resolves the selected Domain after JSON persistence normalization', () => {
  const selected = { ...domain, optionalDetail: undefined };
  const other = { ...domain, id: 'domain-2', title: 'Waves' };
  const reports = [
    {
      id: 'report-domain-1',
      phase: 1,
      report_kind: 'domain',
      report_revision: 1,
      report: structuredClone(domain),
      status: 'awaiting_review',
    },
    {
      id: 'report-domain-2',
      phase: 1,
      report_kind: 'domain',
      report_revision: 1,
      report: other,
      status: 'awaiting_review',
    },
  ];

  assert.equal(
    findOutlineReport(
      { domains: [], units: [], workflows: [], reports },
      { phase: 1, report: selected },
    )?.id,
    'report-domain-1',
  );
});

test('Phase 1 title fallback refuses ambiguous Domain reports', () => {
  const reports = ['one', 'two'].map(id => ({
    id,
    phase: 1,
    report_kind: 'domain',
    report_revision: 1,
    report: { ...domain, id: `stored-${id}` },
    status: 'awaiting_review',
  }));

  assert.equal(
    findOutlineReport(
      { domains: [], units: [], workflows: [], reports },
      { phase: 1, report: { ...domain, id: '' } },
    ),
    null,
  );
});

test('curriculum hydration scopes an active source without merging source cohorts', async () => {
  const otherSource = '00000000-0000-4000-8000-000000000021';
  const queries = [];
  const rowsByTable = {
    Aura_OutlineDomains: {
      subject_id: [
        {
          id: DOMAIN_ROW,
          subject_id: SUBJECT,
          source_id: SOURCE,
          domain_key: domain.id,
          title: domain.title,
          order_index: 0,
          domain_report: domain,
          proposed_unit_map: [],
          status: 'awaiting_review',
        },
        {
          id: '00000000-0000-4000-8000-000000000022',
          subject_id: SUBJECT,
          source_id: otherSource,
          domain_key: 'other',
          title: 'Other curriculum',
          order_index: 0,
          domain_report: { ...domain, id: 'other', title: 'Other curriculum' },
          proposed_unit_map: [],
          status: 'awaiting_review',
        },
      ],
    },
    Aura_OutlineReports: {
      subject_id: [],
    },
  };
  const client = {
    from(table) {
      const query = {
        column: '',
        select() {
          return query;
        },
        eq(column, value) {
          query.column = column;
          queries.push({ table, column, value });
          return query;
        },
        in(column, value) {
          query.column = column;
          queries.push({ table, column, value });
          return query;
        },
        async order() {
          return {
            data: rowsByTable[table]?.[query.column] ?? [],
            error: null,
          };
        },
      };
      return query;
    },
  };

  const state = await loadOutlineCurriculumState(client, {
    subjectId: SUBJECT,
    sourceId: SOURCE,
  });

  assert.equal(state.domains.length, 1);
  assert.equal(state.domains[0].source_id, SOURCE);
  assert.deepEqual(
    queries.slice(0, 2),
    [
      { table: 'Aura_OutlineDomains', column: 'subject_id', value: SUBJECT },
      { table: 'Aura_OutlineReports', column: 'subject_id', value: SUBJECT },
    ],
  );
});

test('curriculum hydration can load subject Domains before a source is selected', async () => {
  const queries = [];
  const client = {
    from(table) {
      const query = {
        select() {
          return query;
        },
        eq(column, value) {
          queries.push({ table, column, value });
          return query;
        },
        in(column, value) {
          queries.push({ table, column, value });
          return query;
        },
        async order() {
          if (table === 'Aura_OutlineDomains') {
            return {
              data: [{
                id: DOMAIN_ROW,
                subject_id: SUBJECT,
                source_id: SOURCE,
                domain_key: domain.id,
                title: domain.title,
                order_index: 0,
                domain_report: domain,
                proposed_unit_map: [],
                status: 'awaiting_review',
              }],
              error: null,
            };
          }
          return { data: [], error: null };
        },
      };
      return query;
    },
  };

  const state = await loadOutlineCurriculumState(client, {
    subjectId: SUBJECT,
    sourceId: null,
  });

  assert.equal(state.domains.length, 1);
  assert.deepEqual(queries.slice(0, 2), [
    { table: 'Aura_OutlineDomains', column: 'subject_id', value: SUBJECT },
    { table: 'Aura_OutlineReports', column: 'subject_id', value: SUBJECT },
  ]);
});

test('an empty source curriculum never falls back to another source cohort', async () => {
  const queries = [];
  const client = {
    from(table) {
      const query = {
        select() {
          return query;
        },
        eq(column, value) {
          queries.push({ table, column, value });
          return query;
        },
        async order() {
          return { data: [], error: null };
        },
      };
      return query;
    },
  };

  const state = await loadOutlineCurriculumState(client, {
    subjectId: SUBJECT,
    sourceId: SOURCE,
  });

  assert.deepEqual(state, { domains: [], units: [], workflows: [], reports: [] });
  assert.deepEqual(queries, [
    { table: 'Aura_OutlineDomains', column: 'subject_id', value: SUBJECT },
  ]);
});

test('curriculum hydration does not let an archived source hide live subject Domains', async () => {
  const archivedSource = '00000000-0000-4000-8000-000000000030';
  const allDomainRows = [
    {
      id: '00000000-0000-4000-8000-000000000031',
      subject_id: SUBJECT,
      source_id: archivedSource,
      domain_key: 'archived',
      title: 'Archived curriculum',
      order_index: 0,
      domain_report: { ...domain, id: 'archived', title: 'Archived curriculum' },
      proposed_unit_map: [],
      status: 'cancelled',
      archived_at: new Date().toISOString(),
    },
    {
      id: DOMAIN_ROW,
      subject_id: SUBJECT,
      source_id: SOURCE,
      domain_key: domain.id,
      title: domain.title,
      order_index: 0,
      domain_report: domain,
      proposed_unit_map: [],
      status: 'awaiting_review',
      archived_at: null,
    },
  ];
  const client = {
    from(table) {
      const query = {
        filters: [],
        select() {
          return query;
        },
        eq(column, value) {
          query.filters.push({ column, value });
          return query;
        },
        in() {
          return query;
        },
        async order() {
          if (table === 'Aura_OutlineDomains') {
            return {
              data: allDomainRows.filter(row =>
                query.filters.every(filter => row[filter.column] === filter.value),
              ),
              error: null,
            };
          }
          return { data: [], error: null };
        },
      };
      return query;
    },
  };

  const state = await loadOutlineCurriculumState(client, {
    subjectId: SUBJECT,
    sourceId: archivedSource,
  });

  assert.equal(state.domains.length, 1);
  assert.equal(state.domains[0].source_id, SOURCE);
  assert.equal(state.domains[0].title, domain.title);
});

test('plain and restored chat text does not become authoritative curriculum state', () => {
  const plainHistory = [
    { role: 'assistant', text: 'An old Phase 1 discussion without structured rows.' },
    { role: 'user', text: 'Tell me more about forces.' },
  ];
  assert.equal(hasOutlineCurriculumArtifacts(plainHistory), false);
  assert.equal(outlineCurriculumSignature(plainHistory), outlineCurriculumSignature([
    { role: 'assistant', text: 'Different ordinary text.' },
    { role: 'user', text: 'Another ordinary question.' },
  ]));
});

test('phase pane status follows report approvals rather than inferred chat progression', () => {
  const baseOverview = {
    activePhase: 3,
    totalUnfinishedCards: 0,
    phases: [
      {
        phase: 1,
        label: 'Phase 1',
        shortLabel: 'P1',
        status: 'completed',
        totalCount: 1,
        completedCount: 1,
        unfinishedCount: 0,
        cards: [{ id: 'p1-domain-1', phase: 1, title: domain.title, subtitle: '', status: 'completed', domainReport: domain }],
      },
      {
        phase: 2,
        label: 'Phase 2',
        shortLabel: 'P2',
        status: 'completed',
        totalCount: 1,
        completedCount: 1,
        unfinishedCount: 0,
        cards: [{ id: 'p2-unit-1', phase: 2, title: unit.unitTitle, subtitle: '', status: 'completed', phase2bReport: unit }],
      },
      {
        phase: 3,
        label: 'Phase 3',
        shortLabel: 'P3',
        status: 'completed',
        totalCount: 1,
        completedCount: 1,
        unfinishedCount: 0,
        cards: [{ id: 'p3-unit-1', phase: 3, title: unit.unitTitle, subtitle: '', status: 'completed', phase2bReport: unit, phase3Report: phase3 }],
      },
    ],
  };
  const state = {
    domains: [{
      id: DOMAIN_ROW,
      subject_id: SUBJECT,
      source_id: SOURCE,
      domain_key: domain.id,
      title: domain.title,
      order_index: 0,
      domain_report: domain,
      proposed_unit_map: [],
      status: 'completed',
    }],
    units: [{
      id: UNIT_ROW,
      domain_id: DOMAIN_ROW,
      unit_key: unit.unitId,
      title: unit.unitTitle,
      order_index: 0,
      unit_report: unit,
      chapter_map: unit.chapters,
      status: 'completed',
    }],
    workflows: [{
      id: WORKFLOW_ROW,
      unit_id: UNIT_ROW,
      active_phase: 3,
      phase_3: { status: 'awaiting_review', report: phase3 },
      phase_4: { status: 'not_started' },
      phase_5: { status: 'not_started' },
      phase_6: { status: 'not_started' },
    }],
    reports: [
      { id: 'r1', phase: 1, report_revision: 1, domain_id: DOMAIN_ROW, unit_id: null, workflow_id: null, status: 'approved' },
      { id: 'r2', phase: 2, report_revision: 1, domain_id: null, unit_id: UNIT_ROW, workflow_id: null, status: 'approved' },
      { id: 'r3', phase: 3, report_revision: 1, domain_id: null, unit_id: null, workflow_id: WORKFLOW_ROW, status: 'awaiting_review' },
    ],
  };

  const overview = applyOutlineCurriculumStatusToOverview(baseOverview, state);
  assert.equal(overview.phases[0].cards[0].status, 'completed');
  assert.equal(overview.phases[1].cards[0].status, 'completed');
  assert.equal(overview.phases[2].cards[0].status, 'in_progress');
  assert.equal(overview.phases[2].completedCount, 0);
  assert.equal(overview.totalUnfinishedCards, 1);
  assert.equal(overview.activePhase, 3);
});

test('curriculum hydration preserves Aura_OutlineDomains and projects Phase 1 cards even when Aura_OutlineReports errors', async () => {
  const client = {
    from(table) {
      const query = {
        select() {
          return query;
        },
        eq() {
          return query;
        },
        in() {
          return query;
        },
        async order() {
          if (table === 'Aura_OutlineDomains') {
            return {
              data: [
                {
                  id: DOMAIN_ROW,
                  subject_id: SUBJECT,
                  source_id: SOURCE,
                  domain_key: 'strand-1',
                  title: 'Strand 1: God, His Creation and Attributes',
                  order_index: 0,
                  domain_report: {},
                  proposed_unit_map: [],
                  status: 'awaiting_review',
                },
              ],
              error: null,
            };
          }
          if (table === 'Aura_OutlineReports') {
            return {
              data: null,
              error: { message: 'relation "public.Aura_OutlineReports" does not exist' },
            };
          }
          return { data: [], error: null };
        },
      };
      return query;
    },
  };

  const state = await loadOutlineCurriculumState(client, {
    subjectId: SUBJECT,
    sourceId: SOURCE,
  });
  assert.equal(state.domains.length, 1);
  assert.equal(state.domains[0].domain_report.title, 'Strand 1: God, His Creation and Attributes');
  assert.deepEqual(state.domains[0].domain_report.alignedScope, []);

  const emptyOverview = {
    activePhase: 1,
    totalUnfinishedCards: 0,
    phases: [
      {
        phase: 1,
        label: 'Phase 1',
        shortLabel: 'P1',
        status: 'not_started',
        totalCount: 0,
        completedCount: 0,
        unfinishedCount: 0,
        cards: [],
      },
    ],
  };
  const projected = applyOutlineCurriculumStatusToOverview(emptyOverview, state);
  assert.equal(projected.phases[0].totalCount, 1);
  assert.equal(projected.phases[0].cards[0].title, 'Strand 1: God, His Creation and Attributes');
  assert.equal(projected.phases[0].cards[0].status, 'in_progress');
});

test('fallback Phase 1 approval updates Aura_OutlineDomains when Aura_OutlineReports is unavailable', async () => {
  const calls = [];
  const client = {
    rpc: async (name, args) => {
      calls.push({ name, rows: structuredClone(args.p_rows) });
      return {
        data: args.p_rows.map(row => ({
          ...row,
          id: DOMAIN_ROW,
          revision: (row.revision ?? 0) + 1,
        })),
        error: null,
      };
    },
  };
  const next = await applyOutlinePhaseDecisionFallback(
    client,
    {
      phase: 1,
      decision: 'approved',
      report: domain,
      subjectId: SUBJECT,
      sourceId: SOURCE,
    },
    { domains: [], units: [], workflows: [], reports: [] },
  );
  assert.equal(calls.length, 1);
  assert.equal(calls[0].name, 'aura_outline_domains_sync');
  assert.equal(next.domains[0].status, 'completed');
  const history = outlineCurriculumRowsToHistory(next);
  assert.ok(history.some(entry => /Approved Domain "Mechanics"/.test(entry.text)));
});

test('saveOutlineCurriculumFromHistory skips proposed_unit_map domain sync when Postgres jsonb reorders keys', async () => {
  const rpcCalls = [];
  const persistedState = {
    domains: [
      {
        id: DOMAIN_ROW,
        subject_id: SUBJECT,
        source_id: SOURCE,
        domain_key: domain.id,
        title: domain.title,
        order_index: 0,
        domain_report: domain,
        // Postgres jsonb serializes 5-char "title" before 7-char "unit_id"
        proposed_unit_map: [{ title: unit.unitTitle, unit_id: UNIT_ROW }],
        status: 'completed',
        revision: 4,
        archived_at: null,
      },
    ],
    units: [
      {
        id: UNIT_ROW,
        domain_id: DOMAIN_ROW,
        unit_key: unit.unitId,
        title: unit.unitTitle,
        order_index: 0,
        unit_report: unit,
        chapter_map: unit.chapters,
        status: 'awaiting_review',
        revision: 2,
        archived_at: null,
      },
    ],
    workflows: [],
    reports: [],
  };
  const client = {
    rpc: async (name, args) => {
      rpcCalls.push({ name, args });
      if (name === 'aura_outline_report_create') {
        return {
          data: {
            id: REPORT_ROW,
            subject_id: SUBJECT,
            source_id: SOURCE,
            domain_id: DOMAIN_ROW,
            unit_id: args.p_owner_type === 'unit' ? UNIT_ROW : null,
            workflow_id: null,
            phase: args.p_phase,
            report_kind: args.p_owner_type,
            report_revision: 1,
            report: args.p_report,
            report_hash: 'a'.repeat(32),
            status: 'approved',
          },
          error: null,
        };
      }
      return { data: [], error: null };
    },
  };
  await saveOutlineCurriculumFromHistory(
    client,
    [
      { role: 'assistant', phase1Domains: [domain] },
      { role: 'assistant', phase2bReport: unit, phase2Units: [unit] },
    ],
    { subjectId: SUBJECT, sourceId: SOURCE, workspaceId: WORKSPACE, chatId: CHAT },
    persistedState,
  );
  assert.equal(
    rpcCalls.filter(call => call.name === 'aura_outline_domains_sync').length,
    0,
    'proposed_unit_map key reordering from Postgres jsonb must not trigger aura_outline_domains_sync',
  );
  assert.equal(
    rpcCalls.filter(call => call.name === 'aura_outline_units_sync').length,
    0,
  );
});

test('saveOutlineCurriculumFromHistory recovers from SQLSTATE 40001 by reloading once and skipping or retrying with fresh revision', async () => {
  let domainSyncCalls = 0;
  let domainLoadCalls = 0;
  const updatedDomain = { ...domain, summary: ['Updated mechanics scope'] };
  const staleLocalState = {
    domains: [
      {
        id: DOMAIN_ROW,
        subject_id: SUBJECT,
        source_id: SOURCE,
        domain_key: domain.id,
        title: domain.title,
        order_index: 0,
        domain_report: domain,
        proposed_unit_map: [],
        status: 'awaiting_review',
        revision: 1,
        archived_at: null,
      },
    ],
    units: [],
    workflows: [],
    reports: [],
  };
  const client = {
    from(table) {
      const query = {
        select() {
          return query;
        },
        eq() {
          return query;
        },
        in() {
          return query;
        },
        async order() {
          if (table === 'Aura_OutlineDomains') {
            domainLoadCalls += 1;
            return {
              data: [
                {
                  ...staleLocalState.domains[0],
                  revision: 5,
                },
              ],
              error: null,
            };
          }
          return { data: [], error: null };
        },
      };
      return query;
    },
    rpc: async (name, args) => {
      if (name === 'aura_outline_domains_sync') {
        domainSyncCalls += 1;
        const sentRevision = args.p_rows[0]?.revision;
        if (sentRevision !== 5) {
          return {
            data: null,
            error: {
              code: '40001',
              message: 'Outline Domain changed in another tab or device. Reload and retry.',
            },
          };
        }
        return {
          data: args.p_rows.map(row => ({
            ...row,
            id: DOMAIN_ROW,
            revision: 6,
          })),
          error: null,
        };
      }
      if (name === 'aura_outline_report_create') {
        return {
          data: {
            id: REPORT_ROW,
            subject_id: SUBJECT,
            source_id: SOURCE,
            domain_id: DOMAIN_ROW,
            unit_id: null,
            workflow_id: null,
            phase: 1,
            report_kind: 'domain',
            report_revision: 1,
            report: args.p_report,
            report_hash: 'b'.repeat(32),
            status: 'awaiting_review',
          },
          error: null,
        };
      }
      return { data: [], error: null };
    },
  };

  const saved = await saveOutlineCurriculumFromHistory(
    client,
    [{ role: 'assistant', phase1Domains: [updatedDomain] }],
    { subjectId: SUBJECT, sourceId: SOURCE, workspaceId: WORKSPACE, chatId: CHAT },
    staleLocalState,
  );
  assert.equal(domainLoadCalls, 1, 'should reload curriculum state once on 40001 conflict');
  assert.equal(domainSyncCalls, 2, 'should retry domain sync once with fresh revision');
  assert.equal(saved.domains[0].revision, 6);
});

test('saveOutlineCurriculumFromHistory does not loop when SQLSTATE 40001 persists after reload and deduplicates concurrent identical saves', async () => {
  let domainSyncCalls = 0;
  const updatedDomain = { ...domain, summary: ['Concurrent domain change'] };
  const staleState = {
    domains: [
      {
        id: DOMAIN_ROW,
        subject_id: SUBJECT,
        source_id: SOURCE,
        domain_key: domain.id,
        title: domain.title,
        order_index: 0,
        domain_report: domain,
        proposed_unit_map: [],
        status: 'awaiting_review',
        revision: 1,
        archived_at: null,
      },
    ],
    units: [],
    workflows: [],
    reports: [],
  };
  const client = {
    from() {
      const query = {
        select() {
          return query;
        },
        eq() {
          return query;
        },
        in() {
          return query;
        },
        async order() {
          return { data: staleState.domains, error: null };
        },
      };
      return query;
    },
    rpc: async name => {
      if (name === 'aura_outline_domains_sync') {
        domainSyncCalls += 1;
        return {
          data: null,
          error: {
            code: '40001',
            message: 'Outline Domain changed in another tab or device. Reload and retry.',
          },
        };
      }
      return { data: [], error: null };
    },
  };

  const history = [{ role: 'assistant', phase1Domains: [updatedDomain] }];
  const identity = { subjectId: SUBJECT, sourceId: SOURCE, workspaceId: WORKSPACE, chatId: CHAT };
  const [firstResult, secondResult] = await Promise.allSettled([
    saveOutlineCurriculumFromHistory(client, history, identity, staleState),
    saveOutlineCurriculumFromHistory(client, history, identity, staleState),
  ]);
  assert.equal(firstResult.status, 'rejected');
  assert.equal(secondResult.status, 'rejected');
  assert.ok(isOutlineRevisionConflictError(firstResult.reason));
  assert.equal(
    domainSyncCalls,
    2,
    'concurrent identical saves must share one in-flight operation and stop after one conflict retry',
  );
  assert.equal(
    outlineCurriculumStateSignature(staleState),
    outlineCurriculumStateSignature(structuredClone(staleState)),
  );
});

test('findOutlineReport does not false-match unrelated Phase 6 array reports and supports includeRejected and base proposal lookup', () => {
  const outlineA = [{ id: 'unit-1', index_id: 1, unit: 'Forces and Motion', chapters: [] }];
  const outlineB = [{ id: 'unit-2', index_id: 1, unit: 'Electricity', chapters: [] }];
  const state = {
    domains: [],
    units: [],
    workflows: [],
    reports: [
      {
        id: 'report-p6-a',
        phase: 6,
        report_kind: 'phase_6',
        report_revision: 1,
        proposal_id: 'proposal-a',
        report: outlineA,
        status: 'awaiting_review',
      },
      {
        id: 'report-p6-rejected',
        phase: 6,
        report_kind: 'phase_6',
        report_revision: 2,
        proposal_id: 'proposal-declined:rebase:rev1',
        report: outlineB,
        status: 'rejected',
      },
    ],
  };

  assert.equal(
    findOutlineReport(state, {
      phase: 6,
      proposalId: 'proposal-b',
      report: outlineB,
    }),
    null,
    'mismatched Phase 6 array reports must not match via empty unitTitle fallback',
  );
  assert.equal(
    findOutlineReport(state, {
      phase: 6,
      proposalId: 'proposal-declined',
      report: outlineB,
      includeRejected: true,
    })?.id,
    'report-p6-rejected',
  );
});

test('saveOutlineCurriculumFromHistory does not recreate declined or approved Phase 6 reports and honors requirePhase6Report', async () => {
  const compiledOutline = [{ id: 'unit-1', index_id: 1, unit: 'Forces and Motion', chapters: [] }];
  const baseState = {
    domains: [
      {
        id: DOMAIN_ROW,
        subject_id: SUBJECT,
        source_id: SOURCE,
        domain_key: domain.id,
        title: domain.title,
        order_index: 0,
        domain_report: domain,
        proposed_unit_map: [],
        status: 'completed',
        revision: 1,
        archived_at: null,
      },
    ],
    units: [
      {
        id: UNIT_ROW,
        domain_id: DOMAIN_ROW,
        unit_key: unit.unitId,
        title: unit.unitTitle,
        order_index: 0,
        unit_report: unit,
        chapter_map: unit.chapters,
        status: 'completed',
        revision: 1,
        archived_at: null,
      },
    ],
    workflows: [
      {
        id: WORKFLOW_ROW,
        unit_id: UNIT_ROW,
        active_phase: 6,
        workflow_status: 'running',
        phase_3: { status: 'completed' },
        phase_4: { status: 'completed' },
        phase_5: { status: 'completed' },
        phase_6: { status: 'rejected', proposalId: 'proposal-p6-1' },
        revision: 1,
      },
    ],
    reports: [
      {
        id: 'report-p5',
        subject_id: SUBJECT,
        source_id: SOURCE,
        domain_id: null,
        unit_id: null,
        workflow_id: WORKFLOW_ROW,
        phase: 5,
        report_kind: 'phase_5',
        report_revision: 1,
        report: { unitId: unit.unitId, unitTitle: unit.unitTitle, chapters: [] },
        report_hash: '5'.repeat(32),
        status: 'approved',
      },
      {
        id: 'report-p6-rejected',
        subject_id: SUBJECT,
        source_id: SOURCE,
        domain_id: null,
        unit_id: null,
        workflow_id: WORKFLOW_ROW,
        phase: 6,
        report_kind: 'phase_6',
        report_revision: 1,
        proposal_id: 'proposal-p6-1',
        report: compiledOutline,
        report_hash: '6'.repeat(32),
        status: 'rejected',
      },
    ],
  };

  const phase6CreateCalls = [];
  const client = {
    rpc: async (name, args) => {
      if (name === 'aura_outline_report_create' && args.p_phase === 6) {
        phase6CreateCalls.push(args);
        return {
          data: null,
          error: { message: 'Outline report content has the wrong JSON shape for its phase.' },
        };
      }
      if (name === 'aura_outline_workflows_sync_v2') {
        return {
          data: args.p_rows.map(row => ({ ...row, id: WORKFLOW_ROW, revision: (row.revision ?? 1) + 1 })),
          error: null,
        };
      }
      return { data: [], error: null };
    },
  };

  // 1. Declined Phase 6 card in history must NOT trigger aura_outline_report_create
  await saveOutlineCurriculumFromHistory(
    client,
    [
      {
        role: 'assistant',
        proposalStatus: 'declined',
        generatedResult: {
          proposalId: 'proposal-p6-1',
          status: 'declined',
          outlineWorkflow: { unitId: unit.unitId, unitTitle: unit.unitTitle },
          snapshot: { proposalId: 'proposal-p6-1', after: compiledOutline },
        },
      },
    ],
    { subjectId: SUBJECT, sourceId: SOURCE, workspaceId: WORKSPACE, chatId: CHAT },
    baseState,
  );
  assert.equal(phase6CreateCalls.length, 0, 'declined Phase 6 card must not recreate report');

  // 2. Pending Phase 6 card in background save (requirePhase6Report omitted/false) logs warning instead of throwing
  const pendingHistory = [
    {
      role: 'assistant',
      proposalStatus: 'pending',
      generatedResult: {
        proposalId: 'proposal-p6-2',
        status: 'pending',
        outlineWorkflow: { unitId: unit.unitId, unitTitle: unit.unitTitle },
        snapshot: { proposalId: 'proposal-p6-2:rebase:rev2', after: compiledOutline },
      },
    },
  ];
  await saveOutlineCurriculumFromHistory(
    client,
    pendingHistory,
    { subjectId: SUBJECT, sourceId: SOURCE, workspaceId: WORKSPACE, chatId: CHAT },
    baseState,
  );
  assert.equal(phase6CreateCalls.length, 1);
  assert.equal(
    phase6CreateCalls[0].p_proposal_id,
    'proposal-p6-2:rebase:rev2',
    'should prefer rebased snapshot.proposalId when creating Phase 6 report',
  );

  // 3. Explicit Phase 6 preparation (requirePhase6Report: true) rethrows RPC error
  await assert.rejects(
    () =>
      saveOutlineCurriculumFromHistory(
        client,
        [
          {
            role: 'assistant',
            proposalStatus: 'pending',
            generatedResult: {
              proposalId: 'proposal-p6-3',
              status: 'pending',
              outlineWorkflow: { unitId: unit.unitId, unitTitle: unit.unitTitle },
              snapshot: { proposalId: 'proposal-p6-3', after: compiledOutline },
            },
          },
        ],
        { subjectId: SUBJECT, sourceId: SOURCE, workspaceId: WORKSPACE, chatId: CHAT },
        baseState,
        { requirePhase6Report: true },
      ),
    /wrong JSON shape/,
  );
});

test('outlineCurriculumRowsToHistory restores Phase 6 snapshot and inferPhase6OutlineWorkflow recovers legacy card workflow', () => {
  const compiledOutline = [{ id: unit.unitId, index_id: 1, unit: unit.unitTitle, chapters: [] }];
  const state = {
    domains: [
      {
        id: DOMAIN_ROW,
        subject_id: SUBJECT,
        source_id: SOURCE,
        domain_key: domain.id,
        title: domain.title,
        order_index: 0,
        domain_report: domain,
        proposed_unit_map: [],
        status: 'completed',
      },
    ],
    units: [
      {
        id: UNIT_ROW,
        domain_id: DOMAIN_ROW,
        unit_key: unit.unitId,
        title: unit.unitTitle,
        order_index: 0,
        unit_report: unit,
        chapter_map: unit.chapters,
        status: 'completed',
      },
    ],
    workflows: [
      {
        id: WORKFLOW_ROW,
        unit_id: UNIT_ROW,
        active_phase: 6,
        workflow_status: 'running',
        phase_3: { status: 'completed' },
        phase_4: { status: 'completed' },
        phase_5: { status: 'completed' },
        phase_6: { status: 'awaiting_review', proposalId: 'legacy-proposal-1' },
      },
    ],
    reports: [
      {
        id: 'report-p5',
        phase: 5,
        report_kind: 'phase_5',
        report_revision: 1,
        workflow_id: WORKFLOW_ROW,
        report: { unitId: unit.unitId, unitTitle: unit.unitTitle, chapters: [] },
        status: 'approved',
      },
      {
        id: 'report-p6',
        phase: 6,
        report_kind: 'phase_6',
        report_revision: 1,
        workflow_id: WORKFLOW_ROW,
        proposal_id: 'legacy-proposal-1',
        report: compiledOutline,
        status: 'awaiting_review',
      },
    ],
  };

  const history = outlineCurriculumRowsToHistory(state);
  const restoredPhase6 = history.find(entry => entry.generatedResult?.outlineWorkflow);
  assert.ok(restoredPhase6);
  assert.equal(restoredPhase6.generatedResult.proposalId, 'legacy-proposal-1');
  assert.deepEqual(restoredPhase6.generatedResult.snapshot?.after, compiledOutline);

  const inferredFromPhase5 = inferPhase6OutlineWorkflow(
    { ...state, reports: state.reports.filter(r => r.phase !== 6) },
    {
      proposalId: 'untracked-legacy-card:rebase:123',
      cardProposalId: 'untracked-legacy-card',
      afterOutline: compiledOutline,
    },
  );
  assert.deepEqual(inferredFromPhase5, {
    workflowKey: 'domain-1::unit-1',
    unitId: unit.unitId,
    unitTitle: unit.unitTitle,
  });
});

test('multi-domain Phase 2-5 reports that reuse domainId "domain-1" and unitId "unit-1" stay isolated per Domain and never overwrite Domain 1', async () => {
  const dom1 = {
    ...domain,
    id: 'domain-1',
    title: "L'Identité",
  };
  const dom2 = {
    ...domain,
    id: 'domain-2',
    title: 'Parler de sa maison',
  };
  const unit1 = {
    ...unit,
    domainId: 'domain-1',
    domainTitle: "L'Identité",
    unitId: 'unit-1',
    unitTitle: "L'Identité",
  };
  // AI copied domainId: "domain-1" and unitId: "unit-1" from the prompt example onto Domain 2:
  const unit2 = {
    ...unit,
    domainId: 'domain-1',
    domainTitle: 'Parler de sa maison',
    unitId: 'unit-1',
    unitTitle: 'Parler de sa maison',
    chapters: [{ id: 'ch-maison', chapter: 'Les pièces de la maison', rationale: 'Required.' }],
  };
  const p3Unit1 = { ...phase3, unitId: 'unit-1', unitTitle: "L'Identité" };
  const p3Unit2 = {
    ...phase3,
    unitId: 'unit-1',
    unitTitle: 'Parler de sa maison',
    chapters: [{ ...phase3.chapters[0], id: 'ch-maison', chapter: 'Les pièces de la maison' }],
  };

  let nextId = 1;
  const rows = { domains: [], units: [], workflows: [], reports: [] };
  const client = {
    async rpc(name, args) {
      if (name === 'aura_outline_domains_sync') {
        const saved = args.p_rows.map((r, i) => ({
          ...r,
          id: r.id ?? `dom-row-${i + 1}`,
          revision: (r.revision ?? 0) + 1,
        }));
        for (const s of saved) {
          const idx = rows.domains.findIndex(d => d.id === s.id);
          if (idx >= 0) rows.domains[idx] = s;
          else rows.domains.push(s);
        }
        return { data: saved, error: null };
      }
      if (name === 'aura_outline_units_sync') {
        const saved = args.p_rows.map(r => {
          const existing = rows.units.find(
            u => u.id === r.id || (u.domain_id === r.domain_id && u.unit_key === r.unit_key),
          );
          const item = {
            ...r,
            id: existing?.id ?? r.id ?? `unit-row-${nextId++}`,
            revision: (r.revision ?? existing?.revision ?? 0) + 1,
          };
          const idx = rows.units.findIndex(u => u.id === item.id);
          if (idx >= 0) rows.units[idx] = item;
          else rows.units.push(item);
          return item;
        });
        return { data: saved, error: null };
      }
      if (name === 'aura_outline_workflows_sync_v2') {
        const saved = args.p_rows.map(r => {
          const existing = rows.workflows.find(w => w.id === r.id || w.unit_id === r.unit_id);
          const item = {
            ...r,
            id: existing?.id ?? r.id ?? `wf-row-${nextId++}`,
            revision: (r.revision ?? existing?.revision ?? 0) + 1,
          };
          const idx = rows.workflows.findIndex(w => w.id === item.id);
          if (idx >= 0) rows.workflows[idx] = item;
          else rows.workflows.push(item);
          return item;
        });
        return { data: saved, error: null };
      }
      if (name === 'aura_outline_report_create') {
        const reportRow = {
          id: `rep-row-${nextId++}`,
          subject_id: SUBJECT,
          source_id: SOURCE,
          domain_id: args.p_owner_type === 'domain' ? args.p_owner_id : null,
          unit_id: args.p_owner_type === 'unit' ? args.p_owner_id : null,
          workflow_id: args.p_owner_type === 'workflow' ? args.p_owner_id : null,
          phase: args.p_phase,
          report_kind:
            args.p_phase === 1 ? 'domain' : args.p_phase === 2 ? 'unit' : `phase_${args.p_phase}`,
          report_revision: nextId,
          report: args.p_report,
          report_hash: `hash-${nextId}`,
          status: 'approved',
          parent_report_id: args.p_parent_report_id ?? null,
          proposal_id: args.p_proposal_id ?? null,
        };
        rows.reports.push(reportRow);
        return { data: reportRow, error: null };
      }
      return { data: [], error: null };
    },
  };

  const history = [
    { role: 'assistant', text: 'P1', phase1Domains: [dom1, dom2] },
    { role: 'assistant', text: 'P2 D1', phase2bReport: unit1, phase2Units: [unit1] },
    { role: 'assistant', text: 'P3 D1', phase3Report: p3Unit1 },
    { role: 'assistant', text: 'P2 D2', phase2bReport: unit2, phase2Units: [unit2] },
    { role: 'assistant', text: 'P3 D2', phase3Report: p3Unit2 },
  ];

  const synced = await saveOutlineCurriculumFromHistory(
    client,
    history,
    { subjectId: SUBJECT, sourceId: SOURCE, workspaceId: WORKSPACE, chatId: CHAT },
    {
      domains: [
        { id: 'dom-row-1', subject_id: SUBJECT, source_id: SOURCE, domain_key: 'domain-1', title: "L'Identité", order_index: 0, domain_report: dom1, proposed_unit_map: [], status: 'completed', revision: 1 },
        { id: 'dom-row-2', subject_id: SUBJECT, source_id: SOURCE, domain_key: 'domain-2', title: 'Parler de sa maison', order_index: 1, domain_report: dom2, proposed_unit_map: [], status: 'completed', revision: 1 },
      ],
      units: [
        { id: 'unit-row-1', domain_id: 'dom-row-1', unit_key: 'unit-1', title: "L'Identité", order_index: 0, unit_report: unit1, chapter_map: unit1.chapters, status: 'completed', revision: 1 },
        { id: 'unit-row-2', domain_id: 'dom-row-2', unit_key: 'unit-1', title: 'Parler de sa maison', order_index: 0, unit_report: unit2, chapter_map: unit2.chapters, status: 'completed', revision: 1 },
      ],
      workflows: [],
      reports: [
        { id: 'r-d1', phase: 1, report_kind: 'domain', report_revision: 1, domain_id: 'dom-row-1', unit_id: null, workflow_id: null, report: dom1, status: 'approved' },
        { id: 'r-d2', phase: 1, report_kind: 'domain', report_revision: 1, domain_id: 'dom-row-2', unit_id: null, workflow_id: null, report: dom2, status: 'approved' },
        { id: 'r-u1', phase: 2, report_kind: 'unit', report_revision: 1, domain_id: null, unit_id: 'unit-row-1', workflow_id: null, report: unit1, status: 'approved' },
        { id: 'r-u2', phase: 2, report_kind: 'unit', report_revision: 2, domain_id: null, unit_id: 'unit-row-2', workflow_id: null, report: unit2, status: 'awaiting_review' },
      ],
    },
  );

  assert.equal(synced.units.length, 2, 'both Domain 1 and Domain 2 units are preserved');
  const wf1 = synced.workflows.find(w => w.unit_id === 'unit-row-1');
  const wf2 = synced.workflows.find(w => w.unit_id === 'unit-row-2');
  assert.equal(wf1?.phase_3?.report?.unitTitle, "L'Identité", 'Domain 1 workflow keeps Domain 1 Phase 3 report');
  assert.equal(wf2?.phase_3?.report?.unitTitle, 'Parler de sa maison', 'Domain 2 workflow gets Domain 2 Phase 3 report');

  // findOutlineReport for Domain 2 Phase 2 unit report must return r-u2 (awaiting_review), NEVER r-u1 (approved)!
  const matchedUnit2Report = findOutlineReport(synced, { phase: 2, report: unit2 });
  assert.equal(matchedUnit2Report?.id, 'r-u2');
  assert.equal(matchedUnit2Report?.status, 'awaiting_review');
});

test('approving a Phase 6 compilation marks that specific domain/unit card as Done (completed) in Phase 6 Schema Compilation', async () => {
  const dom1 = { ...domain, id: 'domain-1', title: "L'Identité" };
  const dom2 = { ...domain, id: 'domain-2', title: 'Parler de sa maison' };
  const unit1 = { ...unit, domainId: 'domain-1', domainTitle: "L'Identité", unitId: 'unit-1', unitTitle: "L'Identité" };
  const unit2 = {
    ...unit,
    domainId: 'domain-2',
    domainTitle: 'Parler de sa maison',
    unitId: 'unit-1',
    unitTitle: 'Parler de sa maison',
  };
  const p5Unit1 = {
    unitId: 'unit-1',
    unitTitle: "L'Identité",
    chapters: [{ id: 'ch-1', chapter: 'Se présenter', topics: [{ id: 'tp-1', title: 'Dire son nom', segments: [{ id: 's-1', title: 'Saluer', content: 'Bonjour.', comment: 'Say hello.' }] }] }],
  };
  const p5Unit2 = {
    unitId: 'unit-1',
    unitTitle: 'Parler de sa maison',
    chapters: [{ id: 'ch-2', chapter: 'Les pièces', topics: [{ id: 'tp-2', title: 'Le salon', segments: [{ id: 's-2', title: 'Décrire', content: 'Voici le salon.', comment: 'Describe room.' }] }] }],
  };

  const baseOverview = {
    activePhase: 6,
    totalUnfinishedCards: 1,
    phases: [
      {
        phase: 1,
        label: 'Phase 1: Domain Alignment',
        shortLabel: 'P1',
        status: 'in_progress',
        totalCount: 2,
        completedCount: 1,
        unfinishedCount: 1,
        cards: [
          { id: 'p1-domain-1', phase: 1, title: "L'Identité", subtitle: '', status: 'completed', domainReport: dom1 },
          { id: 'p1-domain-2', phase: 1, title: 'Parler de sa maison', subtitle: '', status: 'in_progress', domainReport: dom2 },
        ],
      },
      {
        phase: 6,
        label: 'Phase 6: Schema Compilation',
        shortLabel: 'P6',
        status: 'in_progress',
        totalCount: 2,
        completedCount: 1,
        unfinishedCount: 1,
        cards: [
          {
            id: 'p6-unit-1',
            phase: 6,
            title: "L'Identité",
            subtitle: 'Compiled into Outline',
            status: 'completed',
            phase2bReport: unit1,
            phase5Report: p5Unit1,
          },
          {
            id: 'p6-unit-2',
            phase: 6,
            title: 'Parler de sa maison',
            subtitle: 'Schema compilation awaiting approval',
            status: 'in_progress',
            phase2bReport: unit2,
            phase5Report: p5Unit2,
          },
        ],
      },
    ],
  };

  // Even if Aura_OutlineReports still has awaiting_review for Unit 1 before post-commit refresh finishes,
  // an approved Phase 6 card ("completed" from approved proposal / saved outline) must stay "completed" ("Done")
  // while Unit 2 remains "in_progress" ("Review"):
  const stateBeforeRefresh = {
    domains: [
      { id: 'dom-row-1', subject_id: SUBJECT, source_id: SOURCE, domain_key: 'domain-1', title: "L'Identité", order_index: 0, domain_report: dom1, proposed_unit_map: [], status: 'completed' },
      { id: 'dom-row-2', subject_id: SUBJECT, source_id: SOURCE, domain_key: 'domain-2', title: 'Parler de sa maison', order_index: 1, domain_report: dom2, proposed_unit_map: [], status: 'completed' },
    ],
    units: [
      { id: 'unit-row-1', domain_id: 'dom-row-1', unit_key: 'unit-1', title: "L'Identité", order_index: 0, unit_report: unit1, chapter_map: unit1.chapters, status: 'completed' },
      { id: 'unit-row-2', domain_id: 'dom-row-2', unit_key: 'unit-1', title: 'Parler de sa maison', order_index: 0, unit_report: unit2, chapter_map: unit2.chapters, status: 'completed' },
    ],
    workflows: [
      { id: 'wf-1', unit_id: 'unit-row-1', active_phase: 6, phase_3: { status: 'completed' }, phase_4: { status: 'completed' }, phase_5: { status: 'completed' }, phase_6: { status: 'awaiting_review', proposalId: 'prop-1' } },
      { id: 'wf-2', unit_id: 'unit-row-2', active_phase: 6, phase_3: { status: 'completed' }, phase_4: { status: 'completed' }, phase_5: { status: 'completed' }, phase_6: { status: 'awaiting_review', proposalId: 'prop-2' } },
    ],
    reports: [
      { id: 'r6-1', phase: 6, report_kind: 'phase_6', report_revision: 1, workflow_id: 'wf-1', proposal_id: 'prop-1', status: 'awaiting_review', report: [] },
      { id: 'r6-2', phase: 6, report_kind: 'phase_6', report_revision: 1, workflow_id: 'wf-2', proposal_id: 'prop-2', status: 'awaiting_review', report: [] },
    ],
  };

  const projected = applyOutlineCurriculumStatusToOverview(baseOverview, stateBeforeRefresh);
  const phase6Group = projected.phases.find(g => g.phase === 6);
  assert.equal(phase6Group.cards[0].title, "L'Identité");
  assert.equal(phase6Group.cards[0].status, 'completed', 'approved Unit 1 stays Done (completed)');
  assert.equal(phase6Group.cards[0].subtitle, 'Compiled into Outline');
  assert.equal(phase6Group.cards[1].title, 'Parler de sa maison');
  assert.equal(phase6Group.cards[1].status, 'in_progress', 'unapproved Unit 2 stays in_progress (Review)');

  // Now Unit 2 is approved in state: its Phase 6 card becomes "completed" ("Done") with subtitle "Compiled into Outline"
  const stateAfterUnit2Approved = {
    ...stateBeforeRefresh,
    workflows: [
      stateBeforeRefresh.workflows[0],
      { ...stateBeforeRefresh.workflows[1], workflow_status: 'completed', phase_6: { status: 'completed', proposalId: 'prop-2' } },
    ],
    reports: [
      { ...stateBeforeRefresh.reports[0], status: 'approved' },
      { ...stateBeforeRefresh.reports[1], status: 'approved' },
    ],
  };
  const projectedAfter = applyOutlineCurriculumStatusToOverview(baseOverview, stateAfterUnit2Approved);
  const phase6GroupAfter = projectedAfter.phases.find(g => g.phase === 6);
  assert.equal(phase6GroupAfter.cards[1].status, 'completed', 'approved Unit 2 becomes Done (completed)');
  assert.equal(phase6GroupAfter.cards[1].subtitle, 'Compiled into Outline');
  assert.equal(phase6GroupAfter.completedCount, 2);
  assert.equal(phase6GroupAfter.unfinishedCount, 0);
});

test('Phase 6 preparation backfills completed Phases 1-5 into public.Aura_OutlineReports when the table was created after Phases 1-5 completed', async () => {
  const dom2 = { ...domain, id: 'domain-2', title: 'Parler de sa maison' };
  const unit2 = { ...unit, domainId: 'domain-2', domainTitle: 'Parler de sa maison', unitId: 'unit-1', unitTitle: 'Parler de sa maison' };
  const p3 = { unitId: 'unit-1', unitTitle: 'Parler de sa maison', chapters: [] };
  const p4 = { unitId: 'unit-1', unitTitle: 'Parler de sa maison', chapters: [{ chapterId: 'c1', chapterTitle: 'Ch 1', topics: [] }], progress: { status: 'completed', completedChapters: 1, totalChapters: 1 } };
  const p5 = { unitId: 'unit-1', unitTitle: 'Parler de sa maison', chapters: [{ chapterId: 'c1', chapterTitle: 'Ch 1', topics: [] }], progress: { status: 'completed', completedChapters: 1, totalChapters: 1 } };
  const compiledOutline = [
    { id: 'unit-1', index_id: 1, unit: "L'Identité", chapters: [] },
    { id: 'unit_1', index_id: 2, unit: 'Parler de sa maison', chapters: [] },
  ];

  const createdReports = [];
  const decidedReports = [];
  const dbReports = new Map();
  const client = {
    async rpc(name, args) {
      if (name === 'aura_outline_report_create') {
        if (args.p_phase > 1) {
          const parent = dbReports.get(args.p_parent_report_id);
          if (!parent || parent.status !== 'approved') {
            return {
              data: null,
              error: { message: 'The immediately preceding report must still be approved.' },
            };
          }
        }
        const id = `report-p${args.p_phase}`;
        const row = {
          id,
          subject_id: SUBJECT,
          source_id: SOURCE,
          domain_id: args.p_owner_type === 'domain' ? args.p_owner_id : null,
          unit_id: args.p_owner_type === 'unit' ? args.p_owner_id : null,
          workflow_id: args.p_owner_type === 'workflow' ? args.p_owner_id : null,
          phase: args.p_phase,
          report_kind:
            args.p_phase === 1
              ? 'domain'
              : args.p_phase === 2
                ? 'unit'
                : `phase_${args.p_phase}`,
          report_revision: 1,
          report: args.p_report,
          report_hash: `${args.p_phase}`.repeat(32),
          status: 'awaiting_review',
          parent_report_id: args.p_parent_report_id ?? null,
          proposal_id: args.p_proposal_id ?? null,
        };
        createdReports.push(row);
        dbReports.set(id, row);
        return { data: row, error: null };
      }
      if (name === 'aura_outline_report_decide') {
        const target = dbReports.get(args.p_report_id);
        if (!target) {
          return {
            data: null,
            error: { message: 'Outline report does not exist or is not accessible.' },
          };
        }
        if (target.phase > 1) {
          const parent = dbReports.get(target.parent_report_id);
          if (!parent || parent.status !== 'approved') {
            return {
              data: null,
              error: { message: 'The report dependency is no longer approved.' },
            };
          }
        }
        target.status = args.p_decision;
        decidedReports.push(args);
        return {
          data: {
            report: { ...target },
            invalidated: 0,
          },
          error: null,
        };
      }
      if (name === 'aura_outline_workflows_sync_v2') {
        const rows = args.p_rows.map(r => ({ ...r, id: r.id ?? 'wf-row-2', revision: (r.revision ?? 1) + 1 }));
        return { data: rows, error: null };
      }
      return { data: args.p_rows ?? [], error: null };
    },
  };

  const loaded = {
    domains: [{
      id: 'dom-row-2',
      subject_id: SUBJECT,
      source_id: SOURCE,
      domain_key: 'domain-2',
      title: 'Parler de sa maison',
      order_index: 1,
      domain_report: dom2,
      proposed_unit_map: [],
      status: 'awaiting_review',
      revision: 1,
    }],
    units: [{
      id: 'unit-row-2',
      domain_id: 'dom-row-2',
      unit_key: 'unit-1',
      title: 'Parler de sa maison',
      order_index: 0,
      unit_report: unit2,
      chapter_map: unit2.chapters,
      status: 'completed',
      revision: 1,
    }],
    workflows: [{
      id: 'wf-row-2',
      unit_id: 'unit-row-2',
      active_phase: 3,
      workflow_status: 'running',
      // Simulate workflow row after Phase 2 decision reset phase_3/4/5 in Postgres
      phase_3: { status: 'ready' },
      phase_4: { status: 'not_started' },
      phase_5: { status: 'awaiting_review', report: p5 },
      phase_6: { status: 'not_started' },
      revision: 1,
    }],
    reports: [
      // Simulate stale in-memory fallback report that must be ignored
      {
        id: 'fallback-p1-dom-row-2',
        phase: 1,
        domain_id: 'dom-row-2',
        status: 'approved',
      },
    ],
  };

  const prepared = await saveOutlineCurriculumFromHistory(
    client,
    [
      {
        role: 'assistant',
        proposalStatus: 'pending',
        generatedResult: {
          proposalId: 'prop-maison',
          status: 'pending',
          outlineWorkflow: { workflowKey: 'domain-2::unit-1', unitId: 'unit-1', unitTitle: 'Parler de sa maison' },
          snapshot: { proposalId: 'prop-maison', after: compiledOutline },
        },
      },
    ],
    { subjectId: SUBJECT, sourceId: SOURCE, workspaceId: WORKSPACE, chatId: CHAT },
    loaded,
    { requirePhase6Report: true },
  );

  assert.deepEqual(
    createdReports.map(r => r.phase),
    [1, 2, 3, 4, 5, 6],
    'creates Phase 1-5 parent reports in Aura_OutlineReports before creating Phase 6 report',
  );
  assert.equal(decidedReports.length, 5, 'approves backfilled Phase 1-5 reports in Aura_OutlineReports');
  const preparedReport = findOutlineReport(prepared, {
    phase: 6,
    proposalId: 'prop-maison',
    report: compiledOutline,
  });
  assert.equal(preparedReport?.id, 'report-p6');
  assert.equal(preparedReport?.parent_report_id, 'report-p5');
});

test('teacher-crafted Phase 3 topics do not collide with an earlier AI Phase 3 report and remain authoritative in restored history', () => {
  const aiPhase3 = {
    ...phase3,
    chapters: [
      {
        ...phase3.chapters[0],
        topics: [
          { id: 'topic-1-1', title: 'AI Suggested Forces Overview', sourceType: 'textbook' },
          { id: 'topic-1-2', title: 'AI Suggested Motion Types', sourceType: 'textbook' },
        ],
      },
    ],
  };
  const craftedPhase3 = {
    ...phase3,
    chapters: [
      {
        ...phase3.chapters[0],
        topics: [
          { id: 'topic-1-1', title: 'Contact vs Non-Contact Forces in Daily Life', sourceType: 'textbook' },
          { id: 'topic-1-2', title: 'Net Force and Equilibrium on Objects', sourceType: 'textbook' },
        ],
      },
    ],
  };

  const stateWithOnlyAiDraft = {
    domains: [{ id: DOMAIN_ROW, subject_id: SUBJECT, source_id: SOURCE, domain_key: domain.id, title: domain.title, order_index: 0, domain_report: domain, proposed_unit_map: [], status: 'completed' }],
    units: [{ id: UNIT_ROW, domain_id: DOMAIN_ROW, unit_key: unit.unitId, title: unit.unitTitle, order_index: 0, unit_report: unit, chapter_map: unit.chapters, status: 'completed' }],
    workflows: [{
      id: WORKFLOW_ROW,
      unit_id: UNIT_ROW,
      active_phase: 3,
      phase_3: { status: 'awaiting_review', report: aiPhase3 },
      phase_4: { status: 'not_started' },
      phase_5: { status: 'not_started' },
      phase_6: { status: 'not_started' },
    }],
    reports: [
      { id: 'r3-ai', phase: 3, report_kind: 'phase_3', report_revision: 1, workflow_id: WORKFLOW_ROW, report: aiPhase3, status: 'awaiting_review' },
    ],
  };

  assert.equal(
    findOutlineReport(stateWithOnlyAiDraft, { phase: 3, report: craftedPhase3 }),
    null,
    'crafted Phase 3 topics must not match an older AI Phase 3 report merely by unitId',
  );

  const stateAfterCraftedApproved = {
    ...stateWithOnlyAiDraft,
    workflows: [{
      ...stateWithOnlyAiDraft.workflows[0],
      active_phase: 4,
      // Even if workflow.phase_3.report was stale, approved Aura_OutlineReports row wins:
      phase_3: { status: 'completed', report: aiPhase3 },
    }],
    reports: [
      { id: 'r3-ai', phase: 3, report_kind: 'phase_3', report_revision: 1, workflow_id: WORKFLOW_ROW, report: aiPhase3, status: 'superseded' },
      { id: 'r3-crafted', phase: 3, report_kind: 'phase_3', report_revision: 2, workflow_id: WORKFLOW_ROW, report: craftedPhase3, status: 'approved' },
    ],
  };

  const history = outlineCurriculumRowsToHistory(stateAfterCraftedApproved);
  const restoredP3 = history.find(entry => entry.phase3Report)?.phase3Report;
  assert.deepEqual(
    restoredP3?.chapters[0].topics.map(t => t.title),
    ['Contact vs Non-Contact Forces in Daily Life', 'Net Force and Equilibrium on Objects'],
  );
});
