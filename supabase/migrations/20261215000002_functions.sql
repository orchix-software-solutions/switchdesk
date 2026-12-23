create function public.rate_limit_hit(p_project_id uuid, p_limit integer default 120)
returns table (allowed boolean, retry_after integer)
language plpgsql
set search_path = ''
as $$
declare
  v_now timestamptz := clock_timestamp();
  v_minute timestamptz := date_trunc('minute', v_now);
  v_requests integer;
begin
  insert into public.api_usage as u (project_id, minute, requests)
  values (p_project_id, v_minute, 1)
  on conflict (project_id, minute) do update set requests = u.requests + 1
  returning u.requests into v_requests;

  delete from public.api_usage
  where project_id = p_project_id and minute < v_minute - interval '1 hour';

  allowed := v_requests <= p_limit;
  retry_after := greatest(1, ceil(extract(epoch from (v_minute + interval '1 minute' - v_now)))::integer);
  return next;
end;
$$;

create function public.create_project(
  p_owner_id uuid,
  p_name text,
  p_description text,
  p_api_key text,
  p_secret_hash text,
  p_last_four text
)
returns public.projects
language plpgsql
set search_path = ''
as $$
declare
  v_project public.projects;
begin
  insert into public.projects (owner_id, name, description, api_key)
  values (p_owner_id, p_name, p_description, p_api_key)
  returning * into v_project;

  insert into public.api_secrets (project_id, secret_hash, last_four)
  values (v_project.id, p_secret_hash, p_last_four);

  return v_project;
end;
$$;

create function public.replace_secret(
  p_owner_id uuid,
  p_project_id uuid,
  p_secret_hash text,
  p_last_four text,
  p_expire_old_now boolean
)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_expiry timestamptz := case when p_expire_old_now then now() else now() + interval '24 hours' end;
  v_id uuid;
begin
  perform 1 from public.projects
    where id = p_project_id and owner_id = p_owner_id
    for update;
  if not found then
    raise exception 'project not found' using errcode = 'P0002';
  end if;

  update public.api_secrets
    set expires_at = v_expiry
    where project_id = p_project_id and (expires_at is null or expires_at > v_expiry);

  insert into public.api_secrets (project_id, secret_hash, last_four)
  values (p_project_id, p_secret_hash, p_last_four)
  returning id into v_id;

  return v_id;
end;
$$;

revoke execute on function public.rate_limit_hit(uuid, integer) from public, anon, authenticated;
revoke execute on function public.create_project(uuid, text, text, text, text, text) from public, anon, authenticated;
revoke execute on function public.replace_secret(uuid, uuid, text, text, boolean) from public, anon, authenticated;

grant execute on function public.rate_limit_hit(uuid, integer) to service_role;
grant execute on function public.create_project(uuid, text, text, text, text, text) to service_role;
grant execute on function public.replace_secret(uuid, uuid, text, text, boolean) to service_role;
