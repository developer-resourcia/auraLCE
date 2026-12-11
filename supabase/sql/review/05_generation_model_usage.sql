begin;

alter table public."Aura_GenerationRequests" add column model text, add column provider text;

create function public.aura_generation_finish_model(p_actor uuid, p_request_id uuid, p_status text, p_duration_ms integer, p_usage jsonb, p_model text)
returns void language plpgsql security definer set search_path = pg_catalog, public as $$
begin
  if p_model is null or p_model not in ('gemini-2.5-flash', 'gemini-3.1-pro-preview') then raise exception 'Unsupported model'; end if;
  perform 1 from public."Aura_GenerationRequests" where actor_id = p_actor and request_id = p_request_id and status in ('running', 'unknown') for update;
  if not found then return; end if;
  perform public.aura_generation_finish(p_actor, p_request_id, p_status, p_duration_ms, p_usage);
  update public."Aura_GenerationRequests" set model = p_model, provider = 'google-vertex'
    where actor_id = p_actor and request_id = p_request_id;
end;
$$;
revoke all on function public.aura_generation_finish_model(uuid, uuid, text, integer, jsonb, text) from public, anon, authenticated;
grant execute on function public.aura_generation_finish_model(uuid, uuid, text, integer, jsonb, text) to service_role;

commit;
