begin;

insert into test.ids values
  ('UA', 'a0000000-0000-0000-0000-000000000001'),
  ('UB', 'b0000000-0000-0000-0000-000000000001'),
  ('PA', 'a1000000-0000-0000-0000-000000000001'),
  ('PA2', 'a1000000-0000-0000-0000-000000000002'),
  ('PB', 'b1000000-0000-0000-0000-000000000001'),
  ('FA', 'a2000000-0000-0000-0000-000000000001'),
  ('FA2', 'a2000000-0000-0000-0000-000000000002'),
  ('FB', 'b2000000-0000-0000-0000-000000000001'),
  ('TA', 'a3000000-0000-0000-0000-000000000001'),
  ('TB', 'b3000000-0000-0000-0000-000000000001'),
  ('SA', 'a4000000-0000-0000-0000-000000000001'),
  ('SB', 'b4000000-0000-0000-0000-000000000001');

insert into auth.users (id, email) select id, lower(name) || '@example.com' from test.ids where name in ('UA', 'UB');

create function test.id(p_name text) returns uuid language sql as $$ select id from test.ids where name = p_name $$;

insert into public.projects (id, owner_id, name, api_key) values
  (test.id('PA'), test.id('UA'), 'Alpha', 'sd_key_' || repeat('a', 64)),
  (test.id('PA2'), test.id('UA'), 'Alpha two', 'sd_key_' || repeat('c', 64)),
  (test.id('PB'), test.id('UB'), 'Bravo', 'sd_key_' || repeat('b', 64));
insert into public.api_secrets (id, project_id, secret_hash, last_four) values
  (test.id('SA'), test.id('PA'), repeat('a', 64), 'aaaa'),
  (test.id('SB'), test.id('PB'), repeat('b', 64), 'bbbb'),
  (gen_random_uuid(), test.id('PA2'), repeat('c', 64), 'cccc');
insert into public.features (id, owner_id, key, name) values
  (test.id('FA'), test.id('UA'), 'a_key', 'A feature'),
  (test.id('FA2'), test.id('UA'), 'a_other', 'A other feature'),
  (test.id('FB'), test.id('UB'), 'b_key', 'B feature');
insert into public.project_features (project_id, feature_id, owner_id, updated_at) values
  (test.id('PA'), test.id('FA'), test.id('UA'), '2000-01-01'),
  (test.id('PA2'), test.id('FA'), test.id('UA'), '2000-01-01'),
  (test.id('PB'), test.id('FB'), test.id('UB'), '2000-01-01');
insert into public.tickets (id, project_id, subject, message, requester_email, updated_at) values
  (test.id('TA'), test.id('PA'), 'Alpha ticket', 'm', 'x@example.com', '2000-01-01'),
  (test.id('TB'), test.id('PB'), 'Bravo ticket', 'm', 'y@example.com', '2000-01-01'),
  (gen_random_uuid(), test.id('PA2'), 'Doomed ticket', 'm', 'z@example.com', now());
insert into public.api_usage values (test.id('PA2'), date_trunc('minute', now()), 3);

select test.check('RLS enabled on every public table',
  (select count(*) = 0 from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity),
  (select string_agg(c.relname, ',') from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity));

select test.check('every public function pins search_path',
  (select count(*) = 0 from pg_proc p where p.pronamespace = 'public'::regnamespace
   and not coalesce(p.proconfig::text, '') like '%search_path=%'));

select test.check('no public function is executable by anon or authenticated',
  (select count(*) = 0 from pg_proc p where p.pronamespace = 'public'::regnamespace
   and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute') or has_function_privilege('public', p.oid, 'execute'))),
  (select string_agg(p.proname, ',') from pg_proc p where p.pronamespace = 'public'::regnamespace
   and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))));

