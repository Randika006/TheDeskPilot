-- Emails to customers and invited staff, and changing your own name.
--
-- The website sends the emails. The database decides who may be written to and
-- how often, and gives out one address at a time.

-- One row for each email. It doesn't store the address.
create table public.email_log (
  id bigint generated always as identity primary key,
  company_id uuid not null references public.companies (id),
  kind text not null check (kind in ('reply', 'invitation')),
  ticket_id uuid references public.tickets (id),
  created_at timestamptz not null default now()
);
create index email_log_created_idx on public.email_log (created_at);
create index email_log_ticket_idx on public.email_log (ticket_id);

-- Only the functions below use this table.
alter table public.email_log enable row level security;
revoke all on public.email_log from anon, authenticated;

-- Our email service allows 100 emails a day, and sign-up emails need some of
-- them. Answers "may we send this one?" and writes it down if so.
create function private.count_email(p_company_id uuid, p_kind text, p_ticket_id uuid default null)
returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  v_company_limit integer := case p_kind when 'reply' then 20 else 5 end;
begin
  -- One at a time, so that two emails together can't pass the limit.
  lock table public.email_log in share row exclusive mode;

  if (select count(*) from public.email_log where created_at > now() - interval '1 day') >= 40
    or (
      select count(*) from public.email_log
      where company_id = p_company_id and kind = p_kind and created_at > now() - interval '1 day'
    ) >= v_company_limit
  then
    return false;
  end if;

  insert into public.email_log (company_id, kind, ticket_id) values (p_company_id, p_kind, p_ticket_id);
  return true;
end
$$;

-- Staff have just replied. Returns where to send the email, or nothing if no
-- email is needed.
create function public.start_reply_email(p_ticket_id uuid)
returns table (email text, number integer, subject text)
language plpgsql security definer set search_path = ''
as $$
declare
  v_ticket public.tickets;
  v_email text;
  v_last_question timestamptz;
begin
  select * into v_ticket from public.tickets t where t.id = p_ticket_id and private.is_staff(t.company_id);
  if not found then
    raise exception 'Ticket not found' using errcode = '42501';
  end if;

  select u.email into v_email
  from auth.users u join public.memberships m on m.user_id = u.id and m.company_id = v_ticket.company_id
  where u.id = v_ticket.customer_id and m.is_active;
  -- Nobody receives email at the demo addresses.
  if v_email is null or v_email like '%@demo.thedeskpilot.net' then return; end if;

  select max(m.created_at) into v_last_question
  from public.messages m where m.ticket_id = p_ticket_id and not m.from_staff;

  -- There must be a real answer, and several answers in a row send one email.
  if not exists (
    select 1 from public.messages m
    where m.ticket_id = p_ticket_id and m.from_staff and not m.is_internal and m.created_at >= v_last_question
  ) or exists (
    select 1 from public.email_log l where l.ticket_id = p_ticket_id and l.created_at >= v_last_question
  ) then
    return;
  end if;

  if private.count_email(v_ticket.company_id, 'reply', p_ticket_id) then
    return query select v_email, v_ticket.number, v_ticket.subject;
  end if;
end
$$;

-- An admin has just invited someone. Returns true if we may email them.
create function public.start_invitation_email(p_invitation_id uuid)
returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  v_invitation public.invitations;
begin
  select * into v_invitation from public.invitations i
  where i.id = p_invitation_id and i.accepted_at is null and i.expires_at > now();
  if not found or private.my_role(v_invitation.company_id) is distinct from 'admin' then
    raise exception 'Invitation not found' using errcode = '42501';
  end if;
  if v_invitation.email like '%@demo.thedeskpilot.net' then return false; end if;

  return private.count_email(v_invitation.company_id, 'invitation');
end
$$;

-- People may change their own name, but not their role.
create function public.set_my_name(p_company_id uuid, p_full_name text)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  update public.memberships set full_name = trim(p_full_name)
  where company_id = p_company_id and user_id = auth.uid() and is_active;
  if not found then
    raise exception 'You are not a member' using errcode = '42501';
  end if;
end
$$;

revoke execute on function private.count_email(uuid, text, uuid) from public, anon, authenticated;
revoke execute on function
  public.start_reply_email(uuid), public.start_invitation_email(uuid), public.set_my_name(uuid, text)
  from public, anon, authenticated;
grant execute on function
  public.start_reply_email(uuid), public.start_invitation_email(uuid), public.set_my_name(uuid, text)
  to authenticated;
