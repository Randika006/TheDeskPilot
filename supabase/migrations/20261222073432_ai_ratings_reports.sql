-- AI results, company articles, ratings and reports.
--
-- The AI never writes to tickets directly. Our server calls the ai_... functions
-- below with the secret key, and these functions decide what the AI may change:
--   * it may correct the category,
--   * it may make a ticket MORE urgent, but only suggest making it less urgent,
--   * it may never reply to a customer or close a ticket.

create type public.mood as enum ('calm', 'unhappy', 'angry');
create type public.ai_feature as enum ('triage', 'summary', 'draft');
create type public.draft_outcome as enum ('unchanged', 'edited');

------------------------------------------------------------------------------
-- Tables
------------------------------------------------------------------------------

-- What the AI thinks about a ticket. Separate from tickets, so a customer can
-- never read that we labelled them "angry".
create table public.ticket_ai (
  ticket_id uuid primary key,
  company_id uuid not null,
  category_id uuid, -- the AI's choice; empty if it was not sure
  priority public.ticket_priority not null, -- the AI's choice
  applied_category_id uuid, -- what the ticket got. If the ticket differs now,
  applied_priority public.ticket_priority not null, -- a person corrected it.
  mood public.mood not null,
  language text not null,
  english text, -- a translation, unless the customer wrote in English
  reason text not null,
  summary text,
  summary_messages integer, -- how many messages the summary covers
  model text not null,
  created_at timestamptz not null default now(),
  foreign key (company_id, ticket_id) references public.tickets (company_id, id),
  foreign key (company_id, category_id) references public.categories (company_id, id)
);
create index ticket_ai_company_idx on public.ticket_ai (company_id, created_at);
create index ticket_ai_category_idx on public.ticket_ai (company_id, category_id);

-- Company answers, such as "How to restart the router". Draft replies use them.
create table public.articles (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id),
  title text not null check (length(trim(title)) between 3 and 120),
  body text not null check (length(trim(body)) between 10 and 4000),
  created_at timestamptz not null default now()
);
create index articles_company_idx on public.articles (company_id);

-- Every draft the AI wrote, and whether the agent changed it before sending.
create table public.ai_drafts (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null,
  ticket_id uuid not null,
  user_id uuid not null,
  outcome public.draft_outcome, -- empty if it was never sent
  created_at timestamptz not null default now(),
  foreign key (company_id, ticket_id) references public.tickets (company_id, id),
  foreign key (company_id, user_id) references public.memberships (company_id, user_id)
);
create index ai_drafts_ticket_idx on public.ai_drafts (company_id, ticket_id);
create index ai_drafts_user_idx on public.ai_drafts (company_id, user_id);

-- Every call to the AI: what it cost, how long it took, and whether it failed.
create table public.ai_calls (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id),
  feature public.ai_feature not null,
  model text not null,
  input_tokens integer not null default 0,
  output_tokens integer not null default 0,
  milliseconds integer not null,
  error text,
  created_at timestamptz not null default now()
);
create index ai_calls_company_idx on public.ai_calls (company_id, created_at);

create table public.ratings (
  ticket_id uuid primary key, -- one rating for each ticket
  company_id uuid not null,
  customer_id uuid not null,
  agent_id uuid, -- who had the ticket when it was rated
  stars smallint not null check (stars between 1 and 5),
  comment text check (length(comment) <= 1000),
  created_at timestamptz not null default now(),
  foreign key (company_id, ticket_id) references public.tickets (company_id, id),
  foreign key (company_id, customer_id) references public.memberships (company_id, user_id),
  foreign key (company_id, agent_id) references public.memberships (company_id, user_id)
);
create index ratings_company_idx on public.ratings (company_id, created_at);
create index ratings_customer_idx on public.ratings (company_id, customer_id);
create index ratings_agent_idx on public.ratings (company_id, agent_id);

-- How many times a reply came after its deadline.
alter table public.tickets add column late_replies smallint not null default 0;

------------------------------------------------------------------------------
-- The reply clock now also counts late replies
------------------------------------------------------------------------------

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

-- Stops one person, or a program, from filling a company's inbox and using up
-- its AI credit.
create function private.limit_tickets()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if (
    select count(*) from public.tickets
    where company_id = new.company_id and customer_id = new.customer_id and created_at > now() - interval '1 hour'
  ) >= 30 then
    raise exception 'Too many reports in one hour' using errcode = '54000';
  end if;
  return new;
end
$$;

create trigger limit_tickets before insert on public.tickets
  for each row execute function private.limit_tickets();

------------------------------------------------------------------------------
-- Security rules
------------------------------------------------------------------------------

