-- The system chooses an agent while a customer's report is being saved. The
-- audit log must say that the system did it, not the customer.

create or replace function private.auto_assign(p_ticket_id uuid, p_old_owner uuid default null)
returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  v_agent uuid;
begin
  select private.pick_agent(company_id, category_id) into v_agent
  from public.tickets where id = p_ticket_id;

  if v_agent is not null then
    perform set_config('deskpilot.by_system', 'yes', true);
    update public.tickets set assigned_to = v_agent
    where id = p_ticket_id and assigned_to is not distinct from p_old_owner;
    perform set_config('deskpilot.by_system', 'no', true);
  end if;
  return v_agent is not null;
end
$$;

create or replace function private.write_audit_log()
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
      case when current_setting('deskpilot.by_system', true) = 'yes' then null else auth.uid() end,
      tg_op, tg_table_name, (v_row ->> 'id')::uuid, v_old, v_new
    );
  end if;
  return null;
end
$$;
