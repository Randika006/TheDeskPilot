-- Fixes from checking the project against the brief.
--
-- 1. Only our server may count login requests. Before, anyone could call
--    allow_auth_request() with someone else's email and use up their limit.
-- 2. Reports: how fast each agent solves tickets, and low ratings by category.
-- 3. When staff change a ticket's category, it moves to an agent who handles
--    that category, if its agent doesn't.
-- 4. An email to the customer when their ticket is solved, so they can rate it.
-- 5. A new AI feature: translating one customer message for staff.

------------------------------------------------------------------------------
-- 1. Login limits: server only
------------------------------------------------------------------------------

revoke execute on function public.allow_auth_request(text, text, text) from public, anon, authenticated;
grant execute on function public.allow_auth_request(text, text, text) to service_role;

------------------------------------------------------------------------------
-- 2. Reports
------------------------------------------------------------------------------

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
            percentile_cont(0.5) within group (order by first_reply_minutes) as first_reply_minutes,
            percentile_cont(0.5) within group (order by solve_minutes) as solve_minutes
          from chosen where assigned_to = m.user_id
        ) c
        cross join lateral (
          select round(avg(r.stars), 1) as stars, count(*) as ratings
          from public.ratings r join chosen on chosen.id = r.ticket_id where r.agent_id = m.user_id
        ) s
        where m.company_id = p_company_id and (c.tickets > 0 or s.ratings > 0)
      ) x
    ),
    -- Unhappy: the AI's reading of the first message, and ratings of 1 or 2.
    -- The ratings still count when the AI is switched off.
    'categories', (
      select coalesce(jsonb_agg(row_to_json(x) order by x.unhappy + x.low_ratings desc, x.tickets desc), '[]') from (
        select coalesce(g.name, 'No category') as name, count(*) as tickets,
          count(*) filter (where c.mood in ('unhappy', 'angry')) as unhappy,
          count(*) filter (where c.mood = 'angry') as angry,
          count(*) filter (where c.stars <= 2) as low_ratings,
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
-- 3. A new category can mean a new agent
------------------------------------------------------------------------------

create or replace function public.set_ticket_details(p_ticket_id uuid, p_category_id uuid, p_priority public.ticket_priority)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_old public.tickets;
begin
  select * into v_old from public.tickets where id = p_ticket_id and private.is_staff(company_id);
  if not found then
    raise exception 'Ticket not found' using errcode = '42501';
  end if;

  update public.tickets set category_id = p_category_id, priority = p_priority, updated_at = now()
  where id = p_ticket_id;

  -- If the category changed on a ticket that still needs an answer, and its
  -- agent doesn't handle the new category but an available agent does, the
  -- ticket moves to that agent, the same way a new ticket would.
  if p_category_id is distinct from v_old.category_id
    and v_old.status in ('new', 'open')
    and not exists (
      select 1 from public.agent_categories c
      where c.company_id = v_old.company_id and c.category_id = p_category_id and c.user_id = v_old.assigned_to
    )
    and exists (
      select 1 from public.agent_categories c
      join public.memberships m on m.company_id = c.company_id and m.user_id = c.user_id
      where c.company_id = v_old.company_id and c.category_id = p_category_id
        and m.role = 'agent' and m.is_active and m.is_available
    )
  then
    -- Lock the company, as for a new ticket, so the work stays fairly shared.
    perform 1 from public.companies where id = v_old.company_id for no key update;
    perform private.auto_assign(p_ticket_id, v_old.assigned_to);
  end if;
end
$$;

------------------------------------------------------------------------------
-- 4. An email when a ticket is solved
------------------------------------------------------------------------------

alter table public.email_log drop constraint email_log_kind_check;
alter table public.email_log add constraint email_log_kind_check check (kind in ('reply', 'invitation', 'solved'));

-- The same as before, with one change: "solved" emails share the reply limit
-- of 20 a day for each company. Invitations keep 5.
create or replace function private.count_email(p_company_id uuid, p_kind text, p_ticket_id uuid default null)
returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  v_company_limit integer := case p_kind when 'invitation' then 5 else 20 end;
begin
  -- One at a time, so that two emails together can't pass the limit.
  lock table public.email_log in share row exclusive mode;

  if (select count(*) from public.email_log where created_at > now() - interval '1 day') >= 40
    or (
      select count(*) from public.email_log
      where company_id = p_company_id
        and case when p_kind = 'invitation' then kind = 'invitation' else kind in ('reply', 'solved') end
        and created_at > now() - interval '1 day'
    ) >= v_company_limit
  then
    return false;
  end if;

  insert into public.email_log (company_id, kind, ticket_id) values (p_company_id, p_kind, p_ticket_id);
  return true;
end
$$;

-- Staff have just marked a ticket solved. Returns where to send the email, or
-- nothing if no email is needed: once for each time it is solved.
create function public.start_solved_email(p_ticket_id uuid)
returns table (email text, number integer, subject text)
language plpgsql security definer set search_path = ''
as $$
declare
  v_ticket public.tickets;
  v_email text;
begin
  select * into v_ticket from public.tickets t where t.id = p_ticket_id and private.is_staff(t.company_id);
  if not found then
    raise exception 'Ticket not found' using errcode = '42501';
  end if;
  if v_ticket.status <> 'solved' or exists (
    select 1 from public.email_log l
    where l.ticket_id = p_ticket_id and l.kind = 'solved' and l.created_at >= v_ticket.solved_at
  ) then
    return;
  end if;

  select u.email into v_email
  from auth.users u join public.memberships m on m.user_id = u.id and m.company_id = v_ticket.company_id
  where u.id = v_ticket.customer_id and m.is_active;
  -- Nobody receives email at the demo addresses.
  if v_email is null or v_email like '%@demo.thedeskpilot.net' then return; end if;

  if private.count_email(v_ticket.company_id, 'solved', p_ticket_id) then
    return query select v_email, v_ticket.number, v_ticket.subject;
  end if;
end
$$;

------------------------------------------------------------------------------
-- 5. Translating one message
------------------------------------------------------------------------------

alter type public.ai_feature add value 'translate';

------------------------------------------------------------------------------
-- Permissions
------------------------------------------------------------------------------

revoke execute on function public.start_solved_email(uuid) from public, anon, authenticated;
grant execute on function public.start_solved_email(uuid) to authenticated;
revoke execute on function private.count_email(uuid, text, uuid) from public, anon, authenticated;
