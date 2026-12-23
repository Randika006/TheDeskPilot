-- Customers may read their own tickets, but not how urgent we think they are.
--
-- Staff and customers use the same database role ("authenticated"), so one
-- column can't be hidden from one of them only. Instead the tickets table
-- becomes staff-only, and customers read their tickets through my_tickets(),
-- which leaves out what only staff should know: priority, escalation_level,
-- late_replies, waiting_since and assigned_at.
--
-- reply_due_at stays visible on purpose: it is the time we promise the customer
-- an answer ("We aim to reply by ...").

------------------------------------------------------------------------------
-- Is this ticket the signed-in customer's own? Used by the messages rule, which
-- can no longer look into the tickets table as a customer.
------------------------------------------------------------------------------

create function private.is_my_ticket(p_ticket_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.tickets t
    where t.id = p_ticket_id
      and t.customer_id = (select auth.uid())
      and private.my_role(t.company_id) is not null
  )
$$;

------------------------------------------------------------------------------
-- The rules
------------------------------------------------------------------------------

drop policy "Staff see all tickets, customers see their own" on public.tickets;
create policy "Only staff read the tickets table" on public.tickets
  for select to authenticated
  using (private.is_staff(company_id));

drop policy "Messages follow their ticket, notes are for staff" on public.messages;
create policy "Messages follow their ticket, notes are for staff" on public.messages
  for select to authenticated
  using (
    private.is_staff(company_id)
    or (not is_internal and private.is_my_ticket(ticket_id))
  );

------------------------------------------------------------------------------
-- What a customer may know about their own tickets in one company.
-- Pages can still filter, sort and page the result like a table.
------------------------------------------------------------------------------

create function public.my_tickets(p_company_id uuid)
returns table (
  id uuid,
  number integer,
  subject text,
  status public.ticket_status,
  category_id uuid,
  reply_due_at timestamptz,
  created_at timestamptz,
  updated_at timestamptz,
  solved_at timestamptz
)
language sql stable security definer set search_path = ''
as $$
  select t.id, t.number, t.subject, t.status, t.category_id, t.reply_due_at,
         t.created_at, t.updated_at, t.solved_at
  from public.tickets t
  where t.company_id = p_company_id
    and t.customer_id = (select auth.uid())
    and private.my_role(p_company_id) is not null
$$;

------------------------------------------------------------------------------
-- Permissions: nothing for visitors, the two functions for signed-in people.
------------------------------------------------------------------------------

revoke execute on function private.is_my_ticket(uuid) from public, anon, authenticated;
revoke execute on function public.my_tickets(uuid) from public, anon, authenticated;
grant execute on function private.is_my_ticket(uuid) to authenticated;
grant execute on function public.my_tickets(uuid) to authenticated;