select test.expect('anon cannot read ' || t, 'anon', null, 'select * from public.' || t, 'err:42501')
from unnest(array['projects', 'api_secrets', 'tickets', 'features', 'project_features', 'feature_events', 'api_usage']) t;
select test.expect('anon cannot write ' || t, 'anon', null, 'delete from public.' || t, 'err:42501')
from unnest(array['projects', 'api_secrets', 'tickets', 'features', 'project_features', 'feature_events', 'api_usage']) t;

select test.expect('owner cannot read api_secrets', 'authenticated', 'UA', 'select * from public.api_secrets', 'err:42501');
select test.expect('owner cannot insert api_secrets', 'authenticated', 'UA',
  $q$insert into public.api_secrets (project_id, secret_hash, last_four) values ('{PA}', repeat('d', 64), 'dddd')$q$, 'err:42501');
select test.expect('owner cannot update api_secrets', 'authenticated', 'UA', $q$update public.api_secrets set expires_at = null where id = '{SA}'$q$, 'err:42501');
select test.expect('owner cannot delete api_secrets', 'authenticated', 'UA', $q$delete from public.api_secrets where id = '{SA}'$q$, 'err:42501');
select test.expect('other owner cannot read api_secrets', 'authenticated', 'UB', $q$select * from public.api_secrets where id = '{SA}'$q$, 'err:42501');
select test.expect('owner cannot read api_usage', 'authenticated', 'UA', 'select * from public.api_usage', 'err:42501');
select test.expect('owner cannot insert api_usage', 'authenticated', 'UA', $q$insert into public.api_usage values ('{PA}', now(), 1)$q$, 'err:42501');
select test.expect('owner cannot update api_usage', 'authenticated', 'UA', 'update public.api_usage set requests = 0', 'err:42501');
select test.expect('owner cannot delete api_usage', 'authenticated', 'UA', 'delete from public.api_usage', 'err:42501');

select test.expect('B cannot read A project', 'authenticated', 'UB', $q$select * from public.projects where id = '{PA}'$q$, 'rows:0');
select test.expect('B cannot update A project', 'authenticated', 'UB', $q$update public.projects set name = 'hacked' where id = '{PA}'$q$, 'rows:0');
select test.expect('B cannot delete A project', 'authenticated', 'UB', $q$delete from public.projects where id = '{PA}'$q$, 'rows:0');
select test.expect('B cannot insert project', 'authenticated', 'UB',
  $q$insert into public.projects (owner_id, name, api_key) values ('{UB}', 'Mine', 'sd_key_' || repeat('e', 64))$q$, 'err:42501');
select test.expect('B cannot insert project for A', 'authenticated', 'UB',
  $q$insert into public.projects (owner_id, name, api_key) values ('{UA}', 'Mine', 'sd_key_' || repeat('e', 64))$q$, 'err:42501');
select test.expect('A reads own project', 'authenticated', 'UA', $q$select * from public.projects where id = '{PA}'$q$, 'rows:1');
select test.expect('A sees only own projects', 'authenticated', 'UA', $q$select * from public.projects$q$, 'rows:2');
select test.expect('A renames own project', 'authenticated', 'UA', $q$update public.projects set name = 'Alpha renamed', description = 'd' where id = '{PA}'$q$, 'rows:1');
select test.expect('A cannot blank project name', 'authenticated', 'UA', $q$update public.projects set name = 'x' where id = '{PA}'$q$, 'err:23514');
select test.expect('A cannot change owner_id', 'authenticated', 'UA', $q$update public.projects set owner_id = '{UB}' where id = '{PA}'$q$, 'err:42501');
select test.expect('A cannot change api_key', 'authenticated', 'UA', $q$update public.projects set api_key = 'sd_key_' || repeat('f', 64) where id = '{PA}'$q$, 'err:42501');
select test.expect('A cannot change project id', 'authenticated', 'UA', $q$update public.projects set id = gen_random_uuid() where id = '{PA}'$q$, 'err:42501');
select test.expect('A cannot change last_ticket_number', 'authenticated', 'UA', $q$update public.projects set last_ticket_number = 0 where id = '{PA}'$q$, 'err:42501');
select test.expect('A cannot write logo_path directly', 'authenticated', 'UA', $q$update public.projects set logo_path = 'x' where id = '{PA}'$q$, 'err:42501');
select test.expect('A cannot change created_at', 'authenticated', 'UA', $q$update public.projects set created_at = now() where id = '{PA}'$q$, 'err:42501');

