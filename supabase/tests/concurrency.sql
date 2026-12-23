begin;
insert into auth.users (id, email) values ('c0000000-0000-0000-0000-000000000001', 'c@example.com');
insert into public.projects (id, owner_id, name, api_key)
values ('c1000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'Concurrent', 'sd_key_' || repeat('9', 64));
commit;
