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

## Email settings

The site emails customers about replies and invites staff. In Resend, create a new API key with **sending access** only. In Vercel, add it as `RESEND_API_KEY` for Production, mark it as sensitive, and redeploy. Without the key, everything else works.

**Our design for the emails that Supabase sends:** in the live project, open Authentication > Emails. For each row, paste the subject and the whole content of the file, then save. Do this after the site is live, because the emails load the logo from there.

| Template in Supabase | Subject | File in `supabase/email-templates` |
|---|---|---|
| Confirm sign up | Confirm your email address | `confirm-sign-up.html` |
| Reset password | Choose a new password | `reset-password.html` |
| Password changed (under security notifications, switch it on) | Your password was changed | `password-changed.html` |

The emails for sign-up and new passwords don't use this key. Supabase sends those, with the SMTP settings above. The links for new passwords use the same `/auth/confirm` address, so no new redirect address is needed.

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
