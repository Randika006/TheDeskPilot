# DeskPilot

An online customer support system that many companies can share. Customers report problems as tickets, and each company's staff answer them in that company's own private space.

**Status:** Day 2 of 7, in progress. The site is live at https://thedeskpilot.net and every company address works. The database rules for companies and roles are written and tested, but not connected to the website yet. See [PLAN.md](PLAN.md).

## Run it on your computer

You need Node.js 24 or newer.

```
npm install
cp .env.example .env.local
npm run dev
```

- Main website: http://localhost:3000
- A company's space: http://test.localhost:3000

## How a company gets its own address

1. A visitor opens `dialog.thedeskpilot.net`.
2. [src/proxy.ts](src/proxy.ts) runs before the page and reads the address.
3. [src/lib/company-address.ts](src/lib/company-address.ts) decides whether it is the main website, a company, or not ours.
4. For a company, the proxy shows `src/app/c/[company]/page.tsx` with `company = "dialog"`. The visitor's address bar doesn't change.

This only chooses the page. Protecting each company's data is the database's job.

## How companies are kept apart

Every row belongs to a company. Postgres checks each query against one question, `private.my_role(company_id)`: what is the signed-in person's role in this company? No role means no rows, even if the website code has a bug. This is called row level security.

- Rules: [supabase/migrations](supabase/migrations)
- Tests that try to break them: [supabase/tests](supabase/tests)

The tests run the real migration files in an in-memory Postgres (PGlite), so they need no accounts or keys.

People cannot add themselves to a company directly. They use one of three database functions: `create_company`, `join_as_customer` or `accept_invitation`. Every change is written to `audit_log`, which nobody can edit.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Runs the site on your computer |
| `npm test` | Runs the automated tests |
| `npm run lint` | Looks for common mistakes |
| `npm run typecheck` | Checks the TypeScript types |
| `npm run build` | Builds the version that goes live |

GitHub runs the last four on every push to `main` and on every pull request.

## Main folders

| Path | Contents |
|---|---|
| `src/app` | Pages |
| `src/lib` | Shared logic, with its tests beside it |
| `src/proxy.ts` | Chooses the company from the web address |
| `supabase/migrations` | Database tables and security rules |
| `supabase/tests` | Company separation and role tests |
| `docs` | Design decisions and going-live steps |