alter table public.ticket_ai enable row level security;
alter table public.articles enable row level security;
alter table public.ai_drafts enable row level security;
alter table public.ai_calls enable row level security;
alter table public.ratings enable row level security;

revoke all on public.ticket_ai, public.articles, public.ai_drafts, public.ai_calls, public.ratings
  from anon, authenticated;
grant select on public.ticket_ai, public.articles, public.ratings to authenticated;
grant insert (company_id, title, body), update (title, body), delete on public.articles to authenticated;
-- Nobody reads ai_drafts and ai_calls directly. The report shows the totals.

create policy "Staff see what the AI thinks" on public.ticket_ai
  for select to authenticated using (private.is_staff(company_id));

create policy "Staff read articles" on public.articles
  for select to authenticated using (private.is_staff(company_id));
create policy "Admins write articles" on public.articles
  for insert to authenticated with check (private.my_role(company_id) = 'admin');
create policy "Admins change articles" on public.articles
  for update to authenticated
  using (private.my_role(company_id) = 'admin') with check (private.my_role(company_id) = 'admin');
create policy "Admins delete articles" on public.articles
  for delete to authenticated using (private.my_role(company_id) = 'admin');

create policy "Staff see ratings, customers see their own" on public.ratings
  for select to authenticated
  using (
    private.is_staff(company_id)
    or (customer_id = (select auth.uid()) and private.my_role(company_id) is not null)
  );

------------------------------------------------------------------------------
-- Functions for our server only. It uses the secret key, and these few
-- functions are all it needs.
------------------------------------------------------------------------------

-- Everything the AI needs to sort one ticket. Empty if it is already sorted.
create function public.ai_get_ticket(p_ticket_id uuid)
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'company_id', t.company_id,
    'company', c.name,
    'subject', t.subject,
    'body', (select m.body from public.messages m where m.ticket_id = t.id order by m.created_at limit 1),
    'chosen', (select g.name from public.categories g where g.id = t.category_id),
    'categories', (
      select coalesce(jsonb_agg(jsonb_build_object('id', g.id, 'name', g.name) order by g.name), '[]')
      from public.categories g where g.company_id = t.company_id and g.is_active
    )
  )
  from public.tickets t join public.companies c on c.id = t.company_id
  where t.id = p_ticket_id and not exists (select 1 from public.ticket_ai a where a.ticket_id = t.id)
$$;

