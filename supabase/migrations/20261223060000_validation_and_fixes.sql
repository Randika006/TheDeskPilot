-- Fixes from the second round of reviews: text that the database checks itself,
-- a limit on login emails, and smaller corrections for pausing and the AI.
-- Each part has tests in supabase/tests/validation.test.ts or platform.test.ts.

------------------------------------------------------------------------------
-- Text is stored clean
------------------------------------------------------------------------------

-- Removes empty space at both ends. Postgres trim() removes only spaces, so a
-- name made of new lines or tabs used to pass the rules.
create function private.clean(p_text text)
returns text
language sql immutable set search_path = ''
as $$
  select regexp_replace(
    p_text,
    '^[\s\u00a0\u2000-\u200b\u2028\u2029\u3000\ufeff]+|[\s\u00a0\u2000-\u200b\u2028\u2029\u3000\ufeff]+$',
    '', 'g'
  )
$$;

-- Cleans the columns named in the trigger. It works for every way in: our
-- functions, and also a direct call to Supabase with the public key.
create function private.clean_text_columns()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_column text;
begin
  foreach v_column in array tg_argv loop
    new := jsonb_populate_record(new, jsonb_build_object(v_column, private.clean(to_jsonb(new) ->> v_column)));
  end loop;
  return new;
end
$$;

create trigger clean_text before insert or update on public.companies
  for each row execute function private.clean_text_columns('name', 'pause_reason');
create trigger clean_text before insert or update on public.memberships
  for each row execute function private.clean_text_columns('full_name');
create trigger clean_text before insert or update on public.invitations
  for each row execute function private.clean_text_columns('email');
create trigger clean_text before insert or update on public.tickets
  for each row execute function private.clean_text_columns('subject');
create trigger clean_text before insert on public.messages
  for each row execute function private.clean_text_columns('body');
create trigger clean_text before insert or update on public.categories
  for each row execute function private.clean_text_columns('name');
create trigger clean_text before insert or update on public.articles
  for each row execute function private.clean_text_columns('title', 'body');

-- The rules now also limit the stored length. Before, a name of "ab" followed by
-- 100,000 spaces passed, because only the trimmed length was checked.
alter table public.companies
  drop constraint companies_name_check,
  add constraint companies_name_check check (name = private.clean(name) and length(name) between 2 and 80),
  drop constraint companies_pause_reason_check,
  add constraint companies_pause_reason_check
    check (pause_reason = private.clean(pause_reason) and length(pause_reason) between 5 and 300);
alter table public.memberships
  drop constraint memberships_full_name_check,
  add constraint memberships_full_name_check check (full_name = private.clean(full_name) and length(full_name) between 1 and 80);
alter table public.invitations
  drop constraint invitations_email_check,
  add constraint invitations_email_check check (
    email = lower(email) and length(email) <= 254 and email ~ '^[^@\s,<>]+@[^@\s,<>]+\.[^@\s,<>]+$'
  );
alter table public.tickets
  drop constraint tickets_subject_check,
  add constraint tickets_subject_check check (subject = private.clean(subject) and length(subject) between 3 and 150);
alter table public.messages
  drop constraint messages_body_check,
  add constraint messages_body_check check (body = private.clean(body) and length(body) between 1 and 5000);
alter table public.categories
  drop constraint categories_name_check,
  add constraint categories_name_check check (name = private.clean(name) and length(name) between 2 and 60);
alter table public.articles
  drop constraint articles_title_check,
  add constraint articles_title_check check (title = private.clean(title) and length(title) between 3 and 120),
  drop constraint articles_body_check,
  add constraint articles_body_check check (body = private.clean(body) and length(body) between 10 and 4000);
alter table public.attachments
  drop constraint attachments_file_name_check,
  add constraint attachments_file_name_check check (
    file_name = private.clean(file_name) and length(file_name) between 1 and 200 and file_name !~ '[[:cntrl:]]'
  );

