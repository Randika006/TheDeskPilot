-- Companies, the people in them, staff invitations and the audit log.
--
-- The main safety rule of DeskPilot: a person sees a company's rows only if
-- they belong to that company. Postgres checks this on every query (row level
-- security), so a bug in our website code cannot skip it.

-- Helpers that the website cannot call directly live in this schema.
create schema private;
grant usage on schema private to authenticated;

create type public.member_role as enum ('customer', 'agent', 'team_leader', 'admin');

------------------------------------------------------------------------------
-- Tables
------------------------------------------------------------------------------

create table public.companies (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 2 and 80),
  -- Same rules as src/lib/company-address.ts. A test checks that they agree.
  slug text not null unique check (
    slug ~ '^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$'
    and slug not in (
      'www', 'app', 'api', 'admin', 'mail', 'smtp', 'send', 'ftp',
      'ns1', 'ns2', 'status', 'help', 'support', 'docs', 'blog',
      'login', 'signup', 'static', 'assets', 'cdn'
    )
  ),
  created_at timestamptz not null default now()
);

-- Links a person to a company with one role. The same person can belong to
-- several companies, with a separate name and role in each.
create table public.memberships (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id),
  user_id uuid not null references auth.users (id),
  role public.member_role not null,
  full_name text not null check (length(trim(full_name)) between 1 and 80),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (company_id, user_id)
);
create index memberships_user_id_idx on public.memberships (user_id);

create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id),
  email text not null check (email = lower(email) and email like '%_@_%'),
  role public.member_role not null check (role <> 'customer'),
  invited_by uuid not null references auth.users (id),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days',
  accepted_at timestamptz
);
-- Only one open invitation per person in each company.
create unique index invitations_open_idx on public.invitations (company_id, email)
  where accepted_at is null;

create table public.audit_log (
  id bigint generated always as identity primary key,
  company_id uuid not null references public.companies (id),
  actor_id uuid, -- who did it; empty means the system did
  action text not null, -- INSERT, UPDATE or DELETE
  table_name text not null,
  record_id uuid not null,
  old_data jsonb,
  new_data jsonb,
  created_at timestamptz not null default now()
);
create index audit_log_company_idx on public.audit_log (company_id, created_at desc);

------------------------------------------------------------------------------
-- The question behind every security rule
------------------------------------------------------------------------------

-- "What is the signed-in person's role in this company?" Empty if none.
create function private.my_role(p_company_id uuid)
returns public.member_role
language sql stable security definer set search_path = ''
as $$
  select role from public.memberships
  where company_id = p_company_id and user_id = auth.uid() and is_active
$$;

------------------------------------------------------------------------------
-- Security rules
------------------------------------------------------------------------------

alter table public.companies enable row level security;
alter table public.memberships enable row level security;
alter table public.invitations enable row level security;
alter table public.audit_log enable row level security;

-- Start from nothing, then allow only what each table needs.
revoke all on public.companies, public.memberships, public.invitations, public.audit_log
  from anon, authenticated;

grant select on public.companies to authenticated;
grant update (name) on public.companies to authenticated;

create policy "Members see their company" on public.companies
  for select to authenticated
  using (private.my_role(id) is not null);

create policy "Admins rename their company" on public.companies
  for update to authenticated
  using (private.my_role(id) = 'admin')
  with check (private.my_role(id) = 'admin');

grant select on public.memberships to authenticated;
grant update (role, is_active) on public.memberships to authenticated;

create policy "Staff see everyone in their company, customers see themselves" on public.memberships
  for select to authenticated
  using (
    private.my_role(company_id) in ('agent', 'team_leader', 'admin')
    or (user_id = (select auth.uid()) and is_active)
  );

create policy "Admins change roles in their company" on public.memberships
  for update to authenticated
  using (private.my_role(company_id) = 'admin')
  with check (private.my_role(company_id) = 'admin');

grant select, delete on public.invitations to authenticated;
grant insert (company_id, email, role, invited_by) on public.invitations to authenticated;

create policy "Admins see invitations" on public.invitations
  for select to authenticated
  using (private.my_role(company_id) = 'admin');

create policy "Admins invite staff" on public.invitations
  for insert to authenticated
  with check (private.my_role(company_id) = 'admin' and invited_by = (select auth.uid()));

create policy "Admins cancel open invitations" on public.invitations
  for delete to authenticated
  using (private.my_role(company_id) = 'admin' and accepted_at is null);

grant select on public.audit_log to authenticated;

create policy "Admins read the audit log" on public.audit_log
  for select to authenticated
  using (private.my_role(company_id) = 'admin');

------------------------------------------------------------------------------
-- Actions. Memberships cannot be inserted directly, only through these.
------------------------------------------------------------------------------

