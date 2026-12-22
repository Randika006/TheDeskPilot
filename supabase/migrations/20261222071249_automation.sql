-- Problem categories, urgency, fair assignment, reply deadlines and alerts.
--
-- Nobody has to remember anything: a new ticket gets an agent and a deadline by
-- itself, and private.every_minute() warns people when a customer waits too long.

create type public.ticket_priority as enum ('low', 'medium', 'high', 'urgent');

create type public.alert_kind as enum (
  'assigned',  -- you got a ticket
  'no_agent',  -- a new ticket came in and nobody was available
  'due_soon',  -- 80% of the reply time has passed
  'overdue',   -- the reply time has passed
  'very_late'  -- twice the reply time has passed
);

------------------------------------------------------------------------------
-- Tables
------------------------------------------------------------------------------

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id),
  name text not null check (length(trim(name)) between 2 and 60),
  -- How urgent a ticket in this category is at first. Staff can change it.
  priority public.ticket_priority not null default 'medium',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (company_id, id)
);
create unique index categories_name_idx on public.categories (company_id, lower(name));

-- Which agents handle which category.
create table public.agent_categories (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null,
  category_id uuid not null,
  user_id uuid not null,
  unique (company_id, category_id, user_id),
  foreign key (company_id, category_id) references public.categories (company_id, id),
  foreign key (company_id, user_id) references public.memberships (company_id, user_id)
);
create index agent_categories_user_idx on public.agent_categories (company_id, user_id);

-- How fast a customer must get a reply.
create table public.reply_rules (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id),
  priority public.ticket_priority not null,
  reply_minutes integer not null check (reply_minutes between 1 and 43200), -- up to 30 days
  unique (company_id, priority)
);

create table public.alerts (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null,
  user_id uuid not null,
  ticket_id uuid not null,
  kind public.alert_kind not null,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  foreign key (company_id, user_id) references public.memberships (company_id, user_id),
  foreign key (company_id, ticket_id) references public.tickets (company_id, id)
);
create index alerts_user_idx on public.alerts (company_id, user_id, created_at desc);
create index alerts_ticket_idx on public.alerts (company_id, ticket_id);

-- An agent on a break or on leave gets no new tickets.
alter table public.memberships add column is_available boolean not null default true;

alter table public.tickets
  add column category_id uuid,
  add column priority public.ticket_priority not null default 'medium',
  add column assigned_at timestamptz,
  add column waiting_since timestamptz, -- when the customer started waiting for a reply
  add column reply_due_at timestamptz,
  add column escalation_level smallint not null default 0, -- 1 due soon, 2 overdue, 3 very late
  add foreign key (company_id, category_id) references public.categories (company_id, id);
create index tickets_category_idx on public.tickets (company_id, category_id);
create index tickets_due_idx on public.tickets (reply_due_at) where reply_due_at is not null;

------------------------------------------------------------------------------
-- Every company starts with sensible settings, which its admin can change
------------------------------------------------------------------------------

create function private.add_default_settings(p_company_id uuid)
returns void
language sql security definer set search_path = ''
as $$
  insert into public.reply_rules (company_id, priority, reply_minutes) values
    (p_company_id, 'urgent', 30), (p_company_id, 'high', 120),
    (p_company_id, 'medium', 480), (p_company_id, 'low', 1440);
  insert into public.categories (company_id, name, priority) values
    (p_company_id, 'Service not working', 'urgent'), (p_company_id, 'Order or delivery', 'high'),
    (p_company_id, 'Bill or payment', 'medium'), (p_company_id, 'Question', 'low');
$$;

create function private.on_new_company()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.add_default_settings(new.id);
  return null;
end
$$;

create trigger default_settings after insert on public.companies
  for each row execute function private.on_new_company();

-- Companies that already exist.
select private.add_default_settings(id) from public.companies;

------------------------------------------------------------------------------
-- The reply clock. It lives in one trigger, so every way of changing a ticket
-- keeps it right.
------------------------------------------------------------------------------

