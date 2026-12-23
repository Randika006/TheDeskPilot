-- The owners of DeskPilot ("superadmins"), and what they can do: see numbers,
-- pause a company, and switch its AI off.
--
-- A superadmin is not a role in a company. private.my_role() doesn't know them,
-- so they can't read anybody's tickets.

------------------------------------------------------------------------------
-- Tables
------------------------------------------------------------------------------

-- People are added here only by hand, in the database. No page can do it.
create table public.platform_admins (
  user_id uuid primary key references auth.users (id),
  created_at timestamptz not null default now()
);
alter table public.platform_admins enable row level security; -- no rules: nobody reads it
revoke all on public.platform_admins from anon, authenticated;

-- Admins can still change only the name of their company.
alter table public.companies
  add column paused_at timestamptz, -- empty means that it works normally
  add column pause_reason text check (length(pause_reason) <= 300),
  add column ai_enabled boolean not null default true;

------------------------------------------------------------------------------
-- A paused company is closed
------------------------------------------------------------------------------

create function private.is_paused(p_company_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.companies where id = p_company_id and paused_at is not null)
$$;

-- Nobody has a role in a paused company. Almost every security rule asks this
-- function, so they all close together.
create or replace function private.my_role(p_company_id uuid)
returns public.member_role
language sql stable security definer set search_path = ''
as $$
  select m.role from public.memberships m join public.companies c on c.id = m.company_id
  where m.company_id = p_company_id and m.user_id = auth.uid() and m.is_active and c.paused_at is null
$$;

-- Some functions look at memberships themselves. This stops them from writing.
create function private.stop_when_paused()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if private.is_paused(new.company_id) then
    raise exception 'This company is paused' using errcode = '42501';
  end if;
  return new;
end
$$;

create trigger stop_when_paused before insert or update on public.memberships
  for each row execute function private.stop_when_paused();
create trigger stop_when_paused before insert or update on public.tickets
  for each row execute function private.stop_when_paused();
create trigger stop_when_paused before insert on public.messages
  for each row execute function private.stop_when_paused();

-- Same as before, and also tells the website that a company is paused.
drop function public.get_company(text);
create function public.get_company(p_slug text)
returns table (id uuid, name text, slug text, is_paused boolean)
language sql stable security definer set search_path = ''
as $$
  select c.id, c.name, c.slug, c.paused_at is not null from public.companies c where c.slug = p_slug
$$;

create or replace function public.get_help_articles(p_slug text)
returns table (id uuid, title text, body text)
language sql stable security definer set search_path = ''
as $$
  select a.id, a.title, a.body
  from public.articles a join public.companies c on c.id = a.company_id
  where c.slug = p_slug and a.is_public and c.paused_at is null
  order by a.title
$$;

create or replace function public.my_invitation(p_company_id uuid)
returns public.member_role
language sql stable security definer set search_path = ''
as $$
  select (private.open_invitation(p_company_id)).role where not private.is_paused(p_company_id)
$$;

