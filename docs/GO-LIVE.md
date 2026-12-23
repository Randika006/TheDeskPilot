# Going live

Do these in order. Steps 1 to 3 need your own accounts.

1. **GitHub:** push this project to a repository.
2. **Vercel:** choose Add New > Project, import the repository, and add the environment variable `ROOT_DOMAIN` set to `thedeskpilot.net` (no `https://`). Deploy. The `.vercel.app` address shows the main website.
3. **Domain:** in the Vercel project, open Settings > Domains and add both `thedeskpilot.net` and `*.thedeskpilot.net`. At the company where you bought the domain, change the nameservers to `ns1.vercel-dns.com` and `ns2.vercel-dns.com`. This can take hours. If the domain was used with another DNS service before, such as Cloudflare, remove it there too. Some internet providers keep asking the old copy.
4. **Check company addresses:** open the address of a company that exists, such as `https://kandy-connect.thedeskpilot.net` after loading the demo. It should show the company's page with a padlock in the browser. A name that isn't a company shows "not found".
5. **Check automatic updates:** push a small change, then open `/api/health` on the live site. `version` should match the new commit on GitHub.

If you change `ROOT_DOMAIN` in Vercel, redeploy so it takes effect.

The live site also answers at its own `*.vercel.app` address. `src/proxy.ts` sends those visitors to `thedeskpilot.net`, because the shared login cookie works only there. Preview deployments have no Supabase keys, so they are not used.

## Supabase settings

Set these in both projects (`deskpilot-dev` and the live one), under Authentication.

1. **Confirm email** must stay on. Staff invitations trust the confirmed email address, so switching it off would let someone claim another person's invitation.
2. **URL configuration:**

   | Setting | Live project | `deskpilot-dev` |
   |---|---|---|
   | Site URL | `https://thedeskpilot.net` | `http://localhost:3000` |
   | Redirect URLs | `https://thedeskpilot.net/auth/confirm` and `https://*.thedeskpilot.net/auth/confirm` | `http://localhost:3000/auth/confirm` and `http://*.localhost:3000/auth/confirm` |

3. **Email (SMTP):** host `smtp.resend.com`, port `465`, username `resend`, password: a Resend API key with sending access only. Sender: `no-reply@mail.thedeskpilot.net`, name `DeskPilot`.
4. **Email OTP:** under Authentication > Providers > Email, set "Email OTP Expiration" to `600` (10 minutes) and "Email OTP Length" to `6`. Customers log in with the code in these emails. The expiry also applies to the links for confirming an account and choosing a new password. Leave "Enable Email provider" and "Confirm email" on.
5. **Passwords:** on the same page, set the minimum password length to `8`, the same as the site. Otherwise someone who calls Supabase directly could choose a shorter one.
6. **Rate limits:** under Authentication > Rate Limits, look at "emails sent per hour". Login codes, sign-up and password emails all count. Our own limits per person are in `allow_auth_request`.

## AI settings

In Vercel, under Settings > Environment Variables, add `RUNWARE_API_KEY` for Production and mark it as sensitive. `SUPABASE_SECRET_KEY` is already there from the Supabase connection. Redeploy after adding a key. Without these keys the site works, with the AI switched off.

## Email settings

The site emails customers about replies and invites staff. In Resend, create a new API key with **sending access** only. In Vercel, add it as `RESEND_API_KEY` for Production, mark it as sensitive, and redeploy. Without the key, everything else works.

**Our design for the emails that Supabase sends:** in the live project, open Authentication > Emails. For each row, paste the subject and the whole content of the file, then save. Do this after the site is live, because the emails load the logo from there.

| Template in Supabase | Subject | File in `supabase/email-templates` |
|---|---|---|
| Confirm sign up | `{{ .Token }} is your DeskPilot code` | `confirm-sign-up.html` |
| Magic Link | `{{ .Token }} is your DeskPilot code` | `login-code.html` |
| Reset password | Choose a new password | `reset-password.html` |
| Password changed (under security notifications, switch it on) | Your password was changed | `password-changed.html` |

The "Confirm sign up" and "Magic Link" emails now carry a 6-digit code, because everyone signs up and logs in with a code. "Confirm sign up" goes to people who are new. The "Magic Link" template is what Supabase sends to people who already have an account. The emails for sign-up and new passwords don't use the Resend API key. Supabase sends those, with the SMTP settings above. The links for new passwords use the same `/auth/confirm` address, so no new redirect address is needed.

`src/lib/contact.ts` holds the address that the privacy page shows. Everybody can see it.

## Demo data

Two made-up companies, Kandy Connect and Ceylon Crafts, with a month of tickets. Load it **on the day you record the video**, shortly before the presentation. It works only once, and the tickets without an answer become overdue after 8 and 24 hours.

1. Copy `.env.example` to `.env.demo`. Fill in the Supabase and Runware values of the project you want to use, and add a line `DEMO_PASSWORD=` with a password of at least 12 characters. This file is never uploaded.
2. `npm run demo:accounts` creates 9 confirmed accounts.
3. Open `supabase/demo/demo-data.sql`, paste it in Supabase's SQL editor and run it. It works once: tickets and the audit log can't be deleted.
4. `npm run demo:sort` lets the real AI sort the tickets.

| Role | Kandy Connect | Ceylon Crafts |
|---|---|---|
| Admin | admin@demo.thedeskpilot.net | crafts-admin@demo.thedeskpilot.net |
| Team leader | leader@demo.thedeskpilot.net | |
| Agent | agent1@ and agent2@demo.thedeskpilot.net | crafts-agent@demo.thedeskpilot.net |
| Customer | customer1@, customer2@ and customer3@demo.thedeskpilot.net | customer1@demo.thedeskpilot.net |

Give the password only to the markers. Never write it in this repository. Change it after the marking.

## Database changes

Every change is a file in `supabase/migrations`. Load it into `deskpilot-dev` first, test it, then load the same file into the live project **before** pushing code that needs it.

The live project gives the server key (`service_role`) no automatic permissions on new tables or functions, but `deskpilot-dev` does. If server code needs that key, grant the permission in the migration itself. Otherwise it works in dev and fails on the live site.

## Superadmin (running DeskPilot itself)

The owners of DeskPilot use the panel at `https://thedeskpilot.net/platform`. It shows numbers only and can pause a company or switch its AI off. It never shows any company's customers, tickets or messages.

A superadmin is added only by hand, so a stolen login can't make more of them. For each owner:

1. They sign up or log in normally, with a password or an emailed code.
2. In Supabase (SQL editor), run, with their email:
   ```sql
   insert into public.platform_admins (user_id)
   select id from auth.users where email = 'owner@example.com';
   ```
3. **Straight away**, they open `/platform`, press "Show me the picture to scan", and scan it with an authenticator app (Google Authenticator, Microsoft Authenticator, and so on). Until they do, anyone who can log in as them could set up their own app. From then on, each login asks for the app's 6-digit code before the panel opens.

To remove an owner, delete their row from `public.platform_admins`.

**A lost phone:** another owner opens Supabase > Authentication > Users, finds the account, and deletes its MFA factor. The owner then sets up a new app at `/platform`.

**Changing the password:** Supabase asks an account with an app for the app code first. Open `/platform/code`, enter the code, then change the password on the account page or with a reset link.
