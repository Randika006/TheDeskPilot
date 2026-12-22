-- Runs the check every minute, even when nobody has the website open.
-- The tests skip files that end in _cron.sql, because the in-memory database
-- has no scheduler. They call private.every_minute() themselves.

create extension if not exists pg_cron with schema pg_catalog;

select cron.schedule('every-minute', '* * * * *', 'select private.every_minute()');

-- pg_cron writes down every run. Keep one week.
select cron.schedule(
  'clean-cron-history', '0 3 * * *',
  $$delete from cron.job_run_details where end_time < now() - interval '7 days'$$
);
