-- The company's dashboard, its list of customers, and choosing a company
-- after logging in.

-- All the numbers on the Overview page.
create function public.dashboard(p_company_id uuid)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  -- The day starts at midnight in Sri Lanka.
  v_today timestamptz := date_trunc('day', now() at time zone 'Asia/Colombo') at time zone 'Asia/Colombo';
  v_month timestamptz := now() - interval '30 days';
begin
  if coalesce(private.my_role(p_company_id) not in ('team_leader', 'admin'), true) then
    raise exception 'Only team leaders and admins can see the overview' using errcode = '42501';
  end if;

  return (
    select jsonb_build_object(
      'reply', count(*) filter (where t.status in ('new', 'open')),
      'overdue', count(*) filter (where t.status in ('new', 'open') and t.reply_due_at < now()),
      'unassigned', count(*) filter (where t.status in ('new', 'open') and t.assigned_to is null),
      'new_today', count(*) filter (where t.created_at >= v_today),
      'solved_today', count(*) filter (where t.solved_at >= v_today)
    )
    from public.tickets t where t.company_id = p_company_id
  ) || jsonb_build_object(
    -- The median is the middle value, so one very slow ticket doesn't spoil it.
    'first_reply_minutes', (
      select percentile_cont(0.5) within group (order by extract(epoch from first.reply_at - t.created_at) / 60)
      from public.tickets t cross join lateral (
        select min(m.created_at) as reply_at from public.messages m
        where m.ticket_id = t.id and m.from_staff and not m.is_internal
      ) first
      where t.company_id = p_company_id and t.created_at >= v_month
    ),
    'stars', (
      select round(avg(r.stars), 1) from public.ratings r where r.company_id = p_company_id and r.created_at >= v_month
    ),
    'team', (
      select coalesce(jsonb_agg(row_to_json(x) order by x.name), '[]') from (
        select m.full_name as name, m.is_available, (
          select count(*) from public.tickets t
          where t.company_id = p_company_id and t.assigned_to = m.user_id and t.status in ('new', 'open', 'waiting')
        ) as tickets
        from public.memberships m
        where m.company_id = p_company_id and m.role = 'agent' and m.is_active
      ) x
    ),
    'ratings', (
      select coalesce(jsonb_agg(row_to_json(x) order by x.created_at desc), '[]') from (
        select r.stars, r.comment, r.created_at, t.number, t.subject
        from public.ratings r join public.tickets t on t.id = r.ticket_id
        where r.company_id = p_company_id order by r.created_at desc limit 5
      ) x
    )
  );
end
$$;

-- One page of customers, for admins. It asks for one too many, so that the
-- page knows if there are more.
create function public.get_customers(p_company_id uuid, p_search text, p_page integer)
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
    and strpos(lower(m.full_name || ' ' || u.email), lower(trim(p_search))) > 0
  order by m.full_name, m.id
  limit 51 offset (greatest(p_page, 1) - 1) * 50;
end
$$;

-- The companies of the signed-in person. Paused ones are in the list too, so
-- that people understand what happened.
create function public.my_companies()
returns table (name text, slug text, role public.member_role, is_paused boolean)
language sql stable security definer set search_path = ''
as $$
  select c.name, c.slug, m.role, c.paused_at is not null
  from public.memberships m join public.companies c on c.id = m.company_id
  where m.user_id = auth.uid() and m.is_active
  order by c.name
$$;

revoke execute on function
  public.dashboard(uuid), public.get_customers(uuid, text, integer), public.my_companies()
  from public, anon, authenticated;
grant execute on function
  public.dashboard(uuid), public.get_customers(uuid, text, integer), public.my_companies()
  to authenticated;
