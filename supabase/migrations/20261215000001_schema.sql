create table public.projects (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 2 and 60),
  description text check (description is null or char_length(description) <= 500),
  api_key text not null unique check (api_key ~ '^sd_key_[0-9a-f]{64}$'),
  last_ticket_number integer not null default 0,
  created_at timestamptz not null default now(),
  unique (id, owner_id)
);

create index projects_owner_id_idx on public.projects (owner_id);

create table public.api_secrets (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  secret_hash text not null unique check (secret_hash ~ '^[0-9a-f]{64}$'),
  last_four text not null check (char_length(last_four) = 4),
  expires_at timestamptz,
  last_used_at timestamptz,
  created_at timestamptz not null default now()
);

create index api_secrets_project_id_idx on public.api_secrets (project_id);

create table public.tickets (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  number integer not null,
  subject text not null check (char_length(subject) between 3 and 200),
  message text not null check (char_length(message) between 1 and 10000),
  status text not null default 'open' check (status in ('open', 'in_progress', 'resolved', 'closed')),
  priority text not null default 'normal' check (priority in ('low', 'normal', 'high', 'urgent')),
  requester_id text check (requester_id is null or char_length(requester_id) <= 200),
  requester_name text check (requester_name is null or char_length(requester_name) <= 200),
  requester_email text not null check (requester_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(requester_email) <= 320),
  metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object' and octet_length(metadata::text) <= 16384),
  idempotency_key text check (idempotency_key is null or char_length(idempotency_key) between 1 and 255),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (project_id, number),
  unique (project_id, idempotency_key)
);

create index tickets_project_status_created_idx on public.tickets (project_id, status, created_at desc);
create index tickets_created_idx on public.tickets (created_at desc, id desc);

create table public.features (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  key text not null check (key ~ '^[a-z][a-z0-9_]{1,63}$'),
  name text not null check (char_length(name) between 1 and 80),
  description text check (description is null or char_length(description) <= 500),
  browser_visible boolean not null default false,
  created_at timestamptz not null default now(),
  unique (owner_id, key),
  unique (id, owner_id)
);

create table public.project_features (
  project_id uuid not null,
  feature_id uuid not null,
  owner_id uuid not null,
  enabled boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (project_id, feature_id),
  foreign key (project_id, owner_id) references public.projects (id, owner_id) on delete cascade,
  foreign key (feature_id, owner_id) references public.features (id, owner_id) on delete cascade
);

create index project_features_feature_id_idx on public.project_features (feature_id);

create table public.api_usage (
  project_id uuid not null references public.projects (id) on delete cascade,
  minute timestamptz not null,
  requests integer not null default 0,
  primary key (project_id, minute)
);

create function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger tickets_set_updated_at
  before update on public.tickets
  for each row execute function public.set_updated_at();

create trigger project_features_set_updated_at
  before update on public.project_features
  for each row execute function public.set_updated_at();

create function public.assign_ticket_number()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.projects
    set last_ticket_number = last_ticket_number + 1
    where id = new.project_id
    returning last_ticket_number into new.number;
  if new.number is null then
    raise exception 'project % not found', new.project_id using errcode = '23503';
  end if;
  return new;
end;
$$;

create trigger tickets_assign_number
  before insert on public.tickets
  for each row execute function public.assign_ticket_number();

alter table public.projects enable row level security;
alter table public.api_secrets enable row level security;
alter table public.tickets enable row level security;
alter table public.features enable row level security;
alter table public.project_features enable row level security;
alter table public.api_usage enable row level security;

create policy projects_owner_select on public.projects
  for select to authenticated using (owner_id = (select auth.uid()));
create policy projects_owner_update on public.projects
  for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));
create policy projects_owner_delete on public.projects
  for delete to authenticated using (owner_id = (select auth.uid()));

create policy tickets_owner_select on public.tickets
  for select to authenticated
  using (project_id in (select id from public.projects where owner_id = (select auth.uid())));
create policy tickets_owner_update on public.tickets
  for update to authenticated
  using (project_id in (select id from public.projects where owner_id = (select auth.uid())))
  with check (project_id in (select id from public.projects where owner_id = (select auth.uid())));

create policy features_owner_select on public.features
  for select to authenticated using (owner_id = (select auth.uid()));
create policy features_owner_insert on public.features
  for insert to authenticated with check (owner_id = (select auth.uid()));
create policy features_owner_update on public.features
  for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));
create policy features_owner_delete on public.features
  for delete to authenticated using (owner_id = (select auth.uid()));

create policy project_features_owner_select on public.project_features
  for select to authenticated using (owner_id = (select auth.uid()));
create policy project_features_owner_insert on public.project_features
  for insert to authenticated with check (owner_id = (select auth.uid()));
create policy project_features_owner_update on public.project_features
  for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));
create policy project_features_owner_delete on public.project_features
  for delete to authenticated using (owner_id = (select auth.uid()));

revoke all on public.projects, public.api_secrets, public.tickets, public.features,
  public.project_features, public.api_usage from public, anon, authenticated;

grant select on public.projects to authenticated;
grant update (name, description) on public.projects to authenticated;
grant delete on public.projects to authenticated;

grant select on public.tickets to authenticated;
grant update (status, priority) on public.tickets to authenticated;

grant select, delete on public.features to authenticated;
grant insert (owner_id, key, name, description, browser_visible) on public.features to authenticated;
grant update (name, description, browser_visible) on public.features to authenticated;

grant select, delete on public.project_features to authenticated;
grant insert (project_id, feature_id, owner_id, enabled) on public.project_features to authenticated;
grant update (enabled) on public.project_features to authenticated;

grant select, insert, update, delete on public.projects, public.api_secrets, public.tickets,
  public.features, public.project_features, public.api_usage to service_role;

revoke execute on function public.set_updated_at() from public, anon, authenticated, service_role;
revoke execute on function public.assign_ticket_number() from public, anon, authenticated, service_role;