-- A file name from the browser: refused if it is empty, and control
-- characters are removed.
create or replace function private.attach_files(p_company_id uuid, p_message_id uuid, p_files jsonb)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_attached integer;
begin
  if jsonb_typeof(p_files) is distinct from 'array' or jsonb_array_length(p_files) > 5 then
    raise exception 'You can attach up to 5 files' using errcode = '22023';
  end if;
  if exists (
    select 1 from jsonb_to_recordset(p_files) as f (path text, name text)
    where private.clean(regexp_replace(coalesce(f.name, ''), '[[:cntrl:]]', '', 'g')) = ''
  ) then
    raise exception 'Every file needs a name' using errcode = '22023';
  end if;

  insert into public.attachments (company_id, message_id, path, file_name, content_type, size_bytes)
  select p_company_id, p_message_id, o.name,
         left(private.clean(regexp_replace(f.name, '[[:cntrl:]]', '', 'g')), 200),
         o.metadata ->> 'mimetype', (o.metadata ->> 'size')::bigint
  from jsonb_to_recordset(p_files) as f (path text, name text)
  join storage.objects o on o.bucket_id = 'attachments' and o.name = f.path
  where starts_with(f.path, p_company_id || '/' || auth.uid() || '/'); -- own uploads only

  get diagnostics v_attached = row_count;
  if v_attached <> jsonb_array_length(p_files) then
    raise exception 'A file was not uploaded correctly' using errcode = '22023';
  end if;
end
$$;

-- Uploads must be exactly <company id>/<person's id>/<random id>, as the site
-- makes them. Deep or very long paths are refused.
create or replace function private.may_upload(p_path text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select p_path ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
    and exists (
      select 1 from public.memberships m
      where m.company_id::text = (storage.foldername(p_path))[1]
        and m.user_id = auth.uid() and m.is_active and not private.is_paused(m.company_id)
        and (storage.foldername(p_path))[2] = m.user_id::text
        and (
          select count(*) from storage.objects o
          where o.bucket_id = 'attachments' and starts_with(o.name, m.company_id || '/' || m.user_id || '/')
            and o.created_at > now() - interval '1 hour'
        ) < 40
    )
$$;

-- Marking an alert as read always means "now". Before, any time was accepted.
create function private.stamp_read_at()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if new.read_at is not null then
    new.read_at := now();
  end if;
  return new;
end
$$;

create trigger stamp_read_at before update on public.alerts
  for each row execute function private.stamp_read_at();

------------------------------------------------------------------------------
-- A limit on login emails
------------------------------------------------------------------------------

-- Every request for a code, an account, a password link, a login or a code
-- check. The email is stored only as a hash. There is no company here, because
-- these happen before anyone belongs to one.
create table public.auth_requests (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('code', 'signup', 'reset', 'login', 'check')),
  email_hash text not null,
  ip text not null,
  created_at timestamptz not null default now()
);
create index auth_requests_email_idx on public.auth_requests (email_hash, kind, created_at);
create index auth_requests_ip_idx on public.auth_requests (ip, kind, created_at);
create index auth_requests_created_idx on public.auth_requests (created_at);

alter table public.auth_requests enable row level security; -- no rules: nobody reads it
revoke all on public.auth_requests from anon, authenticated;

-- "May this person ask again?" It counts the request at the same time. All
-- requests reach Supabase from our server, so Supabase's own limits can't tell
-- visitors apart. This one can, because the site passes each visitor's address.
create function public.allow_auth_request(p_email text, p_ip text, p_kind text)
returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  v_hash text := md5(lower(coalesce(private.clean(p_email), '')));
  v_ip text := left(coalesce(nullif(private.clean(p_ip), ''), 'unknown'), 64);
  v_email_limit integer;
  v_ip_limit integer;
