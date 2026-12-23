-- Feature history. Triggers write it, so every change is recorded and nobody can edit or skip it.
create table public.feature_events (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  -- No foreign key: history outlives the feature, so its name and key are copied here.
  feature_id uuid not null,
  feature_name text not null,
  feature_key text not null,
  project_id uuid references public.projects (id) on delete cascade,
  action text not null check (action in ('created', 'deleted', 'visibility', 'added', 'removed', 'switched')),
  enabled boolean,
  actor_id uuid,
  created_at timestamptz not null default now()
);
create index feature_events_owner_created_idx on public.feature_events (owner_id, created_at desc, id desc);

alter table public.feature_events enable row level security;
create policy feature_events_owner_select on public.feature_events
  for select to authenticated using (owner_id = (select auth.uid()));
revoke all on public.feature_events from public, anon, authenticated;
grant select on public.feature_events to authenticated;
grant select, insert, update, delete on public.feature_events to service_role;

create function public.log_feature_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  f public.features := case when tg_op = 'DELETE' then old else new end;
begin
  if tg_op = 'UPDATE' and new.browser_visible = old.browser_visible then return null; end if;
  insert into public.feature_events (owner_id, feature_id, feature_name, feature_key, action, enabled, actor_id)
  select f.owner_id, f.id, f.name, f.key,
    case tg_op when 'INSERT' then 'created' when 'DELETE' then 'deleted' else 'visibility' end,
    case when tg_op = 'UPDATE' then f.browser_visible end,
    auth.uid()
  -- Skipped while the whole account is being deleted.
  where exists (select 1 from auth.users u where u.id = f.owner_id);
  return null;
end;
$$;

create function public.log_project_feature_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  l public.project_features := case when tg_op = 'DELETE' then old else new end;
begin
  if tg_op = 'UPDATE' and new.enabled = old.enabled then return null; end if;
  -- The joins find nothing while the feature or project itself is being deleted, so a cascade adds no noise.
  insert into public.feature_events (owner_id, feature_id, feature_name, feature_key, project_id, action, enabled, actor_id)
  select l.owner_id, f.id, f.name, f.key, p.id,
    case tg_op when 'INSERT' then 'added' when 'DELETE' then 'removed' else 'switched' end,
    l.enabled, auth.uid()
  from public.features f, public.projects p
  where f.id = l.feature_id and p.id = l.project_id;
  return null;
end;
$$;

revoke execute on function public.log_feature_change() from public, anon, authenticated, service_role;
revoke execute on function public.log_project_feature_change() from public, anon, authenticated, service_role;

create trigger features_log_change
  after insert or update of browser_visible or delete on public.features
  for each row execute function public.log_feature_change();
create trigger project_features_log_change
  after insert or update of enabled or delete on public.project_features
  for each row execute function public.log_project_feature_change();
