begin;

create table public."Aura_GenerationPolicy" (
  singleton boolean primary key default true check (singleton),
  hourly_limit integer not null default 200 check (hourly_limit between 1 and 10000),
  daily_limit integer not null default 3000 check (daily_limit between 1 and 100000),
  concurrent_limit integer not null default 2 check (concurrent_limit between 1 and 10)
);
insert into public."Aura_GenerationPolicy" default values;
alter table public."Aura_GenerationPolicy" enable row level security;
revoke all on public."Aura_GenerationPolicy" from public, anon, authenticated;

alter table public."Aura_GenerationRequests"
  add column status text not null default 'legacy_untracked',
  add column lease_until timestamptz,
  add column finished_at timestamptz,
  add column duration_ms integer,
  add column prompt_tokens integer,
  add column output_tokens integer,
  add column total_tokens integer;

create function public.aura_generation_reserve_pro(p_request_id uuid, p_engine boolean default false)
returns jsonb language plpgsql security definer set search_path = pg_catalog, public as $$
declare
  actor uuid := auth.uid();
  policy public."Aura_GenerationPolicy"%rowtype;
begin
  if actor is null or p_request_id is null then raise exception 'Sign in required'; end if;
  perform pg_advisory_xact_lock(hashtextextended('engine-generation:' || actor::text, 0));
  select * into strict policy from public."Aura_GenerationPolicy" where singleton;
  update public."Aura_GenerationRequests" set status = 'unknown', finished_at = now()
    where actor_id = actor and status = 'running' and lease_until <= now();
  if exists (select 1 from public."Aura_GenerationRequests" where actor_id = actor and request_id = p_request_id) then
    return jsonb_build_object('allowed', false, 'reason', 'duplicate');
  end if;
  if (select count(*) from public."Aura_GenerationRequests" where actor_id = actor and created_at > now() - interval '1 hour') >= policy.hourly_limit
    or (select count(*) from public."Aura_GenerationRequests" where actor_id = actor and created_at > now() - interval '24 hours') >= policy.daily_limit then
    return jsonb_build_object('allowed', false, 'reason', 'limit');
  end if;
  if p_engine and (select count(*) from public."Aura_GenerationRequests" where actor_id = actor and status = 'running' and lease_until > now()) >= policy.concurrent_limit then
    return jsonb_build_object('allowed', false, 'reason', 'concurrency');
  end if;
  insert into public."Aura_GenerationRequests" (actor_id, request_id, status, lease_until)
    values (actor, p_request_id, case when p_engine then 'running' else 'legacy_untracked' end,
      case when p_engine then now() + interval '3 minutes' end);
  return jsonb_build_object('allowed', true);
end;
$$;
create or replace function public.aura_generation_reserve(p_request_id uuid)
returns jsonb language sql security invoker set search_path = pg_catalog, public as $$
  select public.aura_generation_reserve_pro(p_request_id, false);
$$;

create function public.aura_generation_finish(p_actor uuid, p_request_id uuid, p_status text, p_duration_ms integer, p_usage jsonb)
returns void language plpgsql security definer set search_path = pg_catalog, public as $$
begin
  if p_status not in ('validated', 'invalid_output', 'provider_error', 'timeout', 'cancelled') then raise exception 'Invalid status'; end if;
  update public."Aura_GenerationRequests" set status = p_status, finished_at = now(), lease_until = null,
    duration_ms = greatest(0, p_duration_ms),
    prompt_tokens = case when p_usage->>'promptTokenCount' is not null then greatest(0, (p_usage->>'promptTokenCount')::integer) end,
    output_tokens = case when p_usage->>'candidatesTokenCount' is not null then greatest(0, (p_usage->>'candidatesTokenCount')::integer) end,
    total_tokens = case when p_usage->>'totalTokenCount' is not null then greatest(0, (p_usage->>'totalTokenCount')::integer) end
    where actor_id = p_actor and request_id = p_request_id and status in ('running', 'unknown');
end;
$$;

create function public.aura_generation_usage()
returns jsonb language plpgsql security definer set search_path = pg_catalog, public as $$
declare
  actor uuid := auth.uid();
  result jsonb;
begin
  if actor is null then raise exception 'Sign in required'; end if;
  select jsonb_build_object('policy', (select to_jsonb(policy) - 'singleton' from public."Aura_GenerationPolicy" policy where singleton),
    'attempts_last_hour', count(*) filter (where created_at > now() - interval '1 hour'),
    'attempts_last_24_hours', count(*) filter (where created_at > now() - interval '24 hours'),
    'attempts_this_month', count(*) filter (where created_at >= date_trunc('month', now())),
    'validated_this_month', count(*) filter (where created_at >= date_trunc('month', now()) and status = 'validated'),
    'reported_tokens_this_month', coalesce(sum(total_tokens) filter (where created_at >= date_trunc('month', now())), 0),
    'unmetered_attempts_this_month', count(*) filter (where created_at >= date_trunc('month', now()) and total_tokens is null),
    'recent_requests', (select coalesce(jsonb_agg(to_jsonb(recent) - 'actor_id'), '[]'::jsonb) from
      (select * from public."Aura_GenerationRequests" where actor_id = actor order by created_at desc limit 50) recent))
    into result from public."Aura_GenerationRequests" where actor_id = actor;
  return result;
end;
$$;
revoke all on function public.aura_generation_reserve_pro(uuid, boolean) from public, anon;
grant execute on function public.aura_generation_reserve_pro(uuid, boolean) to authenticated;
revoke all on function public.aura_generation_finish(uuid, uuid, text, integer, jsonb) from public, anon, authenticated;
grant execute on function public.aura_generation_finish(uuid, uuid, text, integer, jsonb) to service_role;
revoke all on function public.aura_generation_usage() from public, anon;
grant execute on function public.aura_generation_usage() to authenticated;

commit;
