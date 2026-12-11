#!/usr/bin/env sh
set -eu

ROOT=$(CDPATH= cd -- "$(dirname "$0")/.." && pwd)
NAME="aura-outline-db-test-$$"

cleanup() {
  docker rm -f "$NAME" >/dev/null 2>&1 || true
}
trap cleanup EXIT INT TERM

docker run --name "$NAME" \
  -e POSTGRES_PASSWORD=postgres \
  -e POSTGRES_DB=aura_outline_test \
  -v "$ROOT:/workspace:ro" \
  -d public.ecr.aws/docker/library/postgres:17-alpine >/dev/null

attempt=0
until docker exec "$NAME" pg_isready -U postgres -d aura_outline_test >/dev/null 2>&1; do
  attempt=$((attempt + 1))
  if [ "$attempt" -ge 30 ]; then
    docker logs "$NAME"
    exit 1
  fi
  sleep 1
done
sleep 2
until docker exec "$NAME" pg_isready -U postgres -d aura_outline_test >/dev/null 2>&1; do
  sleep 1
done

psql() {
  docker exec "$NAME" psql -v ON_ERROR_STOP=1 -U postgres -d aura_outline_test "$@"
}

psql -f /workspace/tests/fixtures/outlineReportsDb.sql
psql -f /workspace/supabase/sql/versions/01_versions_table.sql
psql -c 'grant select, insert, update on public."Aura_Versions" to authenticated'
psql -f /workspace/supabase/sql/review/01_atomic_approval.sql
psql -f /workspace/supabase/sql/outline/02_fresh_curriculum_architecture.sql
psql -f /workspace/supabase/sql/outline/03_outline_reports_and_approvals.sql
psql -f /workspace/supabase/sql/outline/04_phase6_approval_hardening.sql
psql -f /workspace/supabase/sql/outline/05_workflow_stale_revision_noop.sql
psql -f /workspace/supabase/sql/outline/06_phase6_array_reports_and_identity.sql
psql -f /workspace/tests/fixtures/outlineReportsAssertions.sql

printf '%s\n' "Outline database integration tests passed."