select test.expect('B cannot read A tickets', 'authenticated', 'UB', $q$select * from public.tickets where id = '{TA}'$q$, 'rows:0');
select test.expect('B cannot update A tickets', 'authenticated', 'UB', $q$update public.tickets set status = 'closed' where id = '{TA}'$q$, 'rows:0');
select test.expect('B cannot delete A tickets', 'authenticated', 'UB', $q$delete from public.tickets where id = '{TA}'$q$, 'rows:0');
select test.expect('B cannot insert ticket into A project', 'authenticated', 'UB',
  $q$insert into public.tickets (project_id, subject, message, requester_email) values ('{PA}', 'Sneaky', 'm', 'a@b.co')$q$, 'err:42501');
select test.expect('B cannot insert ticket into B project', 'authenticated', 'UB',
  $q$insert into public.tickets (project_id, subject, message, requester_email) values ('{PB}', 'Sneaky', 'm', 'a@b.co')$q$, 'err:42501');
select test.expect('A reads own ticket', 'authenticated', 'UA', $q$select * from public.tickets where id = '{TA}'$q$, 'rows:1');
select test.expect('A changes status and priority', 'authenticated', 'UA', $q$update public.tickets set status = 'resolved', priority = 'urgent' where id = '{TA}'$q$, 'rows:1');
select test.expect('A cannot set invalid status', 'authenticated', 'UA', $q$update public.tickets set status = 'bogus' where id = '{TA}'$q$, 'err:23514');
select test.expect('A cannot set invalid priority', 'authenticated', 'UA', $q$update public.tickets set priority = 'bogus' where id = '{TA}'$q$, 'err:23514');
select test.expect('A cannot insert ticket', 'authenticated', 'UA',
  $q$insert into public.tickets (project_id, subject, message, requester_email) values ('{PA}', 'Mine', 'm', 'a@b.co')$q$, 'err:42501');
select test.expect('A cannot change ' || c, 'authenticated', 'UA', format($q$update public.tickets set %s where id = '{TA}'$q$, v), 'err:42501')
from (values
  ('number', 'number = 99'),
  ('project_id', $v$project_id = '{PB}'$v$),
  ('id', 'id = gen_random_uuid()'),
  ('subject', $v$subject = 'changed'$v$),
  ('message', $v$message = 'changed'$v$),
  ('requester_email', $v$requester_email = 'c@d.co'$v$),
  ('metadata', $v$metadata = '{}'$v$),
  ('idempotency_key', $v$idempotency_key = 'k'$v$),
  ('created_at', 'created_at = now()'),
  ('updated_at', 'updated_at = now()')
) as x(c, v);

select test.expect('B cannot read A features', 'authenticated', 'UB', $q$select * from public.features where id = '{FA}'$q$, 'rows:0');
select test.expect('B cannot update A features', 'authenticated', 'UB', $q$update public.features set name = 'hacked' where id = '{FA}'$q$, 'rows:0');
select test.expect('B cannot delete A features', 'authenticated', 'UB', $q$delete from public.features where id = '{FA}'$q$, 'rows:0');
select test.expect('B cannot insert feature for A', 'authenticated', 'UB',
  $q$insert into public.features (owner_id, key, name) values ('{UA}', 'sneaky', 'Sneaky')$q$, 'err:42501');
