-- Phase 3: Projects, project membership, and hashed ingest keys.
-- Run this migration once in your Supabase SQL Editor before testing Phase 3.

create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 1 and 80),
  created_by uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.project_members (
  project_id uuid not null references public.projects (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null check (role in ('owner', 'member')),
  created_at timestamptz not null default now(),
  primary key (project_id, user_id)
);

create index if not exists idx_project_members_user_id
  on public.project_members (user_id);

create table if not exists public.ingest_keys (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  label text not null default 'default' check (char_length(trim(label)) between 1 and 60),
  key_prefix text not null,
  key_hash text not null unique,
  created_by uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  revoked_at timestamptz
);

create index if not exists idx_ingest_keys_project_id
  on public.ingest_keys (project_id);

-- Atomic helper so a project is never created without its owner membership row.
create or replace function public.create_project_with_owner(
  p_name text,
  p_user_id uuid
)
returns table (
  id uuid,
  name text,
  created_by uuid,
  created_at timestamptz,
  role text
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_project public.projects%rowtype;
begin
  insert into public.projects (name, created_by)
  values (trim(p_name), p_user_id)
  returning * into v_project;

  insert into public.project_members (project_id, user_id, role)
  values (v_project.id, p_user_id, 'owner');

  return query
  select v_project.id, v_project.name, v_project.created_by, v_project.created_at, 'owner'::text;
end;
$$;

revoke execute on function public.create_project_with_owner(text, uuid) from public, anon, authenticated;
grant execute on function public.create_project_with_owner(text, uuid) to service_role;

alter table public.projects enable row level security;
alter table public.project_members enable row level security;
alter table public.ingest_keys enable row level security;

drop policy if exists "projects_select_member" on public.projects;
create policy "projects_select_member"
  on public.projects
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.project_members pm
      where pm.project_id = projects.id
        and pm.user_id = auth.uid()
    )
  );

drop policy if exists "project_members_select_self" on public.project_members;
create policy "project_members_select_self"
  on public.project_members
  for select
  to authenticated
  using (user_id = auth.uid());

drop policy if exists "ingest_keys_select_member" on public.ingest_keys;
drop policy if exists "ingest_keys_select_owner" on public.ingest_keys;
create policy "ingest_keys_select_owner"
  on public.ingest_keys
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.project_members pm
      where pm.project_id = ingest_keys.project_id
        and pm.user_id = auth.uid()
        and pm.role = 'owner'
    )
  );
