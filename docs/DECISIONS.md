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

## 7. The status says whose turn it is

- **Chosen:** new, needs a reply, waiting for customer, solved, closed. Replies move the status automatically.
- **Other options:** staff set every status by hand, or a longer list that includes "assigned" and "in progress".
- **For:** the inbox always shows who is really waiting, and nobody has to remember to update it.
- **Against:** a "thank you" from the customer opens a solved ticket again.
- **My words:** _to write_

## 8. Tickets change only through database functions

- **Chosen:** functions such as `add_message` check the rules and make all the changes in one step.
- **Other options:** let the website update the tables directly, with a security rule for each column.
- **For:** the message, files and status are saved together or not at all, and the rules are in one place.
- **Against:** more logic is written in SQL, which fewer people know well.
- **My words:** _to write_

## 9. Live updates tell the page to refresh

- **Chosen:** when something changes, the page asks our server for fresh content.
- **Other options:** build the new message in the browser from the live data, or check every few seconds.
- **For:** one place decides what each person sees, so a note cannot leak through a second path.
- **Against:** each change makes every open page of that company load again, which would be too much for a very busy company.
- **My words:** _to write_

## 10. The site runs next to its database

- **Chosen:** the live site's code runs in Dublin, beside the database in Ireland.
- **Other options:** the default (USA), or moving everything to Mumbai.
- **For:** one page asks the database several questions, so that distance counts many times. Company pages went from about 1.1 to 0.6 seconds.
- **Against:** visitors in Sri Lanka are still far from Ireland. Mumbai would be closer, but the live database would have to be created again.
- **My words:** _to write_

## 11. Assignment is a fixed rule, not AI

- **Chosen:** agents for the category first, then the least work, then who has waited longest for a ticket.
- **Other options:** taking turns, letting agents pick, or AI.
- **For:** the same situation always gives the same answer, it is tested, and we can explain it to an agent who complains.
- **Against:** "right agent" beats "fair share". If only one agent handles bills, they get every bill.
- **My words:** _to write_

## 12. Deadlines are checked inside the database, every minute

- **Chosen:** `pg_cron` in Supabase.
- **Other options:** Vercel's own scheduler, or a separate server that is always on.
- **For:** free, runs without the website, and close to the data. Vercel's free plan allows only one run a day.
- **Against:** an alert can be up to a minute late, and the logic is written in SQL.
- **My words:** _to write_

## 13. Escalation tells people, and doesn't change the urgency

- **Chosen:** alert the agent, then the team leader, then the admin. Each step is sent once.
- **Other options:** raise the urgency when a ticket is late, or take it away from the agent.
- **For:** urgency keeps its meaning (how serious the problem is), and reports stay honest.
- **Against:** if everybody ignores the alerts, nothing else happens.
- **My words:** _to write_

## 14. The AI may raise urgency, but only suggest lowering it

- **Chosen:** different rules for the two directions.
- **Other options:** let the AI decide completely, or only ever suggest.
- **For:** a missed emergency is worse than a false alarm.
- **Against:** a customer who picks an urgent category for a small question keeps it urgent until a person looks.
- **My words:** _to write_

## 15. Drafts, not a chatbot

- **Chosen:** the AI writes a draft, and an agent sends it.
- **Other options:** answer customers automatically, or have no AI in replies.
- **For:** saves typing, also in Sinhala and Tamil, and a person catches mistakes.
- **Against:** the customer still waits for a person.
- **My words:** _to write_

## 16. The AI runs after the ticket is saved

- **Chosen:** save first, sort a few seconds later.
- **Other options:** make the customer wait for the AI, or sort tickets in a separate queue.
- **For:** fast for the customer, and nothing is lost if the AI is down.
- **Against:** for a few seconds the ticket may have the wrong category or agent. If the AI fails, it is retried only when staff open the ticket.
- **My words:** _to write_

## 17. The AI is measured against people and against a simple rule

- **Chosen:** people label 120 test tickets. Three models and a keyword search are compared with those labels. The 80 final tickets are used once.
- **Other options:** let another AI judge the answers, or only show good examples.
- **For:** the score means something, and it shows if a cheaper model or no AI would be enough.
- **Against:** labelling takes hours, the tickets are made up, and 80 tickets give only a rough score.
- **My words:** _to write_

## 18. Claude Sonnet 5.6 instead of Opus or Haiku

- **Chosen:** Sonnet 5.6 for all three AI features.
- **Other options:** Opus 5.6, which we used first, or Haiku 5.5.
- **For:** it caught the most urgent tickets in our test (21 of 25), for about half the price of Opus.
- **Against:** Opus caught 20, so the difference between them may be luck. Haiku costs 16 times less, but missed 9. We tested only sorting, not summaries or drafts.
- **My words:** _to write_