select test.expect('B inserts own feature', 'authenticated', 'UB', $q$insert into public.features (owner_id, key, name) values ('{UB}', 'b_new', 'B new')$q$, 'rows:1');
select test.expect('A inserts own feature', 'authenticated', 'UA', $q$insert into public.features (owner_id, key, name) values ('{UA}', 'a_new', 'A new')$q$, 'rows:1');
select test.expect('A cannot duplicate a feature key', 'authenticated', 'UA', $q$insert into public.features (owner_id, key, name) values ('{UA}', 'a_key', 'Dup')$q$, 'err:23505');
select test.expect('B may reuse A feature key', 'authenticated', 'UB', $q$insert into public.features (owner_id, key, name) values ('{UB}', 'a_key', 'Same key')$q$, 'rows:1');
select test.expect('A cannot use an invalid feature key', 'authenticated', 'UA', $q$insert into public.features (owner_id, key, name) values ('{UA}', 'Bad Key', 'Bad')$q$, 'err:23514');
select test.expect('A cannot change feature key', 'authenticated', 'UA', $q$update public.features set key = 'renamed' where id = '{FA}'$q$, 'err:42501');
select test.expect('A cannot change feature owner_id', 'authenticated', 'UA', $q$update public.features set owner_id = '{UB}' where id = '{FA}'$q$, 'err:42501');
select test.expect('A cannot change feature id', 'authenticated', 'UA', $q$update public.features set id = gen_random_uuid() where id = '{FA}'$q$, 'err:42501');
select test.expect('A edits feature', 'authenticated', 'UA', $q$update public.features set name = 'Renamed', description = 'd', browser_visible = true where id = '{FA}'$q$, 'rows:1');
select test.expect('A sees only own features', 'authenticated', 'UA', 'select * from public.features', 'rows:3');

select test.expect('B cannot read A links', 'authenticated', 'UB', $q$select * from public.project_features where project_id = '{PA}'$q$, 'rows:0');
select test.expect('B cannot update A links', 'authenticated', 'UB', $q$update public.project_features set enabled = true where project_id = '{PA}'$q$, 'rows:0');
select test.expect('B cannot delete A links', 'authenticated', 'UB', $q$delete from public.project_features where project_id = '{PA}'$q$, 'rows:0');
select test.expect('B cannot link own feature to A project', 'authenticated', 'UB', $q$insert into public.project_features (project_id, feature_id, owner_id) values ('{PA}', '{FB}', '{UB}')$q$, 'err:23503');
select test.expect('B cannot link A feature to own project', 'authenticated', 'UB', $q$insert into public.project_features (project_id, feature_id, owner_id) values ('{PB}', '{FA}', '{UB}')$q$, 'err:23503');
select test.expect('B cannot insert link as A', 'authenticated', 'UB', $q$insert into public.project_features (project_id, feature_id, owner_id) values ('{PA}', '{FA2}', '{UA}')$q$, 'err:42501');
select test.expect('A cannot link B feature to own project', 'authenticated', 'UA', $q$insert into public.project_features (project_id, feature_id, owner_id) values ('{PA}', '{FB}', '{UA}')$q$, 'err:23503');
select test.expect('A cannot link own feature to B project', 'authenticated', 'UA', $q$insert into public.project_features (project_id, feature_id, owner_id) values ('{PB}', '{FA}', '{UA}')$q$, 'err:23503');
select test.expect('A links own feature', 'authenticated', 'UA', $q$insert into public.project_features (project_id, feature_id, owner_id, enabled) values ('{PA}', '{FA2}', '{UA}', true)$q$, 'rows:1');
select test.expect('A cannot link twice', 'authenticated', 'UA', $q$insert into public.project_features (project_id, feature_id, owner_id) values ('{PA}', '{FA2}', '{UA}')$q$, 'err:23505');
select test.expect('A switches a feature', 'authenticated', 'UA', $q$update public.project_features set enabled = true where project_id = '{PA}' and feature_id = '{FA}'$q$, 'rows:1');
select test.expect('A cannot change link ' || c, 'authenticated', 'UA', format($q$update public.project_features set %s where project_id = '{PA}' and feature_id = '{FA}'$q$, v), 'err:42501')
from (values
  ('project_id', $v$project_id = '{PA2}'$v$),
  ('feature_id', $v$feature_id = '{FA2}'$v$),
  ('owner_id', $v$owner_id = '{UB}'$v$),
  ('updated_at', 'updated_at = now()')
) as x(c, v);
select test.expect('A unlinks a feature', 'authenticated', 'UA', $q$delete from public.project_features where project_id = '{PA}' and feature_id = '{FA2}'$q$, 'rows:1');