-- The company's public front page needs its name before anyone signs in.
create function public.get_company(p_slug text)
returns table (id uuid, name text, slug text)
language sql stable security definer set search_path = ''
as $$
  select c.id, c.name, c.slug from public.companies c where c.slug = p_slug
$$;

-- Sign up a new company. The person who does it becomes its first admin.
create function public.create_company(p_name text, p_slug text, p_full_name text)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_company_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Please sign in first' using errcode = '42501';
  end if;

  insert into public.companies (name, slug)
  values (trim(p_name), p_slug)
  returning id into v_company_id;

  insert into public.memberships (company_id, user_id, role, full_name)
  values (v_company_id, auth.uid(), 'admin', trim(p_full_name));

  return v_company_id;
end
$$;

-- Anyone signed in may become a customer. If they already belong to the
-- company nothing changes, so blocked people cannot unblock themselves.
create function public.join_as_customer(p_company_id uuid, p_full_name text)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Please sign in first' using errcode = '42501';
  end if;

  insert into public.memberships (company_id, user_id, role, full_name)
  values (p_company_id, auth.uid(), 'customer', trim(p_full_name))
  on conflict (company_id, user_id) do nothing;
end
$$;

-- The role this person has been invited to, or empty if there is no invitation.
create function public.my_invitation(p_company_id uuid)
returns public.member_role
language sql stable security definer set search_path = ''
as $$
  select i.role from public.invitations i join auth.users u on i.email = lower(u.email)
  where u.id = auth.uid() and u.email_confirmed_at is not null
    and i.company_id = p_company_id and i.accepted_at is null and i.expires_at > now()
$$;

-- Accept an invitation. It must match the person's own confirmed email, so
-- "Confirm email" must stay switched on in Supabase.
create function public.accept_invitation(p_company_id uuid, p_full_name text)
returns public.member_role
language plpgsql security definer set search_path = ''
as $$
declare
  v_role public.member_role;
begin
  update public.invitations i
  set accepted_at = now()
  from auth.users u
  where u.id = auth.uid()
    and u.email_confirmed_at is not null
    and i.email = lower(u.email)
    and i.company_id = p_company_id
    and i.accepted_at is null
    and i.expires_at > now()
  returning i.role into v_role;

  if v_role is null then
    raise exception 'No open invitation was found for your email' using errcode = '42501';
  end if;

  insert into public.memberships (company_id, user_id, role, full_name)
  values (p_company_id, auth.uid(), v_role, trim(p_full_name))
  on conflict (company_id, user_id) do update set role = excluded.role, is_active = true;

  return v_role;
end
$$;

------------------------------------------------------------------------------
-- Every company keeps at least one admin
------------------------------------------------------------------------------

create function private.keep_one_admin()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if old.role = 'admin' and old.is_active and not (new.role = 'admin' and new.is_active) then
    -- Lock the company, so two admins cannot remove each other at the same moment.
    perform 1 from public.companies where id = old.company_id for update;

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

create trigger keep_one_admin before update on public.memberships
  for each row execute function private.keep_one_admin();

------------------------------------------------------------------------------
-- Audit log: written by the database itself, and never changed afterwards
------------------------------------------------------------------------------

create function private.write_audit_log()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_old jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  v_new jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  v_row jsonb := coalesce(v_new, v_old);
begin
  if v_old is distinct from v_new then
    insert into public.audit_log
      (company_id, actor_id, action, table_name, record_id, old_data, new_data)
    values (
      -- In the companies table, the row's own id is the company.
      coalesce(v_row ->> 'company_id', v_row ->> 'id')::uuid,
      auth.uid(), tg_op, tg_table_name, (v_row ->> 'id')::uuid, v_old, v_new
    );
  end if;
  return null;
end
$$;

create trigger audit after insert or update or delete on public.companies
  for each row execute function private.write_audit_log();
create trigger audit after insert or update or delete on public.memberships
  for each row execute function private.write_audit_log();
create trigger audit after insert or update or delete on public.invitations
  for each row execute function private.write_audit_log();

create function private.block_audit_changes()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  raise exception 'The audit log cannot be changed' using errcode = '42501';
end
$$;

create trigger append_only before update or delete or truncate on public.audit_log
  for each statement execute function private.block_audit_changes();

------------------------------------------------------------------------------
-- Who may call which function
------------------------------------------------------------------------------

revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on function private.my_role(uuid) to authenticated;

revoke execute on function
  public.get_company(text),
  public.create_company(text, text, text),
  public.join_as_customer(uuid, text),
  public.my_invitation(uuid),
  public.accept_invitation(uuid, text)
from public, anon, authenticated;

grant execute on function public.get_company(text) to anon, authenticated;
grant execute on function
  public.create_company(text, text, text),
  public.join_as_customer(uuid, text),
  public.my_invitation(uuid),
  public.accept_invitation(uuid, text)
to authenticated;
