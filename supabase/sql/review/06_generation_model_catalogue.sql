begin;

create table public."Aura_GenerationModels" (
  model_id text primary key check (model_id ~ '^gemini-[a-z0-9][a-z0-9.-]{0,99}$'),
  label text not null check (length(label) between 1 and 100),
  provider text not null default 'google-vertex' check (provider = 'google-vertex'),
  location text not null check (location ~ '^(global|[a-z]+-[a-z]+[0-9])$'),
  max_output_tokens integer not null default 32768 check (max_output_tokens between 1024 and 65536),
  timeout_ms integer not null default 120000 check (timeout_ms between 10000 and 120000),
  enabled boolean not null default true
);
insert into public."Aura_GenerationModels" (model_id, label, location) values
  ('gemini-2.5-flash', 'Gemini 2.5 Flash', 'us-central1'),
  ('gemini-3.1-pro-preview', 'Gemini 3.1 Pro', 'global');
alter table public."Aura_GenerationModels" enable row level security;
revoke all on public."Aura_GenerationModels" from public, anon, authenticated;

create function public.aura_generation_models()
returns jsonb language plpgsql security definer set search_path = pg_catalog, public as $$
begin
  if auth.uid() is null then raise exception 'Sign in required'; end if;
  return (select coalesce(jsonb_agg(to_jsonb(model) order by label, model_id), '[]'::jsonb)
    from public."Aura_GenerationModels" model where enabled);
end;
$$;
revoke all on function public.aura_generation_models() from public, anon;
grant execute on function public.aura_generation_models() to authenticated;

create or replace function public.aura_generation_finish_model(p_actor uuid, p_request_id uuid, p_status text, p_duration_ms integer, p_usage jsonb, p_model text)
returns void language plpgsql security definer set search_path = pg_catalog, public as $$
declare model_provider text;
begin
  select provider into model_provider from public."Aura_GenerationModels" where model_id = p_model;
  if model_provider is null then raise exception 'Unknown model'; end if;
  perform 1 from public."Aura_GenerationRequests" where actor_id = p_actor and request_id = p_request_id and status in ('running', 'unknown') for update;
  if not found then return; end if;
  perform public.aura_generation_finish(p_actor, p_request_id, p_status, p_duration_ms, p_usage);
  update public."Aura_GenerationRequests" set model = p_model, provider = model_provider
    where actor_id = p_actor and request_id = p_request_id;
end;
$$;
revoke all on function public.aura_generation_finish_model(uuid, uuid, text, integer, jsonb, text) from public, anon, authenticated;
grant execute on function public.aura_generation_finish_model(uuid, uuid, text, integer, jsonb, text) to service_role;

commit;