select test.check('ticket updated_at maintained by trigger',
  (select updated_at > '2000-01-01' from public.tickets where id = test.id('TA')));
select test.check('link updated_at maintained by trigger',
  (select updated_at > '2000-01-01' from public.project_features where project_id = test.id('PA') and feature_id = test.id('FA')));
select test.check('owner status change persisted',
  (select status = 'resolved' and priority = 'urgent' from public.tickets where id = test.id('TA')));
select test.check('B data untouched by A',
  (select name = 'Bravo' from public.projects where id = test.id('PB'))
  and (select status = 'open' from public.tickets where id = test.id('TB')));

select test.expect('cross-owner link rejected for service_role', 'service_role', null,
  $q$insert into public.project_features (project_id, feature_id, owner_id) values ('{PA}', '{FB}', '{UA}')$q$, 'err:23503');
select test.expect('mismatched owner link rejected for service_role', 'service_role', null,
  $q$insert into public.project_features (project_id, feature_id, owner_id) values ('{PA}', '{FB}', '{UB}')$q$, 'err:23503');

select test.expect('anon cannot call ' || f, 'anon', null, q, 'err:42501')
from (values
  ('rate_limit_hit', $v$select * from public.rate_limit_hit('{PA}')$v$),
  ('create_project', $v$select public.create_project('{UA}', 'Hack', null, 'sd_key_' || repeat('1', 64), repeat('1', 64), '1111')$v$),
  ('replace_secret', $v$select public.replace_secret('{UA}', '{PA}', repeat('1', 64), '1111', true)$v$),
  ('assign_ticket_number', $v$select public.assign_ticket_number()$v$),
  ('set_updated_at', $v$select public.set_updated_at()$v$)
) as x(f, q);
select test.expect('authenticated cannot call ' || f, 'authenticated', 'UA', q, 'err:42501')
from (values
  ('rate_limit_hit', $v$select * from public.rate_limit_hit('{PA}')$v$),
  ('create_project', $v$select public.create_project('{UA}', 'Hack', null, 'sd_key_' || repeat('1', 64), repeat('1', 64), '1111')$v$),
  ('replace_secret', $v$select public.replace_secret('{UA}', '{PA}', repeat('1', 64), '1111', true)$v$),
  ('assign_ticket_number', $v$select public.assign_ticket_number()$v$),
  ('set_updated_at', $v$select public.set_updated_at()$v$)
) as x(f, q);
select test.expect('service_role cannot call trigger function', 'service_role', null, 'select public.assign_ticket_number()', 'err:42501');

select test.expect('service_role rate limit call works', 'service_role', null, $q$select * from public.rate_limit_hit('{PB}', 2)$q$, 'rows:1');
create table test.rl1 as select * from public.rate_limit_hit(test.id('PB'), 2);
create table test.rl2 as select * from public.rate_limit_hit(test.id('PB'), 2);
select test.check('rate limit allows within limit then blocks',
  (select allowed from test.rl1) is true and (select allowed from test.rl2) is false);
select test.check('rate limit reports a retry_after between 1 and 60 seconds',
  (select retry_after between 1 and 60 from test.rl2));
insert into public.api_usage values (test.id('PB'), now() - interval '3 hours', 5);
select test.check('counter call succeeds', (select allowed from public.rate_limit_hit(test.id('PB'))));
select test.check('old api_usage rows are removed by the counter',
  (select count(*) = 0 from public.api_usage where project_id = test.id('PB') and minute < now() - interval '1 hour'));

