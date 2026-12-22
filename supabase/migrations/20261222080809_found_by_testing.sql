-- Fixes for problems that we found by attacking and testing our own system.
-- Each one has a test in supabase/tests/found-by-testing.test.ts

------------------------------------------------------------------------------
-- Invitations
------------------------------------------------------------------------------

-- An invitation counts only while the admin who sent it is still an admin, and
-- never for someone whose access was switched off.
create function private.open_invitation(p_company_id uuid)
returns public.invitations
language sql stable security definer set search_path = ''
as $$
  select i from public.invitations i join auth.users u on i.email = lower(u.email)
  where u.id = auth.uid() and u.email_confirmed_at is not null
    and i.company_id = p_company_id and i.accepted_at is null and i.expires_at > now()
    and exists (
      select 1 from public.memberships m
      where m.company_id = i.company_id and m.user_id = i.invited_by and m.role = 'admin' and m.is_active
    )
    and not exists (
      select 1 from public.memberships m
      where m.company_id = i.company_id and m.user_id = u.id and not m.is_active
    )
$$;

create or replace function public.my_invitation(p_company_id uuid)
returns public.member_role
language sql stable security definer set search_path = ''
as $$
  select (private.open_invitation(p_company_id)).role
$$;

create or replace function public.accept_invitation(p_company_id uuid, p_full_name text)
returns public.member_role
language plpgsql security definer set search_path = ''
as $$
declare
  v_role public.member_role;
begin
  update public.invitations set accepted_at = now()
  where id = (private.open_invitation(p_company_id)).id and accepted_at is null
  returning role into v_role;

  if v_role is null then
    raise exception 'No open invitation was found for your email' using errcode = '42501';
  end if;

  insert into public.memberships (company_id, user_id, role, full_name)
  values (p_company_id, auth.uid(), v_role, trim(p_full_name))
  on conflict (company_id, user_id) do update set role = excluded.role;

  return v_role;
end
$$;

create function private.check_invitation()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if exists (
    select 1 from public.memberships m join auth.users u on u.id = m.user_id
    where m.company_id = new.company_id and lower(u.email) = new.email and (m.role <> 'customer' or not m.is_active)
  ) then
    raise exception 'That person is already on the team' using errcode = 'DP001';
  end if;
  return new;
end
$$;

create trigger check_invitation before insert on public.invitations
  for each row execute function private.check_invitation();

-- The weaker lock, so that audit log writes don't have to wait (see AGENTS.md).
create or replace function private.keep_one_admin()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if old.role = 'admin' and old.is_active and not (new.role = 'admin' and new.is_active) then
    perform 1 from public.companies where id = old.company_id for no key update;

    if not exists (
      select 1 from public.memberships
      where company_id = old.company_id and role = 'admin' and is_active and id <> old.id
    ) then
      raise exception 'A company must have at least one admin' using errcode = '23514';
    end if;
  end if;
  return new;
end
$$;

------------------------------------------------------------------------------
-- Tickets of people who left the staff
------------------------------------------------------------------------------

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
    where t.status in ('new', 'open') and m.id is null
    order by t.company_id, t.reply_due_at
  loop
    perform 1 from public.companies where id = v_company_id for no key update;
    perform private.auto_assign(v_ticket_id, v_old_owner);
  end loop;
end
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
-- Honest reports
------------------------------------------------------------------------------

-- Changing the urgency moves the deadline. If the old one was already missed,
-- it still counts as late.
create or replace function private.keep_reply_clock()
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
      if tg_op = 'UPDATE' and old.reply_due_at < now() and new.reply_due_at > now() then
        new.late_replies := old.late_replies + 1;
      end if;
    end if;
  else
    if tg_op = 'UPDATE' and old.reply_due_at < now() then
      new.late_replies := old.late_replies + 1;
    end if;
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

create or replace function public.report(p_company_id uuid, p_days integer)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  -- Days start at midnight in Sri Lanka.
  v_first_day date := (now() at time zone 'Asia/Colombo')::date - (least(greatest(p_days, 1), 365) - 1);
  v_from timestamptz := v_first_day::timestamp at time zone 'Asia/Colombo';
  v_result jsonb;
