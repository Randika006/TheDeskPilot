# DeskPilot: rules and change log

DeskPilot is a customer support system that many companies share. It is a one-week campus project, and its owner must be able to explain every line. Read this file before changing anything. The brief is in `DeskPilot.pdf` and the plan is in `PLAN.md`.

## Working rules

1. **Commit only as the GitHub user `Randika006`.** The name and email are in this repository's local git config. Add no co-author lines.
2. **Add an entry to the change log below in the same commit** as any change to features, the database, security or deployment.
3. **Simple code beats clever code.** Someone will have to explain it and change it live. Use plain names and short comments that say why.
4. **No secrets in the repository.** Keys go in `.env.local` or in Vercel and Supabase settings. Never commit an `.env` file except `.env.example`.
5. **Use made-up customer data only.** Customer messages will go to an outside AI provider.
6. **`docs/DECISIONS.md`:** add the facts for each new decision, but leave "My words" for the project owner to write.
7. **Pushing to `main` updates the live site.** Run every check first.

## Security rules

1. Every table has a `company_id`, row level security switched on, and rules built on `private.my_role(company_id)`. `companies` uses its own `id`. Exceptions: `platform_admins` and `auth_requests` belong to no company, so they have row level security with no rules at all, and only functions use them.
2. In every migration, first take permissions away from `anon` and `authenticated`, then grant only what is needed. If server code needs the `service_role` key, grant that too, because the live project gives it nothing automatically.
3. Every new table gets tests that try to read and change another company's rows. Tables whose rows can change also get the audit trigger. Messages and files can never change, so they are their own record. `platform_admins` and `auth_requests` have no audit trigger, because the audit log needs a company.
4. Every private page and server action starts with `requireMember()`. This is for sending people to the right page. The database is the real protection. The superadmin pages use `requirePlatformAdmin()` instead, and `/companies` and `/new-company` use `getPerson()`, because they belong to no company.
5. When an action receives an id from the browser, always load the row with `company_id` too. Being staff of *a* company doesn't mean being staff of *that* company.
6. Every `<form>` has `method="post"`, so nothing private can end up in the web address. The only exception is a search box, which changes nothing.
7. Use `getClaims()` to check who someone is. Never trust `getSession()` on the server.
8. **Confirm email** stays on in Supabase, because staff invitations trust the confirmed address.
9. The correct answers in `eval/` come from people. Never fill them in with an AI, and never tune a prompt on the `final` tickets.
10. People change tickets only through database functions such as `add_message`. There are no direct write permissions on the ticket tables.
11. Anything private that the browser loads, such as `/desk/files/...`, is sent with `cache-control: no-store`.
12. AI output is a suggestion. A person approves every reply sent to a customer.
13. **Check every value twice:** in the page or action for a friendly message, and in the database (a CHECK rule, a trigger or the function), because anyone can call Supabase directly. New text columns get the `clean_text` trigger and a CHECK on the stored length.

## Changing the database

1. Add a new file in `supabase/migrations`. Never edit one that has already been loaded into the live project.
2. Run `npm test`. The tests load the real migration files.
3. Load it into `deskpilot-dev` and try it.
4. Load it into the live project **before** pushing code that needs it. Ask the project owner first.

## Checks before every push

`npm test`, `npm run lint`, `npm run typecheck`, `npm run build`

## Things that surprised us

