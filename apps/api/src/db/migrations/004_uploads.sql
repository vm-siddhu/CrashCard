-- Phase 6: Large file chunked uploads & scheduled cleanup helpers
-- Run AFTER 001_projects_and_keys.sql, 002_ingest_incidents_queue.sql, and 003_releases_and_fixes.sql.

create table if not exists public.uploads (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  created_by uuid not null references auth.users(id) on delete cascade,
  status text not null default 'uploading'
    check (status in ('uploading', 'queued', 'processing', 'completed', 'failed')),
  total_parts integer not null check (total_parts >= 1 and total_parts <= 500),
  done_parts integer not null default 0 check (done_parts >= 0),
  file_size_bytes bigint not null check (file_size_bytes > 0),
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_uploads_project_created
  on public.uploads (project_id, created_at desc);

alter table public.uploads enable row level security;

drop policy if exists "uploads_select_member" on public.uploads;
create policy "uploads_select_member"
  on public.uploads
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.project_members pm
      where pm.project_id = uploads.project_id
        and pm.user_id = auth.uid()
    )
  );

create or replace function public.ingest_upload_incident_group(
  p_project_id uuid,
  p_event_id text,
  p_fingerprint text,
  p_title text,
  p_severity text,
  p_message text,
  p_stack text,
  p_occurred_at timestamptz,
  p_count integer,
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
  v_inc integer := greatest(1, coalesce(p_count, 1));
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
    p_project_id, p_fingerprint, p_title, p_severity, 'open', p_occurred_at, p_occurred_at, v_inc, p_cause
  )
  on conflict (project_id, fingerprint) do update set
    count = public.incidents.count + v_inc,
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
    p_project_id, v_incident_id, p_message, p_stack, null, p_occurred_at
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

create or replace function public.cleanup_old_uploads()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from public.uploads
  where status <> 'completed'
    and created_at < now() - interval '1 day';
end;
$$;

revoke execute on function public.ingest_upload_incident_group(uuid, text, text, text, text, text, text, timestamptz, integer, jsonb) from public, anon, authenticated;
grant execute on function public.ingest_upload_incident_group(uuid, text, text, text, text, text, text, timestamptz, integer, jsonb) to service_role;

revoke execute on function public.cleanup_old_uploads() from public, anon, authenticated;
grant execute on function public.cleanup_old_uploads() to service_role;