begin
  if coalesce(private.my_role(p_company_id) not in ('team_leader', 'admin'), true) then
    raise exception 'Only team leaders and admins can see reports' using errcode = '42501';
  end if;

  with chosen as (
    select t.*, a.mood, r.stars,
      extract(epoch from (
        select min(m.created_at) from public.messages m
        where m.ticket_id = t.id and m.from_staff and not m.is_internal
      ) - t.created_at) / 60 as first_reply_minutes,
      extract(epoch from t.solved_at - t.created_at) / 60 as solve_minutes,
      (t.late_replies > 0 or t.reply_due_at < now()) as is_late
    from public.tickets t
    left join public.ticket_ai a on a.ticket_id = t.id
    left join public.ratings r on r.ticket_id = t.id
    where t.company_id = p_company_id and t.created_at >= v_from
  )
  select jsonb_build_object(
    'tickets', (select count(*) from chosen),
    'solved', (select count(*) from chosen where status in ('solved', 'closed')),
    'late', (select count(*) from chosen where is_late),
    -- The median is the middle value, so one very slow ticket doesn't spoil it.
    'first_reply_minutes', (select percentile_cont(0.5) within group (order by first_reply_minutes) from chosen),
    'solve_minutes', (select percentile_cont(0.5) within group (order by solve_minutes) from chosen),
    'stars', (select round(avg(stars), 1) from chosen),
    'ratings', (select count(stars) from chosen),
    'days', (
      select jsonb_agg(jsonb_build_object('day', d.day, 'tickets', (
        select count(*) from chosen where (created_at at time zone 'Asia/Colombo')::date = d.day
      )) order by d.day)
      from (select generate_series(v_first_day, (now() at time zone 'Asia/Colombo')::date, interval '1 day')::date as day) d
    ),
    -- Tickets count for whoever has them now. A rating counts for whoever had
    -- the ticket when it was rated.
    'agents', (
      select coalesce(jsonb_agg(row_to_json(x) order by x.solved desc, x.name), '[]') from (
        select m.full_name as name, c.*, s.*
        from public.memberships m
        cross join lateral (
          select count(*) as tickets,
            count(*) filter (where status in ('solved', 'closed')) as solved,
            count(*) filter (where is_late) as late,
            percentile_cont(0.5) within group (order by first_reply_minutes) as first_reply_minutes
          from chosen where assigned_to = m.user_id
        ) c
        cross join lateral (
          select round(avg(r.stars), 1) as stars, count(*) as ratings
          from public.ratings r join chosen on chosen.id = r.ticket_id where r.agent_id = m.user_id
        ) s
        where m.company_id = p_company_id and (c.tickets > 0 or s.ratings > 0)
      ) x
    ),
    'categories', (
      select coalesce(jsonb_agg(row_to_json(x) order by x.unhappy desc, x.tickets desc), '[]') from (
        select coalesce(g.name, 'No category') as name, count(*) as tickets,
          count(*) filter (where c.mood in ('unhappy', 'angry')) as unhappy,
          count(*) filter (where c.mood = 'angry') as angry,
          round(avg(c.stars), 1) as stars, count(c.stars) as ratings
        from chosen c left join public.categories g on g.id = c.category_id
        group by g.id, g.name
      ) x
    ),
    'ai', (
      select jsonb_build_object(
        'sorted', count(*),
        'category_changed', count(*) filter (where c.category_id is distinct from a.applied_category_id and c.category_id is distinct from a.category_id),
        'urgency_changed', count(*) filter (where c.priority <> a.applied_priority and c.priority <> a.priority)
      )
      from chosen c join public.ticket_ai a on a.ticket_id = c.id
    ) || (
      select jsonb_build_object(
        'drafts', count(*),
        'drafts_unchanged', count(*) filter (where d.outcome = 'unchanged'),
        'drafts_edited', count(*) filter (where d.outcome = 'edited')
      )
      from public.ai_drafts d where d.company_id = p_company_id and d.created_at >= v_from
    ) || (
      select jsonb_build_object('calls', count(*), 'failed', count(*) filter (where l.error is not null))
      from public.ai_calls l where l.company_id = p_company_id and l.created_at >= v_from
    )
  ) into v_result;

  return v_result;
end
$$;

------------------------------------------------------------------------------
-- Settings: the page shows only active agents, so change only their categories
------------------------------------------------------------------------------