-- A limit for each company, so a mistake or an attack cannot cost much.
create function public.ai_allowed(p_company_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select count(*) < 300 from public.ai_calls
  where company_id = p_company_id and created_at > now() - interval '1 hour'
$$;

create function public.ai_log(
  p_company_id uuid, p_feature public.ai_feature, p_model text, p_input_tokens integer, p_output_tokens integer,
  p_milliseconds integer, p_error text
)
returns void
language sql security definer set search_path = ''
as $$
  insert into public.ai_calls (company_id, feature, model, input_tokens, output_tokens, milliseconds, error)
  values (p_company_id, p_feature, p_model, p_input_tokens, p_output_tokens, p_milliseconds, left(p_error, 300))
$$;

create function public.ai_save_triage(
  p_ticket_id uuid, p_category_id uuid, p_priority public.ticket_priority, p_mood public.mood,
  p_language text, p_english text, p_reason text, p_model text
)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_ticket public.tickets;
  v_category_id uuid;
begin
  -- Lock in the same order as everywhere else: first the company, then the ticket.
  perform 1 from public.companies
  where id = (select company_id from public.tickets where id = p_ticket_id) for no key update;
  select * into v_ticket from public.tickets where id = p_ticket_id for update;
  if not found or exists (select 1 from public.ticket_ai where ticket_id = p_ticket_id) then
    return;
  end if;

  -- Ignore a category that isn't one of this company's.
  select id into v_category_id from public.categories
  where id = p_category_id and company_id = v_ticket.company_id and is_active;

  -- Only while nobody has answered. After that, people are in charge.
  if v_ticket.status = 'new' then
    perform set_config('deskpilot.by_system', 'yes', true);
    update public.tickets
    set category_id = coalesce(v_category_id, category_id),
        priority = greatest(priority, p_priority) -- only up, never down
    where id = p_ticket_id;
    perform set_config('deskpilot.by_system', 'no', true);

    -- If the category changed, give it to an agent who handles the new one.
    if v_category_id is distinct from v_ticket.category_id
      and exists (
        select 1 from public.agent_categories c
        join public.memberships m on m.company_id = c.company_id and m.user_id = c.user_id
        where c.company_id = v_ticket.company_id and c.category_id = v_category_id
          and m.role = 'agent' and m.is_active and m.is_available
      )
      and not exists (
        select 1 from public.agent_categories c
        where c.company_id = v_ticket.company_id and c.category_id = v_category_id and c.user_id = v_ticket.assigned_to
      )
    then
      perform private.auto_assign(p_ticket_id, v_ticket.assigned_to);
    end if;
  end if;

  insert into public.ticket_ai (
    ticket_id, company_id, category_id, priority, applied_category_id, applied_priority,
    mood, language, english, reason, model
  )
  select t.id, t.company_id, v_category_id, p_priority, t.category_id, t.priority,
         p_mood, left(p_language, 60), p_english, left(p_reason, 500), p_model
  from public.tickets t where t.id = p_ticket_id;
end
$$;

create function public.ai_save_summary(p_ticket_id uuid, p_summary text, p_messages integer)
returns void
language sql security definer set search_path = ''
as $$
  update public.ticket_ai set summary = p_summary, summary_messages = p_messages where ticket_id = p_ticket_id
$$;

create function public.ai_save_draft(p_ticket_id uuid, p_user_id uuid)
returns uuid
language sql security definer set search_path = ''
as $$
  insert into public.ai_drafts (company_id, ticket_id, user_id)
  select company_id, id, p_user_id from public.tickets where id = p_ticket_id
  returning id
$$;

------------------------------------------------------------------------------
-- Functions for signed-in people
------------------------------------------------------------------------------

-- Remembers whether the agent changed the AI's draft before sending it.
create function public.finish_draft(p_draft_id uuid, p_outcome public.draft_outcome)
returns void
language sql security definer set search_path = ''
as $$
  update public.ai_drafts set outcome = p_outcome
  where id = p_draft_id and user_id = auth.uid() and outcome is null
$$;

create function public.rate_ticket(p_ticket_id uuid, p_stars integer, p_comment text)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.ratings (ticket_id, company_id, customer_id, agent_id, stars, comment)
  select id, company_id, customer_id, assigned_to, p_stars, nullif(trim(p_comment), '')
  from public.tickets
  where id = p_ticket_id and customer_id = auth.uid() and status in ('solved', 'closed')
    and private.my_role(company_id) is not null;

  if not found then
    raise exception 'Only your own solved tickets can be rated' using errcode = '42501';
  end if;
end
$$;

-- All the numbers on the Reports page, for tickets from the last p_days days.
create function public.report(p_company_id uuid, p_days integer)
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
    'agents', (
      select coalesce(jsonb_agg(row_to_json(x) order by x.solved desc, x.name), '[]') from (
        select m.full_name as name, count(*) as tickets,
          count(*) filter (where c.status in ('solved', 'closed')) as solved,
          count(*) filter (where c.is_late) as late,
          percentile_cont(0.5) within group (order by c.first_reply_minutes) as first_reply_minutes,
          round(avg(c.stars), 1) as stars, count(c.stars) as ratings
        from chosen c join public.memberships m on m.company_id = c.company_id and m.user_id = c.assigned_to
        group by m.user_id, m.full_name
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
-- Audit log and live updates
------------------------------------------------------------------------------

create trigger audit after insert or update or delete on public.articles
  for each row execute function private.write_audit_log();

alter publication supabase_realtime add table public.ticket_ai;

------------------------------------------------------------------------------
-- Who may call which function
------------------------------------------------------------------------------

revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on function private.my_role(uuid), private.is_staff(uuid) to authenticated;

revoke execute on function
  public.ai_get_ticket(uuid),
  public.ai_allowed(uuid),
  public.ai_log(uuid, public.ai_feature, text, integer, integer, integer, text),
  public.ai_save_triage(uuid, uuid, public.ticket_priority, public.mood, text, text, text, text),
  public.ai_save_summary(uuid, text, integer),
  public.ai_save_draft(uuid, uuid),
  public.finish_draft(uuid, public.draft_outcome),
  public.rate_ticket(uuid, integer, text),
  public.report(uuid, integer)
from public, anon, authenticated;

grant execute on function
  public.ai_get_ticket(uuid),
  public.ai_allowed(uuid),
  public.ai_log(uuid, public.ai_feature, text, integer, integer, integer, text),
  public.ai_save_triage(uuid, uuid, public.ticket_priority, public.mood, text, text, text, text),
  public.ai_save_summary(uuid, text, integer),
  public.ai_save_draft(uuid, uuid)
to service_role;

grant execute on function
  public.finish_draft(uuid, public.draft_outcome),
  public.rate_ticket(uuid, integer, text),
  public.report(uuid, integer)
to authenticated;
