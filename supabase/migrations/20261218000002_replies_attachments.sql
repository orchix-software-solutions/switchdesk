-- Replies, internal notes, attachments, ticket deletion and the new-ticket email switch.

alter table public.projects add column notify_new_tickets boolean not null default true;
grant update (notify_new_tickets) on public.projects to authenticated;

create table public.ticket_replies (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.tickets (id) on delete cascade,
  author text not null default 'owner' check (author in ('owner', 'requester')),
  internal boolean not null default false,
  body text not null check (char_length(body) between 1 and 10000),
  created_at timestamptz not null default now(),
  check (not internal or author = 'owner')
);
create index ticket_replies_ticket_idx on public.ticket_replies (ticket_id, created_at);

-- Files live in the private "attachments" bucket; only the server (service role) reads or writes them.
create table public.ticket_attachments (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.tickets (id) on delete cascade,
  reply_id uuid references public.ticket_replies (id) on delete cascade,
  path text not null unique,
  name text not null check (char_length(name) between 1 and 255),
  content_type text not null check (content_type in ('image/png', 'image/jpeg', 'image/gif', 'image/webp', 'application/pdf')),
  size integer not null check (size between 1 and 10485760),
  created_at timestamptz not null default now()
);
create index ticket_attachments_ticket_idx on public.ticket_attachments (ticket_id);

alter table public.ticket_replies enable row level security;
alter table public.ticket_attachments enable row level security;

create policy ticket_replies_owner_select on public.ticket_replies
  for select to authenticated
  using (ticket_id in (select t.id from public.tickets t join public.projects p on p.id = t.project_id where p.owner_id = (select auth.uid())));
create policy ticket_replies_owner_insert on public.ticket_replies
  for insert to authenticated
  with check (
    author = 'owner'
    and ticket_id in (select t.id from public.tickets t join public.projects p on p.id = t.project_id where p.owner_id = (select auth.uid()))
  );
create policy ticket_attachments_owner_select on public.ticket_attachments
  for select to authenticated
  using (ticket_id in (select t.id from public.tickets t join public.projects p on p.id = t.project_id where p.owner_id = (select auth.uid())));

create policy tickets_owner_delete on public.tickets
  for delete to authenticated
  using (project_id in (select id from public.projects where owner_id = (select auth.uid())));

revoke all on public.ticket_replies, public.ticket_attachments from public, anon, authenticated;
grant select on public.ticket_replies, public.ticket_attachments to authenticated;
grant insert (ticket_id, internal, body) on public.ticket_replies to authenticated;
grant delete on public.tickets to authenticated;
grant select, insert, update, delete on public.ticket_replies, public.ticket_attachments to service_role;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('attachments', 'attachments', false, 10485760,
        array['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'application/pdf'])
on conflict (id) do nothing;