- After a form redirects, Next.js loads the next page through its own internal address. Always get the visitor's address from `getVisitorHost()`, never from the `host` header directly.
- The company name rules exist twice: in `src/lib/company-address.ts` and in the database. A test fails if they differ.
- `/auth/...` is not rewritten to a company page, so one route handles email links for every address.
- Live updates must call `supabase.realtime.setAuth()` before `subscribe()`. Otherwise the browser joins as an anonymous visitor and may receive nothing.
- `select` boxes don't redraw when somebody else changes the value. Give the form a `key` that contains the value.
- If a company address fails with `NXDOMAIN` on one network but works on another, that network's DNS is out of date. Compare it with `nslookup <address> 1.1.1.1`.
- Colours have names in `src/app/globals.css`, such as `brand` and `muted`. Use those, not `teal-800`.
- The reply clock lives in one trigger, `private.keep_reply_clock`. Never set `waiting_since`, `reply_due_at` or `escalation_level` anywhere else, except in `check_deadlines`.
- Lock the company with `for no key update`, not `for update`. The stronger lock blocks audit log writes and can cause a deadlock.
- The tests skip migration files that call `cron.schedule(`, because PGlite has no scheduler. A stand-in `cron` schema lets functions that only read the scheduler's tables be tested.
- Postgres `trim()` removes only spaces, not new lines or tabs. Use `private.clean()`. The `clean_text` trigger runs it on names, titles and messages before they are saved.
- `private.clean()` is called by CHECK rules, which run as the person who writes. So every migration that revokes all functions in `private` must grant `clean` again.
- Cutting text with `.slice()` can split an emoji in two, and the database then refuses the whole message. Use `cutText()` from `src/lib/form.ts`.
- Never look a value from the web address up in an object (`NOTICES[from]`): `?from=__proto__` finds an object and crashes the page. Compare with the known values.
- A busy button uses `aria-disabled`, not `disabled`. A disabled button loses the keyboard focus.
- `src/proxy.ts` puts the visitor's path in the `x-visitor-path` header on every request, so that the login can bring them back. Always read it through `safeNext()`.
- When a paused company opens again, `platform_set_paused` moves its reply clocks forward by the paused time. It is the one exception to the rule about `keep_reply_clock` and `check_deadlines`.
- A pause skips system changes (the every-minute check and the AI) quietly, and refuses people's changes. The trigger can't tell them apart in any other way than "no signed-in person".
- `src/app/c/[company]/desk/loading.tsx` lets a page start before its checks are finished. The layout still sends strangers to the login first. A missing ticket shows "We can't find that" with status 200.
- Everything that a person typed goes through `escapeHtml` in `src/lib/email-design.ts` before it goes into an email.
- The files in `supabase/email-templates` are written by a test. After changing the design, run `npx vitest run -u` and paste them into Supabase again.
- `may_reset` is a cookie that `/auth/confirm` sets for 15 minutes. Without it, `/reset-password` doesn't open.
- On the site, only `src/lib/server-key.ts` may read `SUPABASE_SECRET_KEY`, and only to call the `ai_...` functions and `allow_auth_request`. Those functions are granted to `service_role` only. `scripts/demo.ts` also uses the key, but only a person runs that, by hand.
- Never send internal notes to `draftReply`. The customer will read the result.
- Files in `src/lib/ai` import each other with `.ts` at the end, so a script can also run them without Next.js.
- Runware doesn't accept Claude's `fallbacks` setting.
- `proxy.ts` is what older Next.js versions called `middleware.ts`.
- The login cookie is shared across `*.thedeskpilot.net` through one helper, `src/lib/supabase/login-cookie.ts`, used by the proxy, the server client and the browser client. The browser needs the domain too, so `next.config.ts` copies `ROOT_DOMAIN` into `NEXT_PUBLIC_ROOT_DOMAIN`. Browsers don't share cookies between `localhost` addresses, so on a laptop each address still logs in on its own.
- A superadmin is a row in `platform_admins`, not a company role. `private.is_platform_admin()` also requires `aal2` (an authenticator-app code), so every `platform_...` function and the `/platform` pages need both the row and the second login step.
- Pausing a company works through `private.my_role()` returning nothing when `companies.paused_at` is set, which closes almost every rule at once. The few functions that read `memberships` without `my_role` (joining, invitations, uploads, help, AI, the every-minute check) check `private.is_paused` themselves, and triggers `stop_when_paused` block writes to memberships, tickets and messages.
- A password chosen before an email is confirmed may belong to a stranger who signed up first with that email. Supabase keeps it through the normal confirmation link, and drops the real owner's password (tested on `deskpilot-dev`, and in its source). So sign-up uses only emailed codes, people choose a password afterwards on My account, and the trigger `clear_unconfirmed_password` on `auth.users` clears any password at the moment an account is confirmed. Never add a password field back to sign-up.
- Customers never read the `tickets` table. They read their tickets through `my_tickets()` (use `findTicket()` in `src/lib/tickets.ts` for one ticket). Never add a customer branch to the tickets rule, or the urgency is visible again.
- A chat ticket has no title field: `makeTitle()` in `src/lib/form.ts` turns the first message into one, and `desk/new/actions.ts` uses it when the form has no `subject`.

