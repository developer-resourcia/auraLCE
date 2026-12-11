begin;

alter table public."Aura_GenerationModels" drop constraint "Aura_GenerationModels_model_id_check";
alter table public."Aura_GenerationModels" drop constraint "Aura_GenerationModels_provider_check";
alter table public."Aura_GenerationModels" drop constraint "Aura_GenerationModels_location_check";
alter table public."Aura_GenerationModels"
  add column capability text not null default 'text' check (capability in ('text', 'speech')),
  add column is_default boolean not null default false,
  add constraint generation_model_id_format check (model_id ~ '^[a-z0-9][a-z0-9.-]{0,119}$'),
  add constraint generation_model_provider check (provider in ('google-vertex', 'anthropic', 'openai')),
  add constraint generation_model_location check (location ~ '^(global|[a-z]+-[a-z]+[0-9])$'),
  add constraint generation_model_capability check (
    (provider = 'google-vertex' and capability = 'text' and model_id like 'gemini-%') or
    (provider = 'anthropic' and capability = 'text' and model_id like 'claude-%') or
    (provider = 'openai' and capability = 'speech'));
create unique index generation_model_default on public."Aura_GenerationModels" (provider, capability) where is_default;
update public."Aura_GenerationModels" set is_default = true where model_id = 'gemini-2.5-flash';
insert into public."Aura_GenerationModels" (model_id,label,provider,location,max_output_tokens,timeout_ms,capability,is_default) values
  ('claude-sonnet-4-6','Claude Sonnet 4.6','anthropic','global',8096,60000,'text',true),
  ('gpt-4o-mini-tts','OpenAI Mini TTS','openai','global',1024,60000,'speech',true);

create or replace function public.aura_generation_models()
returns jsonb language plpgsql security definer set search_path = pg_catalog, public as $$
begin
  if auth.uid() is null then raise exception 'Sign in required'; end if;
  return (select coalesce(jsonb_agg(to_jsonb(model) - 'capability' - 'is_default' order by label, model_id), '[]'::jsonb)
    from public."Aura_GenerationModels" model where enabled and provider = 'google-vertex' and capability = 'text');
end;
$$;

create function public.aura_generation_model(p_provider text, p_capability text, p_model text default null)
returns jsonb language plpgsql security definer set search_path = pg_catalog, public as $$
declare selected jsonb;
begin
  if auth.uid() is null then raise exception 'Sign in required'; end if;
  select to_jsonb(model) into selected from public."Aura_GenerationModels" model
    where enabled and provider = p_provider and capability = p_capability
      and ((p_model is not null and model_id = p_model) or (p_model is null and is_default));
  return selected;
end;
$$;
revoke all on function public.aura_generation_model(text, text, text) from public, anon;
grant execute on function public.aura_generation_model(text, text, text) to authenticated;

commit;