begin
  -- How many in one hour: for one email, and for one internet address. Logins
  -- allow more for one address, because a school or office shares one.
  select l.for_email, l.for_ip into v_email_limit, v_ip_limit
  from (values ('code', 5, 20), ('signup', 3, 10), ('reset', 3, 10), ('login', 10, 60), ('check', 10, 30))
    as l (kind, for_email, for_ip)
  where l.kind = p_kind;
  if not found then
    raise exception 'Unknown kind of request' using errcode = '22023';
  end if;

  -- One at a time, so that requests at the same moment can't pass the limit.
  lock table public.auth_requests in share row exclusive mode;
  delete from public.auth_requests where created_at < now() - interval '1 day';

  if (
    select count(*) from public.auth_requests
    where kind = p_kind and email_hash = v_hash and created_at > now() - interval '1 hour'
  ) >= v_email_limit or (
    select count(*) from public.auth_requests
    where kind = p_kind and ip = v_ip and created_at > now() - interval '1 hour'
  ) >= v_ip_limit then
    return false;
  end if;

  insert into public.auth_requests (kind, email_hash, ip) values (p_kind, v_hash, v_ip);
  return true;
end
$$;

------------------------------------------------------------------------------
-- Pausing
------------------------------------------------------------------------------

-- A person's change to a paused company is refused. A change by the system (no
-- signed-in person: the every-minute check or the AI) is quietly skipped
-- instead, so that a pause can't stop the check for every other company.
create or replace function private.stop_when_paused()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if private.is_paused(new.company_id) then
    if auth.uid() is null then
      return null; -- skip this row only
    end if;
    raise exception 'This company is paused' using errcode = '42501';
  end if;
  return new;
end
$$;

-- When a company opens again, its clocks move forward by the paused time.
-- Otherwise every waiting ticket would be "very late" at once, the reports would
-- blame the company, and solved tickets would close straight away. This is the
-- one place besides keep_reply_clock and check_deadlines that changes the clock.
create or replace function public.platform_set_paused(p_company_id uuid, p_is_paused boolean, p_reason text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_paused_at timestamptz;
begin
  perform private.require_platform_admin();
  if p_is_paused is null then
    raise exception 'Say whether to pause' using errcode = '22023';
  end if;
  if p_is_paused and length(coalesce(private.clean(p_reason), '')) not between 5 and 300 then
    raise exception 'Give a reason with 5 to 300 characters' using errcode = '22023';
  end if;

  select paused_at into v_paused_at from public.companies where id = p_company_id for no key update;
  if not found then
    raise exception 'Company not found' using errcode = '42501';
  end if;

  update public.companies
  set paused_at = case when p_is_paused then coalesce(paused_at, now()) end,
      pause_reason = case when p_is_paused then p_reason end
  where id = p_company_id;

  if not p_is_paused and v_paused_at is not null then
    update public.tickets
    set waiting_since = waiting_since + (now() - v_paused_at),
        reply_due_at = reply_due_at + (now() - v_paused_at)
    where company_id = p_company_id and reply_due_at is not null;

    update public.tickets
    set solved_at = solved_at + (now() - v_paused_at)
    where company_id = p_company_id and status = 'solved';
  end if;
end
$$;

-- Also shows a changed reason.
create or replace function public.platform_history(p_company_id uuid default null)
returns table (id bigint, created_at timestamptz, company text, actor text, action text, table_name text, old_data jsonb, new_data jsonb)
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform private.require_platform_admin();
  return query
  select a.id, a.created_at, c.name, u.email::text, a.action, a.table_name, a.old_data, a.new_data
  from public.audit_log a
  join public.companies c on c.id = a.company_id
  left join auth.users u on u.id = a.actor_id
  where a.table_name = 'companies' and a.action = 'UPDATE' and (p_company_id is null or a.company_id = p_company_id)
    and (a.old_data -> 'paused_at' is distinct from a.new_data -> 'paused_at'
      or a.old_data -> 'pause_reason' is distinct from a.new_data -> 'pause_reason'
      or a.old_data -> 'ai_enabled' is distinct from a.new_data -> 'ai_enabled')
  order by a.id desc limit 100;
end
$$;

------------------------------------------------------------------------------
-- The AI stays quiet when it is switched off
------------------------------------------------------------------------------

-- Returns nothing for a company whose AI is off or that is paused, so the server
-- doesn't claim the ticket, ask the AI, or write a misleading error.
create or replace function public.ai_get_ticket(p_ticket_id uuid)
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.tickets t join public.companies c on c.id = t.company_id
    where t.id = p_ticket_id and c.ai_enabled and c.paused_at is null
  ) or exists (select 1 from public.ticket_ai where ticket_id = p_ticket_id) then
    return null; -- AI off, paused, unknown ticket, or already sorted
  end if;

  insert into public.ai_claims (ticket_id, company_id)
  select id, company_id from public.tickets where id = p_ticket_id
  on conflict (ticket_id) do update set claimed_at = now()
  where ai_claims.claimed_at < now() - interval '2 minutes';
  if not found then
    return null; -- being sorted right now
  end if;

  return (
    select jsonb_build_object(
      'company_id', t.company_id,
      'subject', t.subject,
      'body', (select m.body from public.messages m where m.ticket_id = t.id order by m.created_at limit 1),
      'categories', (
        select coalesce(jsonb_agg(jsonb_build_object('id', g.id, 'name', g.name) order by g.name), '[]')
        from public.categories g where g.company_id = t.company_id and g.is_active
      )
    )
    from public.tickets t where t.id = p_ticket_id
  );