## Change log

Newest first.

### 23 December 2026

- **Fixes from checking the brief** (four AI reviewers compared every point of `DeskPilot.pdf` with the code and the live site). New migration `..._review_fixes.sql`, tests in `review-fixes.test.ts` (217 tests).
  - **Login limit:** anyone could call `allow_auth_request` with someone else's email and use up their hourly limit, which locked them out. Now only our server may call it, through `src/lib/server-key.ts`, which also holds the AI's use of the secret key.
  - **AI drafts** use only articles that are shown to customers, so a draft can't quote a staff-only article.
  - **Translate any message:** staff can press "Translate to English" under any customer message. The answer is shown under the message and not saved. New AI feature `translate`.
  - **Reports:** each agent's usual time to solve, and ratings of 1 or 2 by category, which also count when the AI is off.
  - **Changing the category** moves a ticket that still needs an answer to an available agent who handles the new category, if its agent doesn't.
  - **Email when solved:** the customer is asked to rate the service, once for each time the ticket is solved. It shares the limit of 20 reply emails a day.
  - **Ticket buttons** (rate, status, details, assign) now check that the ticket belongs to this company's address first (security rule 5).
  - **Audit log** has pages instead of only the latest 100 changes.
  - **Docs:** `AI.md` now covers translation, privacy in detail, what was never measured, and the staff-only article risk. The front page no longer says that every message is translated. `GO-LIVE.md` step 4 is up to date.
- **Urgency hidden from customers:** customers could read their own ticket's urgency and deadline counters by calling the database directly. Staff and customers share one database role, so a single column can't be hidden from one of them. Now only staff may read the `tickets` table. Customers read their tickets through `my_tickets(company)`, which leaves out `priority`, `escalation_level`, `late_replies`, `waiting_since` and `assigned_at`, and the messages rule uses `private.is_my_ticket()`. The reply-by time stays visible, because it is our promise to the customer. Customers no longer get live events for the tickets table, only for new messages. New migration `..._hide_urgency_from_customers.sql`, tests in `tickets.test.ts` (209 tests).
- **Superadmin login fix:** `/platform` and `/platform/code` showed "We can't find that" whenever the visitor wasn't logged in, for example after the login ran out. Now they go to the login and come back to the panel afterwards, with a password or an emailed code. Only a logged-in person who isn't a superadmin still sees "not found". `safeNext()` now also accepts `/platform` pages, and the main site's login and sign-up keep `next`. No database change.
- **No passwords before confirming:** a stranger who signed up first with someone's email could keep their own password after the real owner confirmed, and use their account or take a staff invitation (tested on `deskpilot-dev`). Sign-up now uses only an emailed code, on the main site and on company sites. People choose a password afterwards on My account, if they want one. A new trigger on `auth.users` clears any password when an account is confirmed. Demo accounts, which are created already confirmed, keep theirs. New migration `..._no_password_before_confirming.sql`.
- **Second review, everything fixed:** six AI reviewers checked security, correctness, the database, UI/UX, tests and docs, and input validation. They found no way between companies, but about 90 smaller problems.
  - **Database (new migration `..._validation_and_fixes.sql`):** the database cleans and checks text itself, including direct calls to Supabase. Invitations need a real email address. Uploads need the exact path. Alerts are read "now". There is a per-person limit on login emails (`allow_auth_request`). Opening a paused company moves its clocks forward. A pause can no longer stop the every-minute check for other companies. The AI stays quiet when switched off.
  - **Fixes:** `?from=__proto__` crashed the login page. Search crashed on `%00`. A chat message with an emoji at character 80 never sent. Replies didn't check the ticket's company. Bad file lists crashed actions. A link in an email lost its page at login. Staff who opened `/chat` landed in their inbox. Switching the AI off was ignored by the desk. Login on `*.vercel.app` failed silently. A superadmin got a vague error when changing their password.
  - **UI:** warnings in words, not only red. Keyboard focus stays on busy buttons. A confirmation box before pausing. Named copy buttons. The superadmin menu marks the current page. Loading pages for `/platform` and `/companies`.
  - **Tests:** 204, including a new `validation.test.ts`.