create or replace function public.save_category(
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

  delete from public.agent_categories c
  using public.memberships m
  where c.company_id = p_company_id and c.category_id = v_id and c.user_id <> all (p_agent_ids)
    and m.company_id = c.company_id and m.user_id = c.user_id and m.role = 'agent' and m.is_active;
  insert into public.agent_categories (company_id, category_id, user_id)
  select p_company_id, v_id, m.user_id from public.memberships m
  where m.company_id = p_company_id and m.user_id = any (p_agent_ids) and m.role = 'agent'
  on conflict do nothing;
end
$$;

------------------------------------------------------------------------------
-- The AI
------------------------------------------------------------------------------

-- Remembers when we last asked the AI to sort a ticket. Two people who open it
-- together don't pay twice, and if the AI is down we wait before trying again.
create table public.ai_claims (
  ticket_id uuid primary key,
  company_id uuid not null,
  claimed_at timestamptz not null default now(),
  foreign key (company_id, ticket_id) references public.tickets (company_id, id)
);
create index ai_claims_ticket_idx on public.ai_claims (company_id, ticket_id);
alter table public.ai_claims enable row level security; -- no rules: nobody reads it
revoke all on public.ai_claims from anon, authenticated;

create or replace function public.ai_get_ticket(p_ticket_id uuid)
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
begin
  if exists (select 1 from public.ticket_ai where ticket_id = p_ticket_id) then
    return null; -- already sorted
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

-- 300 requests an hour for one company, and 1000 for all companies together,
-- because anyone can create a company.
create or replace function public.ai_allowed(p_company_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select count(*) filter (where company_id = p_company_id) < 300 and count(*) < 1000
  from public.ai_calls where created_at > now() - interval '1 hour'
$$;
create index ai_calls_time_idx on public.ai_calls (created_at);

create or replace function public.ai_save_draft(p_ticket_id uuid, p_user_id uuid)
returns uuid
language sql security definer set search_path = ''
as $$
  insert into public.ai_drafts (company_id, ticket_id, user_id)
  select t.company_id, t.id, m.user_id
  from public.tickets t
  join public.memberships m on m.company_id = t.company_id and m.user_id = p_user_id and m.is_active and m.role <> 'customer'
  where t.id = p_ticket_id
  returning id
$$;

------------------------------------------------------------------------------
-- Limits
------------------------------------------------------------------------------

create function private.limit_companies()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.role = 'admin' and (
    select count(*) from public.memberships m join public.companies c on c.id = m.company_id
    where m.user_id = new.user_id and m.role = 'admin' and c.created_at > now() - interval '1 day' and c.id <> new.company_id
  ) >= 5 then
    raise exception 'Too many companies in one day' using errcode = '54000';
  end if;
  return new;
end
$$;

create trigger limit_companies before insert on public.memberships
  for each row execute function private.limit_companies();

create function private.limit_messages()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if not new.from_staff and (
    select count(*) from public.messages
    where company_id = new.company_id and author_id = new.author_id and created_at > now() - interval '1 hour'
  ) >= 60 then
    raise exception 'Too many messages in one hour' using errcode = '54000';
  end if;
  return new;
end
$$;

create trigger limit_messages before insert on public.messages
  for each row execute function private.limit_messages();

-- Files are stored as <company id>/<person's id>/<random name>.
create function private.may_upload(p_path text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.memberships m
    where m.company_id::text = (storage.foldername(p_path))[1]
      and m.user_id = auth.uid() and m.is_active
      and (storage.foldername(p_path))[2] = m.user_id::text
      and (
        select count(*) from storage.objects o
        where o.bucket_id = 'attachments' and starts_with(o.name, m.company_id || '/' || m.user_id || '/')
          and o.created_at > now() - interval '1 hour'
      ) < 40
  )
$$;

drop policy "Members upload into their own folder" on storage.objects;
create policy "Members upload into their own folder" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'attachments' and private.may_upload(name));

------------------------------------------------------------------------------
-- Who may call which function. "Create or replace" keeps the permissions of
-- the functions that existed before.
------------------------------------------------------------------------------

revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on function private.my_role(uuid), private.is_staff(uuid), private.may_upload(text) to authenticated;