create or replace function private.may_upload(p_path text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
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

-- The AI also stops when a superadmin switches it off for this company.
create or replace function public.ai_allowed(p_company_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select count(*) filter (where company_id = p_company_id) < 300 and count(*) < 1000
    and exists (select 1 from public.companies where id = p_company_id and ai_enabled and paused_at is null)
  from public.ai_calls where created_at > now() - interval '1 hour'
$$;

-- The every-minute check leaves paused companies alone. Without this, one
-- paused company would stop the check for everybody.
create or replace function private.assign_free_tickets()
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_company_id uuid;
  v_ticket_id uuid;
  v_old_owner uuid;
begin
  for v_company_id, v_ticket_id, v_old_owner in
    select t.company_id, t.id, t.assigned_to
    from public.tickets t
    left join public.memberships m
      on m.company_id = t.company_id and m.user_id = t.assigned_to and m.is_active and m.role <> 'customer'
    where t.status in ('new', 'open') and m.id is null and not private.is_paused(t.company_id)
    order by t.company_id, t.reply_due_at
  loop
    perform 1 from public.companies where id = v_company_id for no key update;
    -- Again, because a superadmin may have paused it while we waited for the lock.
    if not private.is_paused(v_company_id) then
      perform private.auto_assign(v_ticket_id, v_old_owner);
    end if;
  end loop;
end
$$;

create or replace function private.close_old_tickets()
returns void
language sql security definer set search_path = ''
as $$
  update public.tickets set status = 'closed', updated_at = now()
  where status = 'solved' and solved_at < now() - interval '7 days' and not private.is_paused(company_id)
$$;

create or replace function private.check_deadlines()
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_ticket public.tickets;
begin
  for v_ticket in
    with late as (
      select id, case
        when now() >= waiting_since + (reply_due_at - waiting_since) * 2 then 3
        when now() >= reply_due_at then 2
        when now() >= waiting_since + (reply_due_at - waiting_since) * 0.8 then 1
        else 0
      end as level
      from public.tickets
      where reply_due_at is not null and not private.is_paused(company_id)
      for update skip locked
    )
    update public.tickets t set escalation_level = late.level
    from late where late.id = t.id and late.level > t.escalation_level
    returning t.*
  loop
    if v_ticket.escalation_level = 3 then
      perform private.alert_role(v_ticket, 'admin', 'very_late');
    elsif v_ticket.escalation_level = 2 then
      perform private.alert_role(v_ticket, 'team_leader', 'overdue');
    else
      insert into public.alerts (company_id, user_id, ticket_id, kind)
      select m.company_id, m.user_id, v_ticket.id, 'due_soon'
      from public.memberships m
      where m.company_id = v_ticket.company_id and m.user_id = v_ticket.assigned_to
        and m.is_active and m.role <> 'customer';
      -- Nobody has the ticket, or the person who had it has left.
      if not found then
        perform private.alert_role(v_ticket, 'team_leader', 'due_soon');
      end if;
    end if;
  end loop;
end
$$;

------------------------------------------------------------------------------
-- Who is a superadmin
------------------------------------------------------------------------------

-- Being on the list is not enough. The login must also have used a code from an
-- authenticator app. Supabase writes that in the login as "aal2".
create function private.is_platform_admin()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce(auth.jwt() ->> 'aal', '') = 'aal2'
    and exists (select 1 from public.platform_admins where user_id = auth.uid())
$$;

-- Every platform_... function starts with this.
create function private.require_platform_admin()
returns void
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.is_platform_admin() then
    raise exception 'Only for superadmins' using errcode = '42501';
  end if;
end
$$;

-- What the page should show: nothing, a question for the code, or the panel.
create function public.platform_access()
returns text
language sql stable security definer set search_path = ''
as $$
  select case
    when private.is_platform_admin() then 'open'
    when exists (select 1 from public.platform_admins where user_id = auth.uid()) then 'needs_code'
    else 'none'
  end
$$;

------------------------------------------------------------------------------
-- What superadmins see: numbers and the companies' admins. Never a customer,
-- a title or a message.
------------------------------------------------------------------------------

create function public.platform_overview()
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_month timestamptz := now() - interval '30 days';
begin
  perform private.require_platform_admin();
  return jsonb_build_object(
    'companies', (select count(*) from public.companies),
    'new_companies', (select count(*) from public.companies where created_at >= v_month),
    'paused', (select count(*) from public.companies where paused_at is not null),
    'people', (select count(distinct user_id) from public.memberships where is_active),
    'tickets', (select count(*) from public.tickets where created_at >= v_month),
    'ai_calls', (select count(*) from public.ai_calls where created_at >= v_month),
    'ai_failed', (select count(*) from public.ai_calls where created_at >= v_month and error is not null),
    'emails_today', (select count(*) from public.email_log where created_at > now() - interval '1 day')
  );
end
$$;

create function public.platform_companies(p_search text, p_page integer)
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
  where strpos(lower(c.name || ' ' || c.slug), lower(trim(p_search))) > 0
  order by c.created_at desc, c.id
  limit 51 offset (greatest(p_page, 1) - 1) * 50; -- one too many, to know if there is another page
end
$$;

-- One company, or empty if it doesn't exist.
create function public.platform_company(p_company_id uuid)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_month timestamptz := now() - interval '30 days';
begin
  perform private.require_platform_admin();
  return (
    select jsonb_build_object(
      'id', c.id, 'name', c.name, 'slug', c.slug, 'created_at', c.created_at,
      'paused_at', c.paused_at, 'pause_reason', c.pause_reason, 'ai_enabled', c.ai_enabled,
      'admins', (
        select coalesce(jsonb_agg(jsonb_build_object('name', m.full_name, 'email', u.email) order by m.full_name), '[]')
        from public.memberships m join auth.users u on u.id = m.user_id
        where m.company_id = c.id and m.role = 'admin' and m.is_active
      ),
      'staff', (select count(*) from public.memberships m where m.company_id = c.id and m.role <> 'customer' and m.is_active),
      'customers', (select count(*) from public.memberships m where m.company_id = c.id and m.role = 'customer' and m.is_active),
      'tickets', (select count(*) from public.tickets t where t.company_id = c.id and t.created_at >= v_month),
      'tickets_ever', (select count(*) from public.tickets t where t.company_id = c.id),
      'overdue', (select count(*) from public.tickets t where t.company_id = c.id and t.reply_due_at < now()),
      'last_ticket_at', (select max(t.created_at) from public.tickets t where t.company_id = c.id),
      'emails_today', (select count(*) from public.email_log e where e.company_id = c.id and e.created_at > now() - interval '1 day')
    ) || (
      select jsonb_build_object(
        'ai_calls', count(*), 'ai_failed', count(*) filter (where a.error is not null),
        'ai_tokens', coalesce(sum(a.input_tokens + a.output_tokens), 0)
      )
      from public.ai_calls a where a.company_id = c.id and a.created_at >= v_month
    )
    from public.companies c where c.id = p_company_id
  );
end
$$;

-- What superadmins did: the latest 100, for all companies or for one. The audit
-- log already has it, because every change of a company is written there.
create function public.platform_history(p_company_id uuid default null)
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
      or a.old_data -> 'ai_enabled' is distinct from a.new_data -> 'ai_enabled')
  order by a.id desc limit 100;
end
$$;

------------------------------------------------------------------------------
-- What superadmins can change
------------------------------------------------------------------------------

create function public.platform_set_paused(p_company_id uuid, p_is_paused boolean, p_reason text)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.require_platform_admin();
  if p_is_paused and length(trim(coalesce(p_reason, ''))) < 5 then
    raise exception 'Give a reason' using errcode = '22023';
  end if;

  update public.companies
  set paused_at = case when p_is_paused then coalesce(paused_at, now()) end,
      pause_reason = case when p_is_paused then trim(p_reason) end
  where id = p_company_id;
  if not found then
    raise exception 'Company not found' using errcode = '42501';
  end if;
end
$$;

create function public.platform_set_ai(p_company_id uuid, p_is_enabled boolean)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.require_platform_admin();
  update public.companies set ai_enabled = p_is_enabled where id = p_company_id;
  if not found then
    raise exception 'Company not found' using errcode = '42501';
  end if;
end
$$;

------------------------------------------------------------------------------
-- Who may call which function
------------------------------------------------------------------------------

revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on function private.my_role(uuid), private.is_staff(uuid), private.may_upload(text) to authenticated;

revoke execute on function
  public.get_company(text), public.platform_access(), public.platform_overview(),
  public.platform_companies(text, integer), public.platform_company(uuid), public.platform_history(uuid),
  public.platform_set_paused(uuid, boolean, text), public.platform_set_ai(uuid, boolean)
from public, anon, authenticated;
grant execute on function public.get_company(text) to anon, authenticated;
grant execute on function
  public.platform_access(), public.platform_overview(),
  public.platform_companies(text, integer), public.platform_company(uuid), public.platform_history(uuid),
  public.platform_set_paused(uuid, boolean, text), public.platform_set_ai(uuid, boolean)
to authenticated;