select test.expect('service_role creates a project', 'service_role', null,
  $q$select public.create_project('{UA}', 'Created', 'desc', 'sd_key_' || repeat('1', 64), repeat('1', 64), '1111')$q$, 'rows:1');
select test.check('create_project stores project and first secret',
  (select count(*) = 1 from public.projects p join public.api_secrets s on s.project_id = p.id
   where p.api_key = 'sd_key_' || repeat('1', 64) and s.secret_hash = repeat('1', 64) and s.last_four = '1111' and s.expires_at is null and p.owner_id = test.id('UA')));
select test.expect('create_project is atomic on duplicate secret', 'service_role', null,
  $q$select public.create_project('{UA}', 'Dup', null, 'sd_key_' || repeat('2', 64), repeat('1', 64), '2222')$q$, 'err:23505');
select test.check('failed create_project leaves no project behind',
  (select count(*) = 0 from public.projects where api_key = 'sd_key_' || repeat('2', 64)));
select test.expect('create_project rejects unknown owner', 'service_role', null,
  $q$select public.create_project(gen_random_uuid(), 'Ghost', null, 'sd_key_' || repeat('3', 64), repeat('3', 64), '3333')$q$, 'err:23503');

select test.expect('replace_secret with immediate expiry', 'service_role', null,
  $q$select public.replace_secret('{UA}', '{PA}', repeat('4', 64), '4444', true)$q$, 'rows:1');
select test.check('immediate replace expires the old secret now and leaves the new one open',
  (select expires_at <= now() from public.api_secrets where id = test.id('SA'))
  and (select expires_at is null from public.api_secrets where secret_hash = repeat('4', 64)));
select test.expect('replace_secret with 24 hour expiry', 'service_role', null,
  $q$select public.replace_secret('{UA}', '{PA}', repeat('5', 64), '5555', false)$q$, 'rows:1');
select test.check('grace replace expires only the still-open secret in 24 hours',
  (select expires_at between now() + interval '23 hours 59 minutes' and now() + interval '24 hours 1 minute'
     from public.api_secrets where secret_hash = repeat('4', 64))
  and (select expires_at <= now() from public.api_secrets where id = test.id('SA'))
  and (select expires_at is null from public.api_secrets where secret_hash = repeat('5', 64)));
select test.expect('replace_secret refuses another owner project', 'service_role', null,
  $q$select public.replace_secret('{UB}', '{PA}', repeat('6', 64), '6666', true)$q$, 'err:P0002');
select test.check('refused replace added nothing',
  (select count(*) = 0 from public.api_secrets where secret_hash = repeat('6', 64)));

select test.expect('service_role creates a ticket and number is assigned', 'service_role', null,
  $q$insert into public.tickets (project_id, number, subject, message, requester_email) values ('{PA}', 999, 'Second', 'm', 'a@b.co')$q$, 'rows:1');
select test.check('trigger ignores supplied number and tracks last_ticket_number',
  (select array_agg(number order by number) = array[1, 2] from public.tickets where project_id = test.id('PA'))
  and (select last_ticket_number = 2 from public.projects where id = test.id('PA')));
select test.expect('duplicate idempotency key rejected', 'service_role', null,
  $q$insert into public.tickets (project_id, subject, message, requester_email, idempotency_key) values ('{PA}', 'Dup one', 'm', 'a@b.co', 'key-1')$q$, 'rows:1');
select test.expect('duplicate idempotency key rejected (second)', 'service_role', null,
  $q$insert into public.tickets (project_id, subject, message, requester_email, idempotency_key) values ('{PA}', 'Dup two', 'm', 'a@b.co', 'key-1')$q$, 'err:23505');
select test.expect('same idempotency key allowed in another project', 'service_role', null,
  $q$insert into public.tickets (project_id, subject, message, requester_email, idempotency_key) values ('{PB}', 'Dup three', 'm', 'a@b.co', 'key-1')$q$, 'rows:1');
