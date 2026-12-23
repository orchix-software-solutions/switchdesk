select test.check('50 concurrent inserts created 50 tickets',
  (select count(*) = 50 from public.tickets where subject = 'Concurrent ticket'),
  (select count(*)::text from public.tickets where subject = 'Concurrent ticket'));
select test.check('50 concurrent inserts got 50 unique numbers',
  (select count(distinct number) = 50 from public.tickets where subject = 'Concurrent ticket'));
select test.check('numbers are gap free here and last_ticket_number matches',
  (select min(number) = 1 and max(number) = 50 from public.tickets where project_id = 'c1000000-0000-0000-0000-000000000001' and subject = 'Concurrent ticket')
  and (select last_ticket_number >= 50 from public.projects where id = 'c1000000-0000-0000-0000-000000000001'));
select test.check('50 concurrent requests with one idempotency key created one ticket',
  (select count(*) = 1 from public.tickets where idempotency_key = 'same-key'),
  (select count(*)::text from public.tickets where idempotency_key = 'same-key'));
select test.check('all numbers in the project are unique',
  (select count(*) = count(distinct number) from public.tickets where project_id = 'c1000000-0000-0000-0000-000000000001'));
select test.finish();
select 'concurrency: ok' as result;
