-- Allow 'investigating' incident status in Error Inbox workflow.
-- Run after 001..004 in Supabase SQL Editor.

alter table public.incidents
  drop constraint if exists incidents_status_check;

alter table public.incidents
  add constraint incidents_status_check
  check (status in ('open', 'investigating', 'resolved', 'ignored'));