- **Easy customer chat, company dashboard and superadmin panel:** customers now start a chat at `/chat` with just a name and an emailed 6-digit code (no password); the message's start becomes the ticket title and the AI picks the category. Admins share the chat with a link or a one-line website button (`public/chat-button.js`). Login is now shared across all addresses (one cookie for `*.thedeskpilot.net`; this changes decision 6), and `/companies` lets people with several companies choose one. Team leaders and admins get an Overview dashboard, admins get a Customers page (block/unblock) and can rename the company. New superadmin panel at `/platform` for the owners of DeskPilot: numbers only, pause a company, switch its AI off; guarded by an authenticator-app code (`aal2`) checked in the database. New migrations `..._platform.sql`, `..._dashboard.sql`, `..._platform_cron.sql`, with tests in `platform.test.ts` and `dashboard.test.ts`. Supabase email templates now carry a login code; the new "Magic Link" template is `login-code.html`.
- **Flight paths:** the log in, sign-up and password pages have a background where messages fly to the form (`src/components/flight-paths.tsx`). Keep it under 5 seconds in total: longer movement needs a pause button. Phones don't show it, and people who ask for less motion see the finished picture.
- **Logo and email design:** a real logo, a D-shaped speech bubble with a pilot's pointer, for light and dark backgrounds. The files and rules are in `public/brand`. The browser icon follows the visitor's theme. All emails share one design in `src/lib/email-design.ts`, with dark mode and a plain-text version. **The files in `supabase/email-templates` must be pasted into the Supabase dashboard by hand.**
- **Public help centre:** admins choose which articles customers can read at `/help` on the company's address, with search. Matching articles appear while a customer types the title of a new ticket. Articles are for staff only until an admin ticks "Show to customers". New migration `..._help_centre.sql`. The demo articles are public.
- **Accounts and emails:** password reset, a My account page, an email to the customer when staff reply, and emailed invitations. The database gives out addresses and keeps the limits: 40 emails a day in total, and for each company 20 replies and 5 invitations. Emails never contain the reply itself. They need `RESEND_API_KEY`; without it the site works and sends nothing. New migration `..._emails_and_accounts.sql`.
- **Marketing site:** a full front page with real product pictures and made-up data, privacy and terms pages, a better front page for each company, `sitemap.xml`, `robots.txt`, a sharing picture, and security headers in `next.config.ts`. Everything on the front page must be true, and its AI numbers must match `docs/AI.md`. `src/lib/contact.ts` holds the public contact address.
- **New desk design:** side menu with icons, a menu button on phones, coloured status labels, search by title or ticket number, counts on each list, pages of 50 tickets, and helpful empty pages. Staff choose "Reply to customer" or "Internal note" before writing, and a note turns the box amber. Customers see their progress and when to expect a reply. New admins get a setup guide. Added `lucide-react` for icons. No database change.

### 22 December 2026

