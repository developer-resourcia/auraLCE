-- ════════════════════════════════════════════════════════════════════════════
-- Engine user files — 03_engine_files_table.sql   (run once; safe to re-run)
-- Dedicated table public."Aura_EngineFiles" storing user-saved Engine reference
-- files uploaded to Cloudflare R2 (Engine/ChatFiles/<user_id>/...).
--
-- Decoupled from public."Aura_EngineChats" so deleting a chat thread or message
-- never deletes or orphans a file saved for future reuse.
--
--   • id           — unique UUID of the saved file record
--   • user_id      — authenticated owner (auth.uid())
--   • name         — original filename (e.g. "Grade8_Curriculum.pdf")
--   • ext          — normalized lowercase extension ('pdf','docx','txt','md','json','csv')
--   • mime_type    — MIME type of the uploaded file
--   • size_bytes   — file size in bytes
--   • char_count   — extracted text character count (optional metadata)
--   • storage_url  — public Cloudflare R2 URL
--   • created_at   — upload timestamp
--   • updated_at   — last update timestamp
-- ════════════════════════════════════════════════════════════════════════════
begin;

create table if not exists public."Aura_EngineFiles" (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name         text not null,
  ext          text not null default '',
  mime_type    text not null default 'application/octet-stream',
  size_bytes   bigint check (size_bytes is null or size_bytes >= 0),
  char_count   integer check (char_count is null or char_count >= 0),
  storage_url  text not null check (length(trim(storage_url)) > 0),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  constraint aura_engine_files_user_url_unique unique (user_id, storage_url)
);

create index if not exists aura_engine_files_user_created_idx
  on public."Aura_EngineFiles" (user_id, created_at desc);

create or replace function public.aura_engine_files_touch_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists aura_engine_files_touch_updated_at on public."Aura_EngineFiles";
create trigger aura_engine_files_touch_updated_at
  before update on public."Aura_EngineFiles"
  for each row execute function public.aura_engine_files_touch_updated_at();

alter table public."Aura_EngineFiles" enable row level security;

drop policy if exists "aura_engine_files_user_all" on public."Aura_EngineFiles";
create policy "aura_engine_files_user_all" on public."Aura_EngineFiles"
  for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

revoke all on public."Aura_EngineFiles" from anon;
grant select, insert, update, delete on public."Aura_EngineFiles" to authenticated;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1
       from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public'
         and tablename = 'Aura_EngineFiles'
     ) then
    alter publication supabase_realtime add table public."Aura_EngineFiles";
  end if;
end;
$$;

commit;

-- Verification query (optional):
-- select column_name, data_type, is_nullable, column_default
-- from information_schema.columns
-- where table_schema = 'public' and table_name = 'Aura_EngineFiles'
-- order by ordinal_position;
