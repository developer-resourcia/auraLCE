-- Version history — removes everything 01 created. Nothing else is affected.
begin;
drop trigger if exists aura_versions_stamp on public."Aura_Versions";
drop function if exists public.aura_versions_stamp();
drop trigger if exists aura_versions_prune on public."Aura_Versions";
drop function if exists public.aura_versions_prune();
drop function if exists public.aura_versions_apply(uuid, text, text);
drop table if exists public."Aura_Versions";
commit;
