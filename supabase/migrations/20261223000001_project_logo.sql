-- Optional project logo. The dashboard shows the project's initials when logo_path is null.
-- Only the server (service role) writes it, so authenticated gets no update grant.
alter table public.projects add column logo_path text check (char_length(logo_path) between 1 and 200);

-- Public so logos load from a plain, cacheable URL. Paths contain a random id.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('logos', 'logos', true, 2097152, array['image/png', 'image/jpeg', 'image/gif', 'image/webp'])
on conflict (id) do nothing;
