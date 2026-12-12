-- Phase 4: Intake, incidents, events, seen_events dedup, rate_windows, Postgres AI budget, failed jobs.
-- Run this migration once in your Supabase SQL Editor before testing Phase 4.

create table if not exists public.incidents (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  fingerprint text not null,
  title text not null,
  severity text not null check (severity in ('FATAL', 'ERROR', 'WARN', 'INFO')),
  status text not null default 'open' check (status in ('open', 'resolved', 'ignored')),
  first_seen timestamptz not null,
  last_seen timestamptz not null,
  count integer not null default 1 check (count >= 0),
  cause jsonb,
  unique (project_id, fingerprint)
);

create index if not exists idx_incidents_project_last_seen
  on public.incidents (project_id, last_seen desc);

create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  incident_id uuid not null references public.incidents (id) on delete cascade,
  message text not null,
  stack text,
  request_id text,
  release_id uuid,
  occurred_at timestamptz not null
);

create index if not exists idx_events_incident_occurred
  on public.events (incident_id, occurred_at desc);

create table if not exists public.seen_events (
  project_id uuid not null references public.projects (id) on delete cascade,
  event_id text not null,
  seen_at timestamptz not null default now(),
  primary key (project_id, event_id)
);

create index if not exists idx_seen_events_seen_at
  on public.seen_events (seen_at);

create table if not exists public.rate_windows (
  project_id uuid not null references public.projects (id) on delete cascade,
  window_start timestamptz not null,
  count integer not null default 0 check (count >= 0),
  primary key (project_id, window_start)
);

create table if not exists public.ai_daily_usage (
  usage_date date not null,
  scope text not null check (scope in ('global', 'ip')),
  scope_key text not null,
  count integer not null default 0 check (count >= 0),
  primary key (usage_date, scope, scope_key)
);

create table if not exists public.failed_ingest_jobs (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  boss_job_id text,
  payload jsonb not null,
  error_message text not null,
  status text not null default 'failed' check (status in ('failed', 'retried')),
  created_at timestamptz not null default now(),
  retried_at timestamptz
);

create index if not exists idx_failed_ingest_jobs_project
  on public.failed_ingest_jobs (project_id, created_at desc);

