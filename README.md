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
| Report a problem, rate the service | Own | | | |
| Read tickets and reply | Own | Company | Company | Company |
| Internal notes, AI notes and drafts, urgency and category | | Yes | Yes | Yes |
| Take a free ticket | | Yes | Yes | Yes |
| Give a ticket to someone else, see reports | | | Yes | Yes |
| Team, settings, articles, audit log | | | | Yes |

## How it fits together

```mermaid
flowchart TD
  B["Browser<br>company.thedeskpilot.net"] -->|every page and form| N["Next.js on Vercel<br>finds the company, checks the role"]
  N -->|as the signed-in person| D[("Postgres on Supabase<br>checks every row")]
  B -->|photos and files| F["Private file storage"]
  D -->|something changed| B
  C["pg_cron, every minute"] -->|warn, escalate, assign, close| D
  N -->|new ticket, summary, draft| A["Claude, through Runware"]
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

Logging in to one company does not log you in to another, because each address keeps its own session cookie.

## How a ticket works

1. A customer sends a report from `/desk/new`. The browser uploads any files to private storage first, then calls the database function `create_ticket`.
2. The new ticket appears in every staff inbox without a refresh. [LiveUpdates](src/components/live-updates.tsx) listens for changes and asks the server for fresh content.
3. Replies go through `add_message`, which also moves the status: a staff reply makes it "Waiting for customer", and a customer reply makes it "Needs a reply".
4. Internal notes are messages that only staff can read. The database hides them from customers.
5. Files open through `/desk/files/<id>`, which checks permission and then sends the person to a link that works for one minute.

## What happens by itself

| When | What the system does |
|---|---|
| A ticket arrives | The category sets its urgency. It goes to the available agent for that category with the least work |
| 80% of the reply time has passed | The agent is warned |
| The reply time has passed | The team leader is alerted, and the ticket moves to Overdue |
| Twice the reply time has passed | The admin is alerted |
| An agent leaves, or everyone was away | Waiting tickets go to someone else |
| 7 days after a ticket is solved | It closes |

Work is counted by urgency: urgent 4, high 3, medium 2, low 1. The database runs `private.every_minute()` with `pg_cron`, so this works even when nobody has the site open. The rules are in [the automation migration](supabase/migrations/20261222071249_automation.sql). Admins change categories, agents and reply times on the Settings page.

## AI

Claude models, through Runware, sort new tickets, summarise long conversations and draft replies. A person approves everything a customer reads, and the site works without the AI. See [docs/AI.md](docs/AI.md) for what it may do, how mistakes are caught, and how it is measured.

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
| `src/components` | Forms and other shared pieces of pages |
| `src/proxy.ts` | Chooses the company from the web address |
| `supabase/migrations` | Database tables and security rules |
| `supabase/tests` | Company separation and role tests |
| `supabase/demo`, `scripts` | Demo companies, accounts and tickets |
| `docs` | Design decisions, AI and going-live steps |
| `eval` | Test tickets and scripts for measuring the AI |

## Known limits

- No password reset yet, and customers are not emailed when an agent replies.
- Invitations are not emailed. The admin sends the sign-up link.
- Reply times count nights and weekends.
- The inbox shows at most 100 tickets and has no search.
- Vercel doesn't wait for the GitHub checks, so we run them before pushing.
- The AI missed our own goals for accuracy. See [docs/AI.md](docs/AI.md).
