-- =============================================================================
-- Bibliography Pipeline — authoritative schema, RLS & storage
-- Run once in the Supabase SQL Editor. Idempotent where possible.
--
-- Model:
--   Aura_Source        — a collection / instance (one per teacher-named source).
--                        Owns the authored curriculum structure (final_structure).
--   Aura_Bibliography  — one row PER uploaded FILE, linked via source_id.
--                        Holds per-file metadata (auto-filled by AI), the parsed
--                        markdown path, heading_index and parse status.
--
-- Storage path convention: bibliography/{source_id}/{file_id}/{filename}
--                          parsed markdown: bibliography/{source_id}/{file_id}/parsed.md
-- =============================================================================

-- ─── 1. PARENT: Aura_Source ────────────────────────────────────────────────
create table if not exists public."Aura_Source" (
  id              uuid not null default gen_random_uuid(),
  subject_id      uuid not null,
  created_by      uuid not null,
  name            text not null,
  final_structure jsonb null,
  created_at      timestamp with time zone not null default now(),
  updated_at      timestamp with time zone not null default now(),
  constraint "Aura_Source_pkey" primary key (id),
  constraint "Aura_Source_subject_id_fkey"
    foreign key (subject_id) references "Aura_Subjects" (id) on delete cascade,
  constraint "Aura_Source_created_by_fkey"
    foreign key (created_by) references auth.users (id) on delete cascade
);

create index if not exists "Aura_Source_subject_id_idx" on public."Aura_Source" (subject_id);
create index if not exists "Aura_Source_created_by_idx" on public."Aura_Source" (created_by);

-- ─── 2. CHILD: Aura_Bibliography (one row per file) ────────────────────────
-- The base table is assumed to exist; this ensures the pipeline columns + link.
alter table public."Aura_Bibliography"
  add column if not exists source_id             uuid,
  add column if not exists file_storage_path     text null,
  add column if not exists markdown_storage_path text null,
  add column if not exists heading_index         jsonb null,
  add column if not exists parse_status          text not null default 'pending',
  add column if not exists parse_error           text null,
  add column if not exists parse_job_id          text null,
  add column if not exists comments              jsonb null;

-- Title is auto-extracted by AI, so it may be empty until parsing fills it.
alter table public."Aura_Bibliography" alter column title drop not null;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'Aura_Bibliography_source_id_fkey') then
    alter table public."Aura_Bibliography"
      add constraint "Aura_Bibliography_source_id_fkey"
      foreign key (source_id) references "Aura_Source" (id) on delete cascade;
  end if;
end $$;

alter table public."Aura_Bibliography" drop constraint if exists bib_parse_status_check;
alter table public."Aura_Bibliography"
  add constraint bib_parse_status_check check (
    parse_status = any(array['pending','uploading','parsing','parsed','generating','done','error'])
  );

create index if not exists "Aura_Bibliography_source_id_idx" on public."Aura_Bibliography" (source_id);

-- ─── 3. RLS helper: resolve a file's subject through its parent source ──────
create or replace function source_subject_id(p_source_id uuid)
returns uuid
language sql stable security definer
set search_path = public
set row_security = off
as $$ select subject_id from "Aura_Source" where id = p_source_id; $$;

-- ─── 4. RLS: Aura_Source ───────────────────────────────────────────────────
alter table public."Aura_Source" enable row level security;
drop policy if exists "aura_source_teacher_all"   on public."Aura_Source";
drop policy if exists "aura_source_student_select" on public."Aura_Source";

create policy "aura_source_teacher_all"
  on public."Aura_Source" for all
  using      (teacher_owns_subject(subject_id))
  with check (teacher_owns_subject(subject_id));

create policy "aura_source_student_select"
  on public."Aura_Source" for select
  using (student_enrolled_in_subject(subject_id));

-- ─── 5. RLS: Aura_Bibliography (via parent source) ─────────────────────────
alter table public."Aura_Bibliography" enable row level security;
drop policy if exists "aura_bibliography_teacher_all"   on public."Aura_Bibliography";
drop policy if exists "aura_bibliography_student_select" on public."Aura_Bibliography";

create policy "aura_bibliography_teacher_all"
  on public."Aura_Bibliography" for all
  using      (teacher_owns_subject(source_subject_id(source_id)))
  with check (teacher_owns_subject(source_subject_id(source_id)));

create policy "aura_bibliography_student_select"
  on public."Aura_Bibliography" for select
  using (student_enrolled_in_subject(source_subject_id(source_id)));

-- ─── 6. Storage bucket + policy ────────────────────────────────────────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'bibliography', 'bibliography', false,
  52428800, -- 50 MB
  array['application/pdf','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/msword','text/plain']
)
on conflict (id) do nothing;

drop policy if exists "bibliography_auth_all" on storage.objects;
create policy "bibliography_auth_all"
  on storage.objects for all
  using      (bucket_id = 'bibliography' and auth.role() = 'authenticated')
  with check (bucket_id = 'bibliography' and auth.role() = 'authenticated');
