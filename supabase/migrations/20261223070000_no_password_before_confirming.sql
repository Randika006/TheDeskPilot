-- A password chosen before an email address is confirmed may belong to someone
-- who doesn't own that address. It must not survive the confirmation.
--
-- The attack, tested on deskpilot-dev: a stranger signs up first with your
-- email and their own password. When you sign up, Supabase keeps their password
-- and drops yours. When you click the confirmation link, the stranger can log
-- in to your account. Supabase clears such a password only when the address is
-- confirmed with a code or a magic link, not with the normal sign-up link.
--
-- Our own sign-up never sets a password before confirming: people sign up with
-- an emailed code, and choose a password afterwards on My account.

create function private.clear_unconfirmed_password()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if old.email_confirmed_at is null and new.email_confirmed_at is not null then
    new.encrypted_password := null;
  end if;
  return new;
end
$$;

-- Only when an existing account is confirmed. Accounts created already
-- confirmed, such as the demo accounts, keep their password.
create trigger clear_unconfirmed_password before update on auth.users
  for each row execute function private.clear_unconfirmed_password();

-- Whether the signed-in person can also log in with a password. My account
-- offers "Choose a password" to people who can't.
create function public.has_password()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce(encrypted_password, '') <> '' from auth.users where id = auth.uid()
$$;

revoke execute on function private.clear_unconfirmed_password() from public, anon, authenticated;
revoke execute on function public.has_password() from public, anon, authenticated;
grant execute on function public.has_password() to authenticated;
