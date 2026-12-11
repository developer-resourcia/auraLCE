# Reviewed approval persistence

`01_atomic_approval.sql` is the deployment migration. Successful execution must be followed by the read-only verification and staging behavior checks below.

Prerequisites: existing Aura tables with UUID IDs and JSONB content columns, RLS on every target, the `teacher_owns_subject(uuid)` helper, and the hardened `Aura_Versions` history table/policies. Run first in a staging database. The migration is transactional and intended to run once.

After applying the migration, run `02_verify_read_only.sql` and inspect every check. `DEPLOYMENT_STRUCTURE_VERIFIED` confirms catalog structure and permissions only, not runtime transaction behavior. Do not rerun the creation migration to verify deployment.

The RPCs run as the signed-in caller, not a service-role account. Subject ownership is resolved from the target's database relationships, never from the AI report. Anonymous access is denied. Existing RLS still applies.

| Stage | Target row | Writable column |
| --- | --- | --- |
| Resource | Aura_Resources | content |
| Practice | Aura_Practice | questions |
| Quiz | Aura_QuizBank | questions |
| Present | Aura_Segments | presentation |
| Lesson | Aura_Lessons | contents |
| Outline | Aura_Source | final_structure |

`aura_review_read` captures a whole-row revision token and the content. Capture this before generation. Pass the target UUID and revision into the review proposal. The browser normalizes that baseline with the stage's existing helpers.

`aura_review_commit` locks the target, compares the captured revision, saves its previous content in History, updates only the allowed column, and records an approval receipt in one transaction. Any error rolls back the complete transaction. Database triggers may propagate Outline updates; verify those in staging. Receipts prevent reusing a proposal for another target or payload. Repeated commits acknowledge only an identical payload that is still stored.

`aura_review_status` allows an approval with a lost network acknowledgement to be recovered without writing twice. It verifies the caller's receipt, proposal identity, target, captured revision, and currently stored payload.

The browser's `createEngineReviewSession` keeps proposals separate from normal drafts. Receive and Decline never write. Approval revalidates output, checks the baseline and revision, and refuses pending edits. The Engine hook starts with an explicitly isolated demo; no AI receiver has been connected. Future orchestration should call its `receive` method with a proposal built from the trusted captured baseline, then switch to Review. Never copy a proposal into CollectionPanel or Outline draft setters, which autosave.

This migration does not implement server-side Zod validation, an AI endpoint, or changes to existing generation functions. Those remain separate work.

Before enabling real proposals, verify in staging: anonymous denial, another teacher's target denial, archived target denial, concurrent normal edits rejecting approval, failed history inserts rolling back updates, repeat approvals producing one history step, acknowledgement-loss recovery, and undo restoring the captured content. Repeat those checks for all six target tables.

## Isolated database regression tests

`tests/engineReviewDatabase.test.mjs` executes the actual approval migration, deployment verification query, and existing history/undo migrations in disposable PostgreSQL through PGlite. It uses synthetic users, ownership policies, and target rows from `tests/fixtures/engineReviewDb.sql`; it never connects to Supabase or uses real content.

Install the test runner outside the project and run:

```sh
npm install --prefix /tmp/aura-review-db --no-audit --no-fund @electric-sql/pglite
AURA_REVIEW_PGLITE_MODULE=/tmp/aura-review-db/node_modules/@electric-sql/pglite/dist/index.js node --test tests/*.test.mjs
```

Without the environment variable, the database test is explicitly skipped. Other regression tests continue to run normally. These tests cover all six stage mappings, real undo, stale revisions, duplicate requests, retry receipts, unauthorized users, archived targets, metadata preservation, and transactional rollback when history, content, receipts, or rewrite triggers fail. PGlite uses one PostgreSQL backend, so competing-request tests exercise serialization and revision checks, not independent network connections contending for row locks. The deployed project's actual policies and Outline propagation triggers still require staging verification.
