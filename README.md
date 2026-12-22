# DeskPilot

An online customer support system that many companies can share. Customers report problems as tickets, and each company's staff answer them in that company's own private space.

**Status:** Day 1 of 7. The app skeleton, company addresses and automatic checks work. Sign-in and tickets are not built yet. See [PLAN.md](PLAN.md).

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

This only chooses the page. Protecting each company's data is the database's job (Day 2).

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
| `docs` | Design decisions and going-live steps |