select test.expect('null idempotency keys never collide', 'service_role', null,
  $q$insert into public.tickets (project_id, subject, message, requester_email) select '{PA}', 'Null key', 'm', 'a@b.co' from generate_series(1, 3)$q$, 'rows:3');
select test.check('rejected duplicate leaves ticket numbers unique per project',
  (select count(*) = count(distinct number) from public.tickets where project_id = test.id('PA')));
select test.expect('ticket in unknown project rejected', 'service_role', null,
  $q$insert into public.tickets (project_id, subject, message, requester_email) values (gen_random_uuid(), 'Nope', 'm', 'a@b.co')$q$, 'err:23503');

select test.expect('ticket constraint: ' || c, 'service_role', null,
  format($q$insert into public.tickets (project_id, subject, message, requester_email, status, priority, metadata) values ('{PA}', %s)$q$, v), 'err:23514')
from (values
  ('short subject', $v$'ab', 'm', 'a@b.co', 'open', 'normal', '{}'$v$),
  ('long subject', $v$repeat('s', 201), 'm', 'a@b.co', 'open', 'normal', '{}'$v$),
  ('empty message', $v$'Subject', '', 'a@b.co', 'open', 'normal', '{}'$v$),
  ('long message', $v$'Subject', repeat('m', 10001), 'a@b.co', 'open', 'normal', '{}'$v$),
  ('bad email', $v$'Subject', 'm', 'not-an-email', 'open', 'normal', '{}'$v$),
  ('bad status', $v$'Subject', 'm', 'a@b.co', 'done', 'normal', '{}'$v$),
  ('bad priority', $v$'Subject', 'm', 'a@b.co', 'open', 'critical', '{}'$v$),
  ('array metadata', $v$'Subject', 'm', 'a@b.co', 'open', 'normal', '[]'$v$),
  ('oversized metadata', $v$'Subject', 'm', 'a@b.co', 'open', 'normal', jsonb_build_object('x', repeat('x', 16400))$v$)
) as x(c, v);
select test.expect('max-size ticket accepted', 'service_role', null,
  $q$insert into public.tickets (project_id, subject, message, requester_email, metadata) values ('{PA}', repeat('s', 200), repeat('m', 10000), 'a@b.co', jsonb_build_object('x', repeat('x', 8000)))$q$, 'rows:1');

select test.expect('8 KB of compact metadata accepted after jsonb adds spacing', 'service_role', null,
  $q$insert into public.tickets (project_id, subject, message, requester_email, metadata) values ('{PA}', 'Subject', 'm', 'a@b.co', ('{"a":[' || repeat('1,', 4090) || '1]}')::jsonb)$q$, 'rows:1');

select test.expect('A replies on own ticket', 'authenticated', 'UA',
  $q$insert into public.ticket_replies (ticket_id, body) values ('{TA}', 'hello')$q$, 'rows:1');
select test.expect('A adds an internal note', 'authenticated', 'UA',
  $q$insert into public.ticket_replies (ticket_id, body, internal) values ('{TA}', 'note', true)$q$, 'rows:1');
select test.expect('A cannot reply on B ticket', 'authenticated', 'UA',
  $q$insert into public.ticket_replies (ticket_id, body) values ('{TB}', 'hi')$q$, 'err:42501');
select test.expect('A cannot write the reply author', 'authenticated', 'UA',
  $q$insert into public.ticket_replies (ticket_id, body, author) values ('{TA}', 'hi', 'requester')$q$, 'err:42501');
select test.expect('B cannot read A replies', 'authenticated', 'UB', $q$select * from public.ticket_replies$q$, 'rows:0');
select test.expect('A cannot write attachments directly', 'authenticated', 'UA',
  $q$insert into public.ticket_attachments (ticket_id, path, name, content_type, size) values ('{TA}', 'x', 'x', 'image/png', 1)$q$, 'err:42501');
