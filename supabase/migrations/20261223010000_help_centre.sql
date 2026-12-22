-- A public help centre for each company.

-- Off at first, so that nothing written for the staff is published by accident.
alter table public.articles add column is_public boolean not null default false;
grant insert (is_public), update (is_public) on public.articles to authenticated;

-- Everybody may read these, also without an account. The table itself stays
-- closed to visitors and customers.
create function public.get_help_articles(p_slug text)
returns table (id uuid, title text, body text)
language sql stable security definer set search_path = ''
as $$
  select a.id, a.title, a.body
  from public.articles a join public.companies c on c.id = a.company_id
  where c.slug = p_slug and a.is_public
  order by a.title
$$;

revoke execute on function public.get_help_articles(text) from public, anon, authenticated;
grant execute on function public.get_help_articles(text) to anon, authenticated;