create function private.keep_reply_clock()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.status in ('new', 'open') then
    -- The customer is waiting. A second message from them doesn't restart the clock.
    new.waiting_since := coalesce(new.waiting_since, now());

    if new.reply_due_at is null or (tg_op = 'UPDATE' and new.priority <> old.priority) then
      new.reply_due_at := new.waiting_since + (
        select make_interval(mins => r.reply_minutes) from public.reply_rules r
        where r.company_id = new.company_id and r.priority = new.priority
      );
      new.escalation_level := 0;
    end if;
  else
    new.waiting_since := null;
    new.reply_due_at := null;
    new.escalation_level := 0;
  end if;

  if tg_op = 'UPDATE' and new.assigned_to is distinct from old.assigned_to then
    new.assigned_at := now();
  end if;
  return new;
end
$$;

create trigger reply_clock before insert or update on public.tickets
  for each row execute function private.keep_reply_clock();

-- Start the clock on tickets that already exist.
update public.tickets set status = status;

------------------------------------------------------------------------------
-- Fair assignment
------------------------------------------------------------------------------

-- Chooses the agent for a ticket:
--   1. Available agents who handle the category. If there are none, any available agent.
--   2. The one with the least work. An urgent ticket counts as 4, high 3, medium 2, low 1.
--   3. If equal, the one who has gone longest without a new ticket.
create function private.pick_agent(p_company_id uuid, p_category_id uuid)
returns uuid
language sql stable security definer set search_path = ''
as $$
  select m.user_id
  from public.memberships m
  left join public.tickets t
    on t.company_id = m.company_id and t.assigned_to = m.user_id
  where m.company_id = p_company_id and m.role = 'agent' and m.is_active and m.is_available
  group by m.user_id
  order by
    exists (
      select 1 from public.agent_categories c
      where c.company_id = p_company_id and c.category_id = p_category_id and c.user_id = m.user_id
    ) desc,
    coalesce(sum(case t.priority when 'urgent' then 4 when 'high' then 3 when 'medium' then 2 when 'low' then 1 end)
      filter (where t.status in ('new', 'open', 'waiting')), 0),
    max(t.assigned_at) nulls first,
    m.user_id
  limit 1
$$;

-- Lock the company before calling this. Then two tickets that arrive together
-- are assigned one after the other, and each sees the other's result.
-- p_old_owner is who had the ticket when we decided to assign it. If someone
-- took it in the meantime, it stays with them.
create function private.auto_assign(p_ticket_id uuid, p_old_owner uuid default null)
returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  v_agent uuid;
begin
  select private.pick_agent(company_id, category_id) into v_agent
  from public.tickets where id = p_ticket_id;

  if v_agent is not null then
    update public.tickets set assigned_to = v_agent
    where id = p_ticket_id and assigned_to is not distinct from p_old_owner;
  end if;
  return v_agent is not null;
end
$$;

------------------------------------------------------------------------------
-- Alerts
------------------------------------------------------------------------------

-- Alerts everyone with this role. If a company has no team leader, its admins
-- are alerted instead, so an alert is never lost.
create function private.alert_role(p_ticket public.tickets, p_role public.member_role, p_kind public.alert_kind)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.alerts (company_id, user_id, ticket_id, kind)
  select p_ticket.company_id, m.user_id, p_ticket.id, p_kind
  from public.memberships m
  where m.company_id = p_ticket.company_id and m.role = p_role and m.is_active;

  if not found and p_role = 'team_leader' then
    perform private.alert_role(p_ticket, 'admin', p_kind);
  end if;
end
$$;

create function private.alert_new_owner()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  -- People who take a ticket themselves already know.
  if new.assigned_to is distinct from auth.uid() then
    insert into public.alerts (company_id, user_id, ticket_id, kind)
    values (new.company_id, new.assigned_to, new.id, 'assigned');
  end if;
  return null;
end
$$;

create trigger alert_new_owner after update on public.tickets
  for each row
  when (new.assigned_to is not null and new.assigned_to is distinct from old.assigned_to)
  execute function private.alert_new_owner();

------------------------------------------------------------------------------
-- The every-minute check
------------------------------------------------------------------------------

-- Warns people about customers who are waiting. escalation_level remembers what
-- was already sent, so running this twice never sends the same alert again.
create function private.check_deadlines()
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
      where reply_due_at is not null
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
    elsif v_ticket.assigned_to is null then
      perform private.alert_role(v_ticket, 'team_leader', 'due_soon');
    else
      insert into public.alerts (company_id, user_id, ticket_id, kind)
      values (v_ticket.company_id, v_ticket.assigned_to, v_ticket.id, 'due_soon');
    end if;
  end loop;
