-- v3 Upgrade: Webhook alert rules, deliveries, and append-only audit log.
-- Run AFTER 001..005 in Supabase SQL Editor.

create table if not exists public.alert_rules (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 100),
  enabled boolean not null default true,
  severity_min text not null default 'ERROR' check (severity_min in ('WARN', 'ERROR', 'FATAL')),
  threshold_count integer not null default 1 check (threshold_count >= 1),
  window_minutes integer not null default 5 check (window_minutes >= 1),
  cooldown_minutes integer not null default 15 check (cooldown_minutes >= 1),
  channel_type text not null default 'webhook' check (channel_type in ('slack', 'discord', 'webhook')),
  webhook_url text not null check (char_length(trim(webhook_url)) between 8 and 1000),
  last_triggered_at timestamptz,
  created_by uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_alert_rules_project_enabled
  on public.alert_rules (project_id, enabled);

create table if not exists public.alert_deliveries (
  id uuid primary key default gen_random_uuid(),
  rule_id uuid not null references public.alert_rules (id) on delete cascade,
  project_id uuid not null references public.projects (id) on delete cascade,
  incident_id uuid references public.incidents (id) on delete set null,
  status text not null check (status in ('sent', 'failed')),
  http_status integer,
  error_message text,
  payload_summary text not null default '',
  is_test boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_alert_deliveries_project_created
  on public.alert_deliveries (project_id, created_at desc);

create index if not exists idx_alert_deliveries_rule_created
  on public.alert_deliveries (rule_id, created_at desc);

create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  project_id uuid references public.projects (id) on delete set null,
  actor_user_id uuid not null,
  actor_email text not null,
  action text not null,
  resource_type text not null,
  resource_id text,
  summary text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_audit_logs_project_created
  on public.audit_logs (project_id, created_at desc);

create index if not exists idx_audit_logs_actor_created
  on public.audit_logs (actor_user_id, created_at desc);

alter table public.alert_rules enable row level security;
alter table public.alert_deliveries enable row level security;
alter table public.audit_logs enable row level security;

drop policy if exists "alert_rules_select_member" on public.alert_rules;
create policy "alert_rules_select_member"
  on public.alert_rules
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.project_members pm
      where pm.project_id = alert_rules.project_id
        and pm.user_id = auth.uid()
    )
  );

drop policy if exists "alert_deliveries_select_member" on public.alert_deliveries;
create policy "alert_deliveries_select_member"
  on public.alert_deliveries
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.project_members pm
      where pm.project_id = alert_deliveries.project_id
        and pm.user_id = auth.uid()
    )
  );

drop policy if exists "audit_logs_select_member_or_actor" on public.audit_logs;
create policy "audit_logs_select_member_or_actor"
  on public.audit_logs
  for select
  to authenticated
  using (
    actor_user_id = auth.uid()
    or (
      project_id is not null
      and exists (
        select 1
        from public.project_members pm
        where pm.project_id = audit_logs.project_id
          and pm.user_id = auth.uid()
      )
    )
  );

create or replace function public.claim_alert_rule_trigger(p_rule_id uuid)
returns setof public.alert_rules
language plpgsql
security definer
set search_path = public
as $$
begin
  return query
  update public.alert_rules
  set last_triggered_at = now(),
      updated_at = now()
  where id = p_rule_id
    and enabled = true
    and (
      last_triggered_at is null
      or last_triggered_at < now() - make_interval(mins => cooldown_minutes)
    )
  returning *;
end;
$$;

create or replace function public.count_alert_window_events(
  p_project_id uuid,
  p_severities text[],
  p_window_minutes integer
)
returns integer
language sql
security definer
set search_path = public
as $$
  select count(*)::integer
  from public.events e
  join public.incidents i on i.id = e.incident_id
  where e.project_id = p_project_id
    and i.severity = any(p_severities)
    and e.occurred_at >= now() - make_interval(mins => p_window_minutes);
$$;

revoke execute on function public.claim_alert_rule_trigger(uuid) from public, anon, authenticated;
grant execute on function public.claim_alert_rule_trigger(uuid) to service_role;

revoke execute on function public.count_alert_window_events(uuid, text[], integer) from public, anon, authenticated;
grant execute on function public.count_alert_window_events(uuid, text[], integer) to service_role;