end
$$;

------------------------------------------------------------------------------
-- Pages and searches stay inside sensible limits
------------------------------------------------------------------------------

create or replace function public.get_customers(p_company_id uuid, p_search text, p_page integer)
returns table (id uuid, full_name text, email text, is_active boolean, tickets bigint, created_at timestamptz)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if private.my_role(p_company_id) is distinct from 'admin' then
    raise exception 'Only admins can see the customers' using errcode = '42501';
  end if;

  return query
  select m.id, m.full_name, u.email::text, m.is_active,
    (select count(*) from public.tickets t where t.company_id = p_company_id and t.customer_id = m.user_id),
    m.created_at
  from public.memberships m join auth.users u on u.id = m.user_id
  where m.company_id = p_company_id and m.role = 'customer'
    and strpos(lower(m.full_name || ' ' || u.email), lower(left(coalesce(private.clean(p_search), ''), 150))) > 0
  order by m.full_name, m.id
  limit 51 offset (least(greatest(coalesce(p_page, 1), 1), 1000) - 1) * 50;
end
$$;

create or replace function public.platform_companies(p_search text, p_page integer)
returns table (
  id uuid, name text, slug text, created_at timestamptz, is_paused boolean, ai_enabled boolean,
  staff bigint, customers bigint, tickets bigint, last_ticket_at timestamptz
)
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform private.require_platform_admin();
  return query
  select c.id, c.name, c.slug, c.created_at, c.paused_at is not null, c.ai_enabled, m.staff, m.customers, t.tickets, t.last_at
  from public.companies c
  cross join lateral (
    select count(*) filter (where x.role <> 'customer') as staff, count(*) filter (where x.role = 'customer') as customers
    from public.memberships x where x.company_id = c.id and x.is_active
  ) m
  cross join lateral (
    select count(*) filter (where x.created_at >= now() - interval '30 days') as tickets, max(x.created_at) as last_at
    from public.tickets x where x.company_id = c.id
  ) t
  where strpos(lower(c.name || ' ' || c.slug), lower(left(coalesce(private.clean(p_search), ''), 150))) > 0
  order by c.created_at desc, c.id
  limit 51 offset (least(greatest(coalesce(p_page, 1), 1), 1000) - 1) * 50;
end
$$;

------------------------------------------------------------------------------
-- Who may call which function
------------------------------------------------------------------------------

revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on function private.my_role(uuid), private.is_staff(uuid), private.may_upload(text) to authenticated;
-- The table rules call clean(), and they run as the person who writes.
grant execute on function private.clean(text) to anon, authenticated, service_role;

revoke execute on function public.allow_auth_request(text, text, text) from public, anon, authenticated;
grant execute on function public.allow_auth_request(text, text, text) to anon, authenticated;
