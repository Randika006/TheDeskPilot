# Design decisions

The brief asks for these **in your own words**. The facts below are notes to help you remember. Replace each "My words" line before you submit.

## 1. One app for all companies, with a subdomain for each

- **Chosen:** one website and one database. The subdomain says which company it is.
- **Other options:** a path such as `thedeskpilot.net/dialog`, or a separate copy of the app per company.
- **For:** meets the brief's "own address" rule, and a new company needs no new deployment.
- **Against:** a mistake could mix companies, so the database must also enforce separation.
- **My words:** _to write_

## 2. Next.js for both pages and server code

- **Other options:** React with a separate Express server, Django, Laravel.
- **For:** one language and one project to deploy.
- **Against:** Next.js has its own rules to learn, and they change between versions.
- **My words:** _to write_

## 3. Claude models through Runware

- **Other options:** the Claude API directly, or AWS Bedrock.
- **For:** we already had credits, and Runware accepts Claude's own request format, so switching later is small.
- **Against:** one more company that can go down and that sees the messages.
- **My words:** _to write_

## 4. The database enforces company separation

- **Chosen:** one shared set of tables with a `company_id`, protected by Postgres row level security.
- **Other options:** checking only in the website code, or a separate database for each company.
- **For:** a mistake in the website code cannot show another company's data, and there is one database to look after.
- **Against:** the rules are harder to read than normal code, and Supabase's secret key skips them, so that key must stay on the server.
- **My words:** _to write_

## 5. Security tests run in an in-memory Postgres

- **Chosen:** PGlite, which runs our real migration files on every push.
- **Other options:** testing against the live Supabase project, or running Supabase locally with Docker.
- **For:** fast, free, needs no keys, and cannot damage real data.
- **Against:** it imitates Supabase's login part, so we must also test sign-in on the real project.
- **My words:** _to write_

## 6. A separate login for each company address

- **Chosen:** the session cookie belongs to one address only.
- **Other options:** one shared cookie for `*.thedeskpilot.net`, so people log in once.
- **For:** simple, works the same on a laptop, and a session on one company's site is never sent to another's.
- **Against:** someone who belongs to two companies logs in twice, and so does a new admin after creating a company.
- **My words:** _to write_