end
$$;

-- Finds an agent for waiting tickets that have none, for example because
-- everyone was away, or because their agent has left the company.
create function private.assign_free_tickets()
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
    left join public.memberships m on m.company_id = t.company_id and m.user_id = t.assigned_to
    where t.status in ('new', 'open') and coalesce(m.is_active, false) = false
    order by t.company_id, t.reply_due_at
  loop
    perform 1 from public.companies where id = v_company_id for no key update;
    perform private.auto_assign(v_ticket_id, v_old_owner);
  end loop;
end
$$;

create function private.close_old_tickets()
returns void
language sql security definer set search_path = ''
as $$
  update public.tickets set status = 'closed', updated_at = now()
  where status = 'solved' and solved_at < now() - interval '7 days'
$$;

create function private.every_minute()
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.assign_free_tickets();
  perform private.check_deadlines();
  perform private.close_old_tickets();
end
$$;

------------------------------------------------------------------------------
-- Security rules
------------------------------------------------------------------------------

alter table public.categories enable row level security;
alter table public.agent_categories enable row level security;
alter table public.reply_rules enable row level security;
alter table public.alerts enable row level security;

revoke all on public.categories, public.agent_categories, public.reply_rules, public.alerts
  from anon, authenticated;
grant select on public.categories, public.agent_categories, public.reply_rules, public.alerts to authenticated;
grant update (read_at) on public.alerts to authenticated;

-- Customers choose a category when they report a problem.
create policy "Members see categories" on public.categories
  for select to authenticated using (private.my_role(company_id) is not null);
create policy "Staff see who handles what" on public.agent_categories
  for select to authenticated using (private.is_staff(company_id));
create policy "Staff see reply rules" on public.reply_rules
  for select to authenticated using (private.is_staff(company_id));
create policy "People see their own alerts" on public.alerts
  for select to authenticated
  using (user_id = (select auth.uid()) and private.is_staff(company_id));
create policy "People mark their own alerts as read" on public.alerts
  for update to authenticated
  using (user_id = (select auth.uid()) and private.is_staff(company_id))
  with check (user_id = (select auth.uid()));

------------------------------------------------------------------------------
-- Actions
------------------------------------------------------------------------------

-- Reporting a problem now takes a category, which sets the urgency, and gives
-- the ticket to an agent straight away.
drop function public.create_ticket(uuid, text, text, jsonb);
create function public.create_ticket(
  p_company_id uuid, p_subject text, p_body text, p_files jsonb default '[]', p_category_id uuid default null
)
returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  v_member public.memberships;
  v_category public.categories;
  v_ticket public.tickets;
  v_message_id uuid;
begin
  select * into v_member from public.memberships
  where company_id = p_company_id and user_id = auth.uid() and is_active;

  if v_member.role is distinct from 'customer' then
    raise exception 'Only customers can report a problem' using errcode = '42501';
  end if;

  if p_category_id is not null then
    select * into v_category from public.categories
    where company_id = p_company_id and id = p_category_id and is_active;
    if not found then
      raise exception 'Choose a category' using errcode = '22023';
    end if;
  end if;

  -- Lock the company, so two tickets at the same moment get different numbers
  -- and are shared fairly. "No key" lets others still write to the audit log.
  perform 1 from public.companies where id = p_company_id for no key update;

  insert into public.tickets (company_id, number, subject, customer_id, category_id, priority)
  values (
    p_company_id,
    (select coalesce(max(number), 0) + 1 from public.tickets where company_id = p_company_id),
    trim(p_subject), auth.uid(), v_category.id, coalesce(v_category.priority, 'medium')
  )
  returning * into v_ticket;

  insert into public.messages (company_id, ticket_id, author_id, author_name, from_staff, body)
  values (p_company_id, v_ticket.id, auth.uid(), v_member.full_name, false, trim(p_body))
  returning id into v_message_id;

  perform private.attach_files(p_company_id, v_message_id, p_files);

  if not private.auto_assign(v_ticket.id) then
    perform private.alert_role(v_ticket, 'team_leader', 'no_agent');
  end if;
  return v_ticket.number;
end
$$;

