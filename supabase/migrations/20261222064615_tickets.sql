-- Tickets, the messages on them, and attached files.
--
-- Customers see only their own tickets, and never the staff's internal notes.
-- Staff see every ticket in their company. All changes go through the
-- functions below, so nobody can write to these tables directly.

create type public.ticket_status as enum (
  'new',     -- nobody has answered yet
  'open',    -- the customer is waiting for the staff
  'waiting', -- the staff are waiting for the customer
  'solved',  -- done; a reply from the customer opens it again
  'closed'   -- finished for good
);

------------------------------------------------------------------------------
-- Tables
------------------------------------------------------------------------------

create table public.tickets (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id),
  number integer not null, -- 1, 2, 3... counted separately in each company
  subject text not null check (length(trim(subject)) between 3 and 150),
  status public.ticket_status not null default 'new',
  customer_id uuid not null,
  assigned_to uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  solved_at timestamptz,
  unique (company_id, number),
  unique (company_id, id),
  -- The customer and the agent must belong to the same company as the ticket.
  foreign key (company_id, customer_id) references public.memberships (company_id, user_id),
  foreign key (company_id, assigned_to) references public.memberships (company_id, user_id)
);
create index tickets_inbox_idx on public.tickets (company_id, status, updated_at);
create index tickets_customer_idx on public.tickets (company_id, customer_id);
create index tickets_assigned_idx on public.tickets (company_id, assigned_to);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null,
  ticket_id uuid not null,
  author_id uuid not null,
  -- Saved with the message, because customers may not look up staff members.
  author_name text not null,
  from_staff boolean not null,
  is_internal boolean not null default false, -- a note that only staff can see
  body text not null check (length(trim(body)) between 1 and 5000),
  created_at timestamptz not null default now(),
  unique (company_id, id),
  check (from_staff or not is_internal),
  foreign key (company_id, ticket_id) references public.tickets (company_id, id),
  foreign key (company_id, author_id) references public.memberships (company_id, user_id)
);
create index messages_ticket_idx on public.messages (ticket_id, created_at);
create index messages_author_idx on public.messages (company_id, author_id);

create table public.attachments (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null,
  message_id uuid not null,
  path text not null unique, -- where the file is in storage; used only once
  file_name text not null check (length(file_name) between 1 and 200),
  content_type text not null,
  size_bytes bigint not null,
  created_at timestamptz not null default now(),
  foreign key (company_id, message_id) references public.messages (company_id, id)
);
create index attachments_message_idx on public.attachments (company_id, message_id);

------------------------------------------------------------------------------
-- Security rules: reading only
------------------------------------------------------------------------------

create function private.is_staff(p_company_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce(private.my_role(p_company_id) <> 'customer', false)
$$;

alter table public.tickets enable row level security;
alter table public.messages enable row level security;
alter table public.attachments enable row level security;

revoke all on public.tickets, public.messages, public.attachments from anon, authenticated;
grant select on public.tickets, public.messages, public.attachments to authenticated;

create policy "Staff see all tickets, customers see their own" on public.tickets
  for select to authenticated
  using (
    private.is_staff(company_id)
    or (customer_id = (select auth.uid()) and private.my_role(company_id) is not null)
  );

-- "exists" obeys the rule above: no access to the ticket, no messages.
create policy "Messages follow their ticket, notes are for staff" on public.messages
  for select to authenticated
  using (
    private.is_staff(company_id)
    or (not is_internal and exists (select 1 from public.tickets t where t.id = ticket_id))
  );

create policy "Files follow their message" on public.attachments
  for select to authenticated
  using (exists (select 1 from public.messages m where m.id = message_id));

------------------------------------------------------------------------------
-- File storage. The bucket is private: files open only through short-lived links.
------------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('attachments', 'attachments', false, 5 * 1024 * 1024, array[
  'image/jpeg', 'image/png', 'image/webp', 'image/gif', 'application/pdf', 'text/plain',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
]);

-- Files are stored as <company id>/<person's id>/<random name>.
create policy "Members upload into their own folder" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'attachments'
    and (storage.foldername(name))[2] = (select auth.uid())::text
    and exists (
      select 1 from public.memberships m
      where m.company_id::text = (storage.foldername(name))[1]
        and m.user_id = (select auth.uid()) and m.is_active
    )
  );

create policy "Files open for people who can see the message" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'attachments'
    and exists (select 1 from public.attachments a where a.path = name)
  );

------------------------------------------------------------------------------
-- Actions
------------------------------------------------------------------------------

-- Links uploaded files to a message. p_files looks like
-- [{"path": "...", "name": "photo.jpg"}]. The size and type come from storage,
-- not from the browser.
create function private.attach_files(p_company_id uuid, p_message_id uuid, p_files jsonb)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_attached integer;
begin
  if jsonb_array_length(p_files) > 5 then
    raise exception 'You can attach up to 5 files' using errcode = '22023';
  end if;

  insert into public.attachments (company_id, message_id, path, file_name, content_type, size_bytes)
  select p_company_id, p_message_id, o.name, left(f.name, 200),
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

-- A customer reports a problem. Returns the new ticket's number.
create function public.create_ticket(p_company_id uuid, p_subject text, p_body text, p_files jsonb default '[]')
returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  v_member public.memberships;
  v_ticket public.tickets;
  v_message_id uuid;
