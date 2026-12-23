-- When the every-minute check last worked, for the superadmin's overview. In a
-- file of its own, because the tests have no scheduler (see ..._cron.sql).
create function public.platform_last_check()
returns timestamptz
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform private.require_platform_admin();
  return (
    select max(d.end_time) from cron.job_run_details d join cron.job j on j.jobid = d.jobid
    where j.jobname = 'every-minute' and d.status = 'succeeded'
  );
end
$$;

revoke execute on function public.platform_last_check() from public, anon, authenticated;
grant execute on function public.platform_last_check() to authenticated;
