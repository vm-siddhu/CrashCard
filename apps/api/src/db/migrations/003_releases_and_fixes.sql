-- Phase 5: Releases, changed files, deterministic cause evidence, and team incident fixes.
-- Run this migration once in your Supabase SQL Editor before testing Phase 5.

create table if not exists public.releases (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  version text not null check (char_length(trim(version)) between 1 and 120),
  commit_sha text,
  changed_files jsonb not null default '[]'::jsonb,
  deployed_at timestamptz not null default now()
);

create index if not exists idx_releases_project_deployed
  on public.releases (project_id, deployed_at desc);

create index if not exists idx_releases_project_version
  on public.releases (project_id, version);

create table if not exists public.incident_fixes (
  id uuid primary key default gen_random_uuid(),
  incident_id uuid not null references public.incidents (id) on delete cascade,
  project_id uuid not null references public.projects (id) on delete cascade,
  note text not null check (char_length(trim(note)) between 1 and 500),
  author_id uuid not null references auth.users (id) on delete cascade,
  author_email text,
  created_at timestamptz not null default now()
);

create index if not exists idx_incident_fixes_incident_created
  on public.incident_fixes (incident_id, created_at desc);

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'events_release_id_fkey'
  ) then
    alter table public.events
      add constraint events_release_id_fkey
      foreign key (release_id) references public.releases (id) on delete set null;
  end if;
end $$;

create index if not exists idx_events_project_request_id
  on public.events (project_id, request_id)
  where request_id is not null;

drop function if exists public.ingest_error_event(uuid, text, text, text, text, text, text, text, timestamptz, jsonb);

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
  p_cause jsonb,
  p_release_id uuid default null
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
    project_id, incident_id, message, stack, request_id, release_id, occurred_at
  )
  values (
    p_project_id, v_incident_id, p_message, p_stack, p_request_id, p_release_id, p_occurred_at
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

revoke execute on function public.ingest_error_event(uuid, text, text, text, text, text, text, text, timestamptz, jsonb, uuid) from public, anon, authenticated;
grant execute on function public.ingest_error_event(uuid, text, text, text, text, text, text, text, timestamptz, jsonb, uuid) to service_role;

alter table public.releases enable row level security;
alter table public.incident_fixes enable row level security;

drop policy if exists "releases_select_member" on public.releases;
create policy "releases_select_member" on public.releases for select to authenticated
using (exists (select 1 from public.project_members pm where pm.project_id = releases.project_id and pm.user_id = auth.uid()));

drop policy if exists "incident_fixes_select_member" on public.incident_fixes;
create policy "incident_fixes_select_member" on public.incident_fixes for select to authenticated
using (exists (select 1 from public.project_members pm where pm.project_id = incident_fixes.project_id and pm.user_id = auth.uid()));
