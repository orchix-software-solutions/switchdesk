create schema test;

create table test.failures (label text, detail text);
create table test.ids (name text primary key, id uuid not null);

create function test.run(p_role text, p_uid uuid, p_sql text)
returns table (affected bigint, err_code text, err_message text)
language plpgsql
as $$
declare
  v_n bigint;
begin
  perform set_config('request.jwt.claims', coalesce(json_build_object('sub', p_uid)::text, ''), true);
  execute format('set local role %I', p_role);
  begin
    execute p_sql;
    get diagnostics v_n = row_count;
    affected := v_n;
    err_code := null;
    err_message := null;
  exception when others then
    affected := null;
    err_code := SQLSTATE;
    err_message := SQLERRM;
  end;
  execute 'reset role';
  perform set_config('request.jwt.claims', '', true);
  return next;
end;
$$;

create function test.expect(p_label text, p_role text, p_who text, p_sql text, p_expect text)
returns void
language plpgsql
as $$
declare
  r record;
  v_sql text := p_sql;
  v_uid uuid;
  v_got text;
begin
  for r in select name, id from test.ids loop
    v_sql := replace(v_sql, '{' || r.name || '}', r.id::text);
  end loop;
  select id into v_uid from test.ids where name = p_who;
  select * into r from test.run(p_role, v_uid, v_sql);
  v_got := case when r.err_code is null then 'rows:' || r.affected else 'err:' || r.err_code end;
  if v_got <> p_expect then
    insert into test.failures values (p_label, format('expected %s, got %s (%s) for: %s', p_expect, v_got, r.err_message, v_sql));
  end if;
end;
$$;

create function test.check(p_label text, p_ok boolean, p_detail text default '')
returns void
language plpgsql
as $$
begin
  if p_ok is not true then
    insert into test.failures values (p_label, p_detail);
  end if;
end;
$$;

create function test.finish()
returns void
language plpgsql
as $$
declare
  v_count integer;
  v_text text;
begin
  select count(*), string_agg('  FAIL ' || label || ': ' || detail, E'\n') into v_count, v_text from test.failures;
  if v_count > 0 then
    raise exception E'% failure(s)\n%', v_count, v_text;
  end if;
end;
$$;
