# Going live

Do these in order. Steps 1 to 3 need your own accounts.

1. **GitHub:** push this project to a repository.
2. **Vercel:** choose Add New > Project, import the repository, and add the environment variable `ROOT_DOMAIN` set to `thedeskpilot.net` (no `https://`). Deploy. The `.vercel.app` address shows the main website.
3. **Domain:** in the Vercel project, open Settings > Domains and add both `thedeskpilot.net` and `*.thedeskpilot.net`. At the company where you bought the domain, change the nameservers to `ns1.vercel-dns.com` and `ns2.vercel-dns.com`. This can take hours. If the domain was used with another DNS service before, such as Cloudflare, remove it there too. Some internet providers keep asking the old copy.
4. **Check company addresses:** open `https://test.thedeskpilot.net`. It should say "Support desk: test" with a padlock in the browser.
5. **Check automatic updates:** push a small change, then open `/api/health` on the live site. `version` should match the new commit on GitHub.

If you change `ROOT_DOMAIN` in Vercel, redeploy so it takes effect.

## Supabase settings

Set these in both projects (`deskpilot-dev` and the live one), under Authentication.

1. **Confirm email** must stay on. Staff invitations trust the confirmed email address, so switching it off would let someone claim another person's invitation.
2. **URL configuration:**

   | Setting | Live project | `deskpilot-dev` |
   |---|---|---|
   | Site URL | `https://thedeskpilot.net` | `http://localhost:3000` |
   | Redirect URLs | `https://thedeskpilot.net/auth/confirm` and `https://*.thedeskpilot.net/auth/confirm` | `http://localhost:3000/auth/confirm` and `http://*.localhost:3000/auth/confirm` |

3. **Email (SMTP):** host `smtp.resend.com`, port `465`, username `resend`, password: a Resend API key with sending access only. Sender: `no-reply@mail.thedeskpilot.net`, name `DeskPilot`.

## AI settings

In Vercel, under Settings > Environment Variables, add `RUNWARE_API_KEY` for Production and mark it as sensitive. `SUPABASE_SECRET_KEY` is already there from the Supabase connection. Redeploy after adding a key. Without these keys the site works, with the AI switched off.

## Database changes

Every change is a file in `supabase/migrations`. Load it into `deskpilot-dev` first, test it, then load the same file into the live project **before** pushing code that needs it.

The live project gives the server key (`service_role`) no automatic permissions on new tables or functions, but `deskpilot-dev` does. If server code needs that key, grant the permission in the migration itself. Otherwise it works in dev and fails on the live site.