begin
  select * into v_member from public.memberships
  where company_id = p_company_id and user_id = auth.uid() and is_active;

  if v_member.role is distinct from 'customer' then
    raise exception 'Only customers can report a problem' using errcode = '42501';
  end if;

  -- Lock the company, so two tickets at the same moment get different numbers.
  perform 1 from public.companies where id = p_company_id for update;

  insert into public.tickets (company_id, number, subject, customer_id)
  values (
    p_company_id,
    (select coalesce(max(number), 0) + 1 from public.tickets where company_id = p_company_id),
    trim(p_subject), auth.uid()
  )
  returning * into v_ticket;

  insert into public.messages (company_id, ticket_id, author_id, author_name, from_staff, body)
  values (p_company_id, v_ticket.id, auth.uid(), v_member.full_name, false, trim(p_body))
  returning id into v_message_id;

  perform private.attach_files(p_company_id, v_message_id, p_files);
  return v_ticket.number;
end
$$;

-- A customer or staff member writes on a ticket. The status follows by itself.
create function public.add_message(p_ticket_id uuid, p_body text, p_is_internal boolean default false, p_files jsonb default '[]')
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_ticket public.tickets;
  v_member public.memberships;
  v_from_staff boolean;
  v_message_id uuid;
begin
  select * into v_ticket from public.tickets where id = p_ticket_id for update;
  select * into v_member from public.memberships
  where company_id = v_ticket.company_id and user_id = auth.uid() and is_active;
  v_from_staff := v_member.role <> 'customer';

  -- The same answer for "no such ticket" and "not yours", to give nothing away.
  if v_member.id is null or not (v_from_staff or v_ticket.customer_id = auth.uid()) then
    raise exception 'Ticket not found' using errcode = '42501';
  end if;
  if p_is_internal and not v_from_staff then
    raise exception 'Only staff can write notes' using errcode = '42501';
  end if;
  if v_ticket.status = 'closed' and not p_is_internal then
    raise exception 'This ticket is closed' using errcode = '22023';
  end if;

  insert into public.messages (company_id, ticket_id, author_id, author_name, from_staff, is_internal, body)
  values (v_ticket.company_id, v_ticket.id, auth.uid(), v_member.full_name, v_from_staff, p_is_internal, trim(p_body))
  returning id into v_message_id;

  perform private.attach_files(v_ticket.company_id, v_message_id, p_files);

  if p_is_internal then
    return; -- a note doesn't change whose turn it is
  elsif v_from_staff then
    update public.tickets
    set status = 'waiting', solved_at = null, updated_at = now(),
        assigned_to = coalesce(assigned_to, auth.uid()) -- the first to answer owns it
    where id = v_ticket.id;
  else
    update public.tickets
    set status = case when status = 'new' then 'new' else 'open' end::public.ticket_status,
        solved_at = null, updated_at = now()
    where id = v_ticket.id;
  end if;
end
$$;

create function public.set_ticket_status(p_ticket_id uuid, p_status public.ticket_status)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if p_status = 'new' then
    raise exception 'A ticket cannot become new again' using errcode = '22023';
  end if;

  update public.tickets
  set status = p_status, updated_at = now(),
      solved_at = case when p_status in ('solved', 'closed') then coalesce(solved_at, now()) end
  where id = p_ticket_id and private.is_staff(company_id);

  if not found then
    raise exception 'Ticket not found' using errcode = '42501';
  end if;
end
$$;

-- Team leaders and admins give a ticket to anyone on the staff. Agents can only
-- take a ticket that nobody has.
create function public.assign_ticket(p_ticket_id uuid, p_user_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_ticket public.tickets;
  v_my_role public.member_role;
begin
  select * into v_ticket from public.tickets where id = p_ticket_id for update;
  v_my_role := private.my_role(v_ticket.company_id);

  if v_my_role is null or v_my_role = 'customer' then
    raise exception 'Ticket not found' using errcode = '42501';
  end if;
  if v_my_role = 'agent' and (v_ticket.assigned_to is not null or p_user_id is distinct from auth.uid()) then
    raise exception 'Only team leaders and admins can reassign a ticket' using errcode = '42501';
  end if;
  if p_user_id is not null and not exists (
    select 1 from public.memberships
    where company_id = v_ticket.company_id and user_id = p_user_id and is_active and role <> 'customer'
  ) then
    raise exception 'That person cannot take tickets' using errcode = '22023';
  end if;

  update public.tickets set assigned_to = p_user_id, updated_at = now() where id = p_ticket_id;
end
$$;

------------------------------------------------------------------------------
-- Audit log. Messages and files can never be changed or deleted, so they are
-- their own record.
------------------------------------------------------------------------------

create trigger audit_new after insert or delete on public.tickets
  for each row execute function private.write_audit_log();
create trigger audit_change after update on public.tickets
  for each row
  when (old.status is distinct from new.status or old.assigned_to is distinct from new.assigned_to)
  execute function private.write_audit_log();

------------------------------------------------------------------------------
-- Live updates. Supabase tells each person only about rows they may read.
------------------------------------------------------------------------------

alter publication supabase_realtime add table public.tickets, public.messages;

------------------------------------------------------------------------------
-- Who may call which function
------------------------------------------------------------------------------

revoke execute on function private.is_staff(uuid), private.attach_files(uuid, uuid, jsonb)
  from public, anon, authenticated;
grant execute on function private.is_staff(uuid) to authenticated;

revoke execute on function
  public.create_ticket(uuid, text, text, jsonb),
  public.add_message(uuid, text, boolean, jsonb),
  public.set_ticket_status(uuid, public.ticket_status),
  public.assign_ticket(uuid, uuid)
from public, anon, authenticated;

grant execute on function
  public.create_ticket(uuid, text, text, jsonb),
  public.add_message(uuid, text, boolean, jsonb),
  public.set_ticket_status(uuid, public.ticket_status),
  public.assign_ticket(uuid, uuid)
to authenticated;