select test.expect('A cannot change notify flag on B project', 'authenticated', 'UA',
  $q$update public.projects set notify_new_tickets = false where id = '{PB}'$q$, 'rows:0');
select test.expect('A deletes own ticket', 'authenticated', 'UA', $q$delete from public.tickets where id = '{TA}'$q$, 'rows:1');
select test.check('deleting a ticket deletes its replies', (select count(*) = 0 from public.ticket_replies where ticket_id = test.id('TA')));

delete from public.feature_events;
delete from public.project_features where feature_id = test.id('FA2');
delete from public.feature_events;
select test.expect('A adds a feature for history', 'authenticated', 'UA',
  $q$insert into public.project_features (project_id, feature_id, owner_id, enabled) values ('{PA}', '{FA2}', '{UA}', false)$q$, 'rows:1');
select test.expect('A switches it on', 'authenticated', 'UA', $q$update public.project_features set enabled = true where feature_id = '{FA2}'$q$, 'rows:1');
select test.expect('switching to the same state', 'authenticated', 'UA', $q$update public.project_features set enabled = true where feature_id = '{FA2}'$q$, 'rows:1');
select test.expect('A removes it', 'authenticated', 'UA', $q$delete from public.project_features where feature_id = '{FA2}'$q$, 'rows:1');
select test.check('history records each real change once, with who made it',
  (select array_agg(action || ':' || enabled order by action) = array['added:false', 'removed:true', 'switched:true'] and bool_and(actor_id = test.id('UA') and project_id = test.id('PA')) from public.feature_events),
  (select string_agg(action || ':' || enabled, ',') from public.feature_events));
select test.expect('A reads own history', 'authenticated', 'UA', 'select * from public.feature_events', 'rows:3');
select test.expect('B cannot read A history', 'authenticated', 'UB', 'select * from public.feature_events', 'rows:0');
select test.expect('A cannot erase history', 'authenticated', 'UA', 'delete from public.feature_events', 'err:42501');
select test.expect('A cannot edit history', 'authenticated', 'UA', 'update public.feature_events set enabled = null', 'err:42501');
delete from public.feature_events;

select test.expect('A deletes own project', 'authenticated', 'UA', $q$delete from public.projects where id = '{PA2}'$q$, 'rows:1');
select test.check('deleting a project adds no history noise', (select count(*) = 0 from public.feature_events));
select test.check('deleting a project deletes tickets, secrets, links and usage',
  (select count(*) = 0 from public.tickets where project_id = test.id('PA2'))
  and (select count(*) = 0 from public.api_secrets where project_id = test.id('PA2'))
  and (select count(*) = 0 from public.project_features where project_id = test.id('PA2'))
  and (select count(*) = 0 from public.api_usage where project_id = test.id('PA2')));
select test.check('deleting a project keeps the feature', (select count(*) = 1 from public.features where id = test.id('FA')));
select test.expect('A deletes own feature', 'authenticated', 'UA', $q$delete from public.features where id = '{FA}'$q$, 'rows:1');
select test.check('deleting a feature deletes its links',
  (select count(*) = 0 from public.project_features where feature_id = test.id('FA')));
select test.expect('A cannot delete B feature link target', 'authenticated', 'UA', $q$delete from public.features where id = '{FB}'$q$, 'rows:0');

select test.check('a deleted feature keeps one history line with its name',
  (select array_agg(action || ':' || feature_name) = array['deleted:Renamed'] from public.feature_events),
  (select string_agg(action || ':' || feature_name, ',') from public.feature_events));

delete from auth.users where id = test.id('UB');
select test.check('deleting a user deletes their projects and features',
  (select count(*) = 0 from public.projects where owner_id = test.id('UB'))
  and (select count(*) = 0 from public.features where owner_id = test.id('UB'))
  and (select count(*) = 0 from public.tickets where id = test.id('TB')));

select test.finish();

select 'isolation: ok (' || (select count(*) from test.ids) || ' fixtures)' as result;

rollback;
