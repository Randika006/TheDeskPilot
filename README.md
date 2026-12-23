# DeskPilot

An online customer support system that many companies can share. Customers report problems as tickets, and each company's staff answer them in that company's own private space.

**Live site:** https://thedeskpilot.net. Each company has its own address, such as `your-company.thedeskpilot.net`.

| Document | What is in it |
|---|---|
| [docs/DECISIONS.md](docs/DECISIONS.md) | What we chose, why, and the other options |
| [docs/AI.md](docs/AI.md) | Where we use AI, why, and how well it works |
| [docs/GO-LIVE.md](docs/GO-LIVE.md) | How the site was put online, and how to load the demo |
| [PLAN.md](PLAN.md) | The plan we started with, and what changed |

## Try the demo

Two made-up companies. The password is the same for every account, and is given to the markers separately.

| Role | [kandy-connect.thedeskpilot.net](https://kandy-connect.thedeskpilot.net) | [ceylon-crafts.thedeskpilot.net](https://ceylon-crafts.thedeskpilot.net) |
|---|---|---|
| Customer | customer1@demo.thedeskpilot.net | customer1@demo.thedeskpilot.net |
| Agent | agent1@demo.thedeskpilot.net | crafts-agent@demo.thedeskpilot.net |
| Team leader | leader@demo.thedeskpilot.net | |
| Admin | admin@demo.thedeskpilot.net | crafts-admin@demo.thedeskpilot.net |

The demo is loaded shortly before the presentation. `customer1` is a customer of both companies and sees different tickets at each address. `agent1` works only at Kandy Connect and can't see any Ceylon Crafts ticket.

## Who can do what

| | Customer | Agent | Team leader | Admin |
|---|---|---|---|---|
| Report a problem (chat or form), rate the service | Own | | | |
| Read tickets and reply | Own | Company | Company | Company |
| Internal notes, AI notes and drafts, urgency and category | | Yes | Yes | Yes |
| Take a free ticket | | Yes | Yes | Yes |
| Give a ticket to someone else, see the overview and reports | | | Yes | Yes |
| Team, customers, settings, articles, share, audit log | | | | Yes |

## How it fits together

```mermaid
flowchart TD
  B["Browser<br>company.thedeskpilot.net"] -->|every page and form| N["Next.js on Vercel<br>finds the company, checks the role"]
  P["Superadmin<br>thedeskpilot.net/platform"] -->|numbers only, two-step login| N
  N -->|as the signed-in person| D[("Postgres on Supabase<br>checks every row")]
  B -->|photos and files| F["Private file storage"]
  D -->|something changed| B
  C["pg_cron, every minute"] -->|warn, escalate, assign, close| D
  N -->|new ticket, summary, draft| A["Claude, through Runware"]
  N -->|reply or invitation| E["Resend<br>sends the email"]
```

Built with Next.js, TypeScript and Tailwind CSS. Supabase provides the database, logins, files and live updates.

## Run it on your computer

You need Node.js 24 or newer.

```
npm install
cp .env.example .env.local
npm run dev
```

- Main website: http://localhost:3000
- A company's space, once you have created it: http://your-company.localhost:3000

Fill in the two `NEXT_PUBLIC_SUPABASE_...` values in `.env.local` from the `deskpilot-dev` project. Supabase settings are listed in [docs/GO-LIVE.md](docs/GO-LIVE.md).

## How a company gets its own address

1. A visitor opens `dialog.thedeskpilot.net`.
2. [src/proxy.ts](src/proxy.ts) runs before the page and reads the address.
3. [src/lib/company-address.ts](src/lib/company-address.ts) decides whether it is the main website, a company, or not ours.
4. For a company, the proxy shows the pages in `src/app/c/[company]`. The visitor's address bar doesn't change.
5. `getCompany()` in [src/lib/access.ts](src/lib/access.ts) looks the company up. If it isn't registered, the visitor sees "not found".

This only chooses the page. Protecting each company's data is the database's job.

## How companies are kept apart

Every row belongs to a company. Postgres checks each query against one question, `private.my_role(company_id)`: what is the signed-in person's role in this company? No role means no rows, even if the website code has a bug. This is called row level security.

- Rules: [supabase/migrations](supabase/migrations)
- Tests that try to break them: [supabase/tests](supabase/tests)

The tests run the real migration files in an in-memory Postgres (PGlite), so they need no accounts or keys.

People cannot add themselves to a company directly. They use one of three database functions: `create_company`, `join_as_customer` or `accept_invitation`. Every change is written to `audit_log`, which nobody can edit.

## Who can open which page

`requireMember()` in [src/lib/access.ts](src/lib/access.ts) runs at the top of every private page and action. It asks: which company is this, who is signed in, and what is their role? Then it sends people to the right place:

| Visitor | Goes to |
|---|---|
| Not signed in | `/login` |
| Signed in, not a member | `/welcome`, to accept an invitation or continue as a customer |
| Member with the wrong role | `/desk` |

One login works on every address: the session cookie is shared across `*.thedeskpilot.net`, so logging in on the main site also logs you in at your companies. The database still checks your role in each company. After logging in on the main site you reach `/companies`: with one company you go straight to it, with several you pick one.

## How a ticket works

1. A customer starts a chat at `/chat` on the company's address (just a name and an emailed code, no password), or fills in the form at `/desk/new`. Either way the browser uploads any files to private storage first, then calls `create_ticket`. A chat has no title or category: the title is the start of the message and the AI picks the category.
2. The new ticket appears in every staff inbox without a refresh. [LiveUpdates](src/components/live-updates.tsx) listens for changes and asks the server for fresh content.
3. Replies go through `add_message`, which also moves the status: a staff reply makes it "Waiting for customer", and a customer reply makes it "Needs a reply".
4. Internal notes are messages that only staff can read. The database hides them from customers.
5. Files open through `/desk/files/<id>`, which checks permission and then sends the person to a link that works for one minute.

The inbox in [desk/page.tsx](src/app/c/[company]/desk/page.tsx) shows 50 tickets on a page and searches titles and ticket numbers. Customers see their progress and when to expect a reply, but not how urgent we think the problem is: only staff may read the `tickets` table, and customers read their own tickets through `my_tickets()`, which leaves the urgency out.

## Sharing the chat

Admins get a chat link and a one-line website snippet on the Share page. The snippet (`public/chat-button.js`) adds a "Chat with us" button to the company's own website that opens the chat in a new tab. It reads nothing from that website.

## Help articles

Admins write answers on the Articles page. Those marked "Show to customers" are public at `/help` on the company's address, through the database function `get_help_articles`. New articles are for staff only until an admin publishes them. The AI drafts replies only from public articles, so a draft can never quote a staff-only one.

## Signing in

- **Customers** use a code: they enter a name and email at `/chat`, then type the 6-digit code we email them. No password to remember. They become a customer of that company automatically.
- **Everyone signs up the same way:** name, email and the emailed code, at `/signup` or `/chat`. There is no password at sign-up.
- **A password is optional**, chosen afterwards on My account. Then a person can log in with either. One account works at every company and on the main site.
- **Why no password at sign-up:** a password chosen before the email is confirmed may belong to a stranger who signed up first with that email. The trigger `clear_unconfirmed_password` clears any such password when the account is confirmed.

## Emails and passwords

- When staff reply, the customer gets an email with a link, but not the reply itself. Several replies in a row send one email.
- When staff mark a ticket solved, the customer gets an email that asks them to rate the service. Once for each time it is solved.
- Invited staff get an email with the sign-up link.
- The database function decides if an email may be sent, and gives out one address at a time. [src/lib/email.ts](src/lib/email.ts) sends it, with the design in [src/lib/email-design.ts](src/lib/email-design.ts). Without `RESEND_API_KEY`, everything else still works.
- `/forgot-password` sends a link for a new password. Its answer is the same whether or not the account exists.

## What happens by itself

| When | What the system does |
|---|---|
| A ticket arrives | The category sets its urgency. It goes to the available agent for that category with the least work |
| 80% of the reply time has passed | The agent is warned |
| The reply time has passed | The team leader is alerted, and the ticket moves to Overdue |
| Twice the reply time has passed | The admin is alerted |
| An agent leaves, or everyone was away | Waiting tickets go to someone else |
| Staff change the category of a ticket that needs an answer | If its agent doesn't handle the new category and an available agent does, the ticket moves to that agent |
| 7 days after a ticket is solved | It closes |

Work is counted by urgency: urgent 4, high 3, medium 2, low 1. The database runs `private.every_minute()` with `pg_cron`, so this works even when nobody has the site open. The rules are in [the automation migration](supabase/migrations/20261222071249_automation.sql). Admins change categories, agents and reply times on the Settings page.

## Checking what people send

Every value is checked twice: by the page, to give a friendly message, and by the database, because anyone can call Supabase directly with the public key.

- A trigger, `private.clean_text_columns`, removes empty space around names, titles and messages before they are saved. Postgres `trim()` removes only spaces, so a name made of new lines used to pass.
- CHECK rules limit each text by its stored length, and an invitation needs a real email address.
- Uploads must be stored as `company/person/random id`, and file names can't contain control characters.
- Search words and page numbers are cut to sensible limits, without splitting an emoji in two.

**Login limits:** `allow_auth_request` counts requests for codes, accounts, password links, logins and code checks, for each email and each visitor's internet address. For example, 5 codes an hour for one email. Supabase's own limits can't do this, because all requests reach it from our server. Only our server may call it, with the secret key in [src/lib/server-key.ts](src/lib/server-key.ts), so nobody can use up someone else's limit by calling the database directly.

## Running DeskPilot itself (superadmin)

The owners of DeskPilot sign in to `thedeskpilot.net/platform`. They see how many companies, people and tickets there are, how much AI each company uses, and can **pause** a company (its desk closes, nothing is deleted) or switch its **AI** off. They never see any company's customers, tickets or messages: the database refuses it. A superadmin is not a company role, and is added only by hand in the database. Being a superadmin gives no access to any company; an owner who is also a member of a company sees it only in that role.

The panel needs a normal login (password or emailed code) **and** a code from an authenticator app. Someone who isn't logged in is sent to the login and comes back to the panel afterwards; a logged-in person who isn't a superadmin sees "not found". The database checks the second step (the `aal2` mark in the login), not only the page. Supabase also asks for that code before such an account can change its password.

## AI

Claude models, through Runware, sort new tickets, summarise long conversations, draft replies, and translate any customer message into English when staff ask. A person approves everything a customer reads, and the site works without the AI. See [docs/AI.md](docs/AI.md) for what it may do, how mistakes are caught, and how it is measured.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Runs the site on your computer |
| `npm test` | Runs the automated tests |
| `npm run lint` | Looks for common mistakes |
| `npm run typecheck` | Checks the TypeScript types |
| `npm run build` | Builds the version that goes live |
| `npm run eval:...` | Measures the AI. See [eval/README.md](eval/README.md) |
| `npm run demo:...` | Prepares the demo. See [docs/GO-LIVE.md](docs/GO-LIVE.md) |

GitHub runs `test`, `lint`, `typecheck` and `build` on every push to `main` and on every pull request.

## Main folders

| Path | Contents |
|---|---|
| `src/app` | Pages |
| `src/lib` | Shared logic, with its tests beside it |
| `src/lib/ai` | The AI: instructions, requests and saving results |
| `src/components` | Forms and other shared pieces of pages. `ui.tsx` has the basic ones |
| `src/app/globals.css` | The names of our colours |
| `src/app/page.tsx` | The marketing page |
| `public/brand` | The logo, and how to use it |
| `supabase/email-templates` | The emails that Supabase sends for us |
| `src/proxy.ts` | Chooses the company from the web address |
| `supabase/migrations` | Database tables and security rules |
| `supabase/tests` | Company separation and role tests |
| `src/app/platform` | The superadmin panel |
| `supabase/demo`, `scripts` | Demo companies, accounts and tickets |
| `docs` | Design decisions, AI and going-live steps |
| `eval` | Test tickets and scripts for measuring the AI |

## Known limits

- We send at most 40 emails a day about replies and invitations, because of our free email plan. After that, people see the news on the site.
- Login codes and sign-up emails share Supabase's own email limit. Our login limits stop abuse through the site, but someone who calls Supabase directly from many internet addresses could still use it up. A CAPTCHA is the next step.
- The buttons and menus are in English only. Messages can be in any language.
- Reply times count nights and weekends.
- The search looks at titles and ticket numbers, not inside messages.
- No phone app, chat window embedded inside other sites, WhatsApp or Facebook. Customers reach the chat on the company address or through the website button.
- Two-step login is only for superadmins, not for company staff.
- Vercel doesn't wait for the GitHub checks, so we run them before pushing.
- The AI missed our own goals for accuracy. See [docs/AI.md](docs/AI.md).