- **Day 7, documents:** checked every point of the brief against the code and the live site. The README now has the demo accounts, a table of roles, a diagram and the known limits. `PLAN.md` says what we did differently and what is still open. No code changed.
- **Second person's labels:** two people chose the same category for 85% of 40 tickets, and the same urgency for 70%. The AI is close to that for urgency, but not for category. Details are in `docs/AI.md`.
- **AI measured, and the model changed to Claude Sonnet 5.6.** On the 80 final tickets it caught 84% of the urgent ones (keyword rule: 20%) and matched the person's category for 69% (keyword rule: 63%). Results and weak points are in `docs/AI.md`. The instructions now raise the urgency for customers who already waited or lost money by mistake. **The final tickets are used up: never run or tune on them again.**
- **First real labels:** person 1 labelled all 120 test tickets. The AI's category matches in 93% of the practice tickets, but urgency in only 48%, partly because the first labels were not steady. Added `npm run eval:label again` for a second round. The reasons are in `eval/README.md`. 
- **A page for labelling:** `npm run eval:label 1` replaces the Excel sheets and saves in `eval/labels.json`. It runs only on your own computer. Also a trial score with AI labels, marked in `docs/AI.md` as not evidence. AI labels must never go into `eval/labels.json`.
- **Day 6, measuring the AI:** scripts that ask three models and a simple keyword rule to sort the test tickets, and compare them with people's answers. Also a sheet for people to judge 21 draft replies. The method is in `eval/README.md`. **There are no scores yet, because no tickets are labelled.**
- **Day 6, demo data:** two made-up companies, 9 accounts and a month of tickets, in `supabase/demo/demo-data.sql` and `scripts/demo.ts`. Not loaded into dev or live yet. Every page was checked at phone size.
- **Fixes from testing our own system:** four AI testers attacked and used a local copy. Fixed: AI buttons that worked on another company's ticket, passwords in the web address if a form was sent too early, invitations that outlived the people involved, customers who couldn't accept an invitation, tickets stuck with former agents, unfair ratings in reports, lost drafts, and missing limits. New migration `..._found_by_testing.sql`, with a test for each database problem.
- **Day 5, AI, ratings and reports:** the AI sorts new tickets, writes summaries and drafts replies from the company's articles. Customers rate solved tickets. Reports for team leaders and admins. Limits on tickets and AI requests. New migration `..._ai_ratings_reports.sql`, new `docs/AI.md`.
- **AI test set:** 120 made-up tickets in `eval/`, with sheets for people to label. The method is in `eval/README.md`.
- **Day 4, automation:** categories with a starting urgency, fair automatic assignment, agents can stop new tickets, reply deadlines per urgency, warnings and escalation every minute (`pg_cron`), alerts, a Settings page, and an Overdue list. Solved tickets close after 7 days. New migrations `..._automation.sql`, `..._cron.sql`, `..._audit_system_actions.sql`.
- **First real use of the live site:** sign-up, confirmation email, new company, customer sign-up, a ticket with a photo, a reply and live updates all worked. Email is sent through Resend. Removed an old copy of the domain's DNS from Cloudflare.
- **Day 3, tickets:** customers report problems with photos and files, staff answer in an inbox that updates by itself, internal notes, statuses, taking and assigning tickets, an error page. New migration `20261222064615_tickets.sql`. Fixed a file link that the browser remembered for the next person on the same computer.
- **Speed:** `vercel.json` now runs the site's code in Dublin (`dub1`), next to the live database in Ireland. Before, it ran in the USA.
- **Rules file:** added this file's rules and change log, and `CLAUDE.md`, which points here.
- **Day 2, pages** (`50ae7fd`, `c884e31`): sign-up, login, new company, welcome, team, invitations and audit log pages. Loaded the tables into the live database. Fixed logging out of a company site showing the main page.
- **Day 2, database** (`fce125f`): companies, memberships, invitations and audit log, with row level security and tests that try to break it.
- **Day 1** (`cf2f678`): app skeleton, an address for each company, GitHub checks, automatic deployment to Vercel, and the domain `thedeskpilot.net`.

### Not done yet

- Known and accepted: limits are for each account, and someone can make several accounts
- People still have to judge the drafts in `eval/drafts-to-check.csv`
- The AI should get a description of each category, not only its name. This needs new test tickets
- `src/lib/contact.ts` is still empty. The owner must choose a public contact address
- Load the demo data into the live site
- "My words" in `docs/DECISIONS.md`, the video and the presentation. See the checklist in `PLAN.md`

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