-- Atomic deduplication + incident upsert + 20-event sample cap inside one transaction.
create or replace function public.ingest_error_event(
  p_project_id uuid,
  p_event_id text,
  p_fingerprint text,
  p_title text,
  p_severity text,
  p_message text,
  p_stack text,
  p_request_id text,
  p_occurred_at timestamptz,
  p_cause jsonb
)
returns table (
  incident_id uuid,
  deduplicated boolean,
  is_new boolean,
  incident_count integer
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_incident_id uuid;
  v_is_new boolean;
  v_count integer;
begin
  insert into public.seen_events (project_id, event_id)
  values (p_project_id, p_event_id)
  on conflict (project_id, event_id) do nothing;

  if not found then
    return query select null::uuid, true, false, 0;
    return;
  end if;

  insert into public.incidents (
    project_id, fingerprint, title, severity, status, first_seen, last_seen, count, cause
  )
  values (
    p_project_id, p_fingerprint, p_title, p_severity, 'open', p_occurred_at, p_occurred_at, 1, p_cause
  )
  on conflict (project_id, fingerprint) do update set
    count = public.incidents.count + 1,
    first_seen = least(public.incidents.first_seen, excluded.first_seen),
    last_seen = greatest(public.incidents.last_seen, excluded.last_seen),
    status = case when public.incidents.status = 'resolved' then 'open' else public.incidents.status end,
    cause = coalesce(public.incidents.cause, excluded.cause)
  returning id, (xmax = 0), count
  into v_incident_id, v_is_new, v_count;

  insert into public.events (
    project_id, incident_id, message, stack, request_id, occurred_at
  )
  values (
    p_project_id, v_incident_id, p_message, p_stack, p_request_id, p_occurred_at
  );

  delete from public.events
  where id in (
    select e.id
    from public.events e
    where e.incident_id = v_incident_id
    order by e.occurred_at desc, e.id desc
    offset 20
  );

  return query select v_incident_id, false, v_is_new, v_count;
end;
$$;

create or replace function public.check_and_increment_rate_window(
  p_project_id uuid,
  p_increment integer,
  p_limit integer
)
returns table (
  allowed boolean,
  retry_after_seconds integer
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_window timestamptz := date_trunc('minute', now());
  v_new_count integer;
begin
  insert into public.rate_windows (project_id, window_start, count)
  values (p_project_id, v_window, 0)
  on conflict (project_id, window_start) do nothing;

  update public.rate_windows
  set count = count + p_increment
  where project_id = p_project_id
    and window_start = v_window
    and count + p_increment <= p_limit
  returning count into v_new_count;

  if not found then
    return query
    select false, greatest(1, ceil(extract(epoch from (v_window + interval '1 minute' - now())))::integer);
    return;
  end if;

  return query select true, 0;
end;
$$;

create or replace function public.try_consume_ai_budget(
  p_ip_hash text,
  p_global_limit integer,
  p_ip_limit integer
)
returns table (
  allowed boolean,
  reason text
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_today date := (now() at time zone 'utc')::date;
  v_global integer;
  v_ip integer;
begin
  insert into public.ai_daily_usage (usage_date, scope, scope_key, count)
  values (v_today, 'global', 'all', 0), (v_today, 'ip', p_ip_hash, 0)
  on conflict (usage_date, scope, scope_key) do nothing;

  select count into v_global from public.ai_daily_usage
  where usage_date = v_today and scope = 'global' and scope_key = 'all'
  for update;

  if v_global >= p_global_limit then
    return query select false, 'global_limit'::text;
    return;
  end if;

  select count into v_ip from public.ai_daily_usage
  where usage_date = v_today and scope = 'ip' and scope_key = p_ip_hash
  for update;

  if v_ip >= p_ip_limit then
    return query select false, 'ip_limit'::text;
    return;
  end if;

  update public.ai_daily_usage set count = count + 1
  where (usage_date = v_today and scope = 'global' and scope_key = 'all')
     or (usage_date = v_today and scope = 'ip' and scope_key = p_ip_hash);

  return query select true, null::text;
end;
$$;

create or replace function public.cleanup_old_events()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from public.events where occurred_at < now() - interval '30 days';
  delete from public.seen_events where seen_at < now() - interval '30 days';
  delete from public.rate_windows where window_start < now() - interval '1 day';
  delete from public.ai_daily_usage where usage_date < (now() at time zone 'utc')::date - 7;
end;
$$;

revoke execute on function public.ingest_error_event(uuid, text, text, text, text, text, text, text, timestamptz, jsonb) from public, anon, authenticated;
grant execute on function public.ingest_error_event(uuid, text, text, text, text, text, text, text, timestamptz, jsonb) to service_role;
revoke execute on function public.check_and_increment_rate_window(uuid, integer, integer) from public, anon, authenticated;
grant execute on function public.check_and_increment_rate_window(uuid, integer, integer) to service_role;
revoke execute on function public.try_consume_ai_budget(text, integer, integer) from public, anon, authenticated;
grant execute on function public.try_consume_ai_budget(text, integer, integer) to service_role;
revoke execute on function public.cleanup_old_events() from public, anon, authenticated;
grant execute on function public.cleanup_old_events() to service_role;

alter table public.incidents enable row level security;
alter table public.events enable row level security;
alter table public.seen_events enable row level security;
alter table public.rate_windows enable row level security;
alter table public.ai_daily_usage enable row level security;
alter table public.failed_ingest_jobs enable row level security;

drop policy if exists "incidents_select_member" on public.incidents;
create policy "incidents_select_member" on public.incidents for select to authenticated
using (exists (select 1 from public.project_members pm where pm.project_id = incidents.project_id and pm.user_id = auth.uid()));

drop policy if exists "events_select_member" on public.events;
create policy "events_select_member" on public.events for select to authenticated
using (exists (select 1 from public.project_members pm where pm.project_id = events.project_id and pm.user_id = auth.uid()));

drop policy if exists "failed_jobs_select_owner" on public.failed_ingest_jobs;
create policy "failed_jobs_select_owner" on public.failed_ingest_jobs for select to authenticated
using (exists (select 1 from public.project_members pm where pm.project_id = failed_ingest_jobs.project_id and pm.user_id = auth.uid() and pm.role = 'owner'));
