-- ════════════════════════════════════════════════════════════════════════════
-- Engine chat history — 02_engine_chats_realtime.sql   (run once; safe to re-run)
-- Adds public."Aura_EngineChats" to the supabase_realtime publication so
-- INSERT / UPDATE / DELETE events stream live across tabs and devices.
-- ════════════════════════════════════════════════════════════════════════════
begin;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1
       from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public'
         and tablename = 'Aura_EngineChats'
     ) then
    alter publication supabase_realtime add table public."Aura_EngineChats";
  end if;
end;
$$;

commit;