-- Staff correct the category or the urgency.
create function public.set_ticket_details(p_ticket_id uuid, p_category_id uuid, p_priority public.ticket_priority)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  update public.tickets set category_id = p_category_id, priority = p_priority, updated_at = now()
  where id = p_ticket_id and private.is_staff(company_id);

  if not found then
    raise exception 'Ticket not found' using errcode = '42501';
  end if;
end
$$;

create function public.set_availability(p_company_id uuid, p_is_available boolean)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not private.is_staff(p_company_id) then
    raise exception 'Only staff can do this' using errcode = '42501';
  end if;
  update public.memberships set is_available = p_is_available
  where company_id = p_company_id and user_id = auth.uid();
end
$$;

-- Adds a category, or changes one if p_category_id is given.
create function public.save_category(
  p_company_id uuid, p_category_id uuid, p_name text, p_priority public.ticket_priority, p_is_active boolean, p_agent_ids uuid[]
)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_id uuid := p_category_id;
begin
  if private.my_role(p_company_id) is distinct from 'admin' then
    raise exception 'Only admins can change settings' using errcode = '42501';
  end if;

  if v_id is null then
    insert into public.categories (company_id, name, priority, is_active)
    values (p_company_id, trim(p_name), p_priority, p_is_active)
    returning id into v_id;
  else
    update public.categories set name = trim(p_name), priority = p_priority, is_active = p_is_active
    where id = v_id and company_id = p_company_id;
    if not found then
      raise exception 'Category not found' using errcode = '42501';
    end if;
  end if;

  delete from public.agent_categories
  where company_id = p_company_id and category_id = v_id and user_id <> all (p_agent_ids);
  insert into public.agent_categories (company_id, category_id, user_id)
  select p_company_id, v_id, m.user_id from public.memberships m
  where m.company_id = p_company_id and m.user_id = any (p_agent_ids) and m.role = 'agent'
  on conflict do nothing;
end
$$;

-- New times count from the next time a customer starts waiting.
create function public.save_reply_rules(p_company_id uuid, p_urgent integer, p_high integer, p_medium integer, p_low integer)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if private.my_role(p_company_id) is distinct from 'admin' then
    raise exception 'Only admins can change settings' using errcode = '42501';
  end if;

  update public.reply_rules
  set reply_minutes = case priority
    when 'urgent' then p_urgent when 'high' then p_high when 'medium' then p_medium else p_low
  end
  where company_id = p_company_id;
end
$$;

------------------------------------------------------------------------------
-- Audit log
------------------------------------------------------------------------------

drop trigger audit_change on public.tickets;
create trigger audit_change after update on public.tickets
  for each row
  when (
    old.status is distinct from new.status or old.assigned_to is distinct from new.assigned_to
    or old.category_id is distinct from new.category_id or old.priority is distinct from new.priority
    or new.escalation_level > old.escalation_level
  )
  execute function private.write_audit_log();

-- Not for the default settings that a new company gets by itself.
create trigger audit after insert or update or delete on public.categories
  for each row when (pg_trigger_depth() = 0) execute function private.write_audit_log();
create trigger audit after insert or update or delete on public.agent_categories
  for each row execute function private.write_audit_log();
create trigger audit after update or delete on public.reply_rules
  for each row execute function private.write_audit_log();

alter publication supabase_realtime add table public.alerts;

------------------------------------------------------------------------------
-- Who may call which function
------------------------------------------------------------------------------

revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on function private.my_role(uuid), private.is_staff(uuid) to authenticated;

revoke execute on function
  public.create_ticket(uuid, text, text, jsonb, uuid),
  public.set_ticket_details(uuid, uuid, public.ticket_priority),
  public.set_availability(uuid, boolean),
  public.save_category(uuid, uuid, text, public.ticket_priority, boolean, uuid[]),
  public.save_reply_rules(uuid, integer, integer, integer, integer)
from public, anon, authenticated;

grant execute on function
  public.create_ticket(uuid, text, text, jsonb, uuid),
  public.set_ticket_details(uuid, uuid, public.ticket_priority),
  public.set_availability(uuid, boolean),
  public.save_category(uuid, uuid, text, public.ticket_priority, boolean, uuid[]),
  public.save_reply_rules(uuid, integer, integer, integer, integer)
to authenticated;
