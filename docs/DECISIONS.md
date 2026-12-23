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

## 6. One login shared across all addresses

- **Chosen:** the session cookie is set for `*.thedeskpilot.net`, so logging in once works on the main site and every company address. After login, `/companies` sends people to their company, or lets them choose.
- **Other options:** a separate cookie per address, so people log in again on each one (this is what we built first, and it is why a new admin used to log in twice).
- **For:** one login for people who belong to several companies, and no second login after creating a company. The database still checks the role on every request, so companies stay separate.
- **Against:** a bug on one company's page could reach the login that also opens that person's other companies. The separate cookie was safer here, but worse to use.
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

## 19. A marketing page with only true claims

- **Chosen:** one page that explains the product, with real pictures of it and made-up data. It says that this is a student project and shows the weak points of the AI.
- **Other options:** no marketing page, or a typical one with customer logos, quotes and three price plans.
- **For:** a company must understand the product before it signs up, and we can defend every sentence.
- **Against:** honest limits may make some visitors leave.
- **My words:** _to write_

## 20. The database decides who gets an email

- **Chosen:** the website sends emails through Resend, but a database function checks the sender, the limits and the address first.
- **Other options:** send from the database itself, or let the website read all addresses with the secret key.
- **For:** a mistake in the website can't give away a list of addresses, and nobody can use our site to send spam.
- **Against:** with 40 emails a day, some customers get none on a busy day. The reply is still on the site.
- **My words:** _to write_

## 21. Help articles are private until an admin publishes them

- **Chosen:** one list of articles, with a switch "Show to customers" that is off at first.
- **Other options:** make every article public, or keep two separate lists.
- **For:** nothing written for the staff is published by accident, and the AI and the customers use the same answers.
- **Against:** an admin can forget to publish a useful article.
- **My words:** _to write_

## 22. Everyone signs up with a code; a password comes later

- **Chosen:** everyone enters a name and email, gets a 6-digit code by email, and is in. On a company's site they become its customer. A password is optional, chosen afterwards on My account.
- **Why it changed:** at first only customers used codes, and staff signed up with a password. Testing showed that a stranger who signs up first with someone's email keeps their own password after the real owner confirms. A trigger now clears any password at confirmation, so a password can only be chosen afterwards.
- **Other options:** a password for everyone (what we had first), or no account at all.
- **For:** nothing to remember, and five steps become three. The chat never asks for a password. The same answer for every email, so nobody learns who has an account.
- **Against:** every code is an email, and our free plan sends 100 a day. Someone could waste them by asking for many codes; a CAPTCHA would be the next step.
- **My words:** _to write_

## 23. A superadmin panel outside the companies

- **Chosen:** a separate list of owners in the database and a panel at `/platform`. They see numbers and can pause a company or switch its AI off, but never read tickets or messages. `private.my_role()` doesn't know them.
- **Other options:** a fifth company role, or no panel (use the Supabase dashboard).
- **For:** a real platform needs a way to stop misuse. Keeping it outside the company roles means the brief's separation still holds: being a superadmin gives no access to any company. An owner who is also a member sees that company only in that role.
- **Against:** more code and tests, and a new kind of power that must be guarded well.
- **My words:** _to write_

## 24. The superadmin panel needs a second step

- **Chosen:** a normal login (password or emailed code) plus a code from an authenticator app. The database checks it (the `aal2` mark in the login), so a stolen password alone is not enough once the app is set up. Until then, whoever can log in as the owner could set up their own app, so the owner sets it up straight after being added.
- **Other options:** a password only, or email codes like the customers.
- **For:** this one account can pause any company, so it deserves more protection. Checking it in the database means a mistake on the page can't skip it.
- **Against:** the owner must set up an app and carry their phone. A lost phone needs another owner to remove the app in Supabase.
- **My words:** _to write_

## 25. Our own limit on login emails, without a CAPTCHA

- **Chosen:** a database function counts requests for codes, accounts, password links, logins and code checks, for each email and each visitor's internet address. For example, 5 codes an hour for one email and 20 from one address.
- **Other options:** a CAPTCHA such as Cloudflare Turnstile, or only Supabase's own limits.
- **For:** nothing for customers to click, no new account, and simple to explain. Supabase's own limits can't tell visitors apart, because every request reaches it from our server.
- **Against:** it protects only requests through our site. Someone who calls Supabase directly from many addresses could still use up the email allowance. Someone could also block one person's codes for an hour by asking for them first.
- **My words:** _to write_

## 26. The database checks every value itself

- **Chosen:** the pages check what people type and give a friendly message, and the database checks it again with triggers and CHECK rules. A trigger removes empty space around text before it is saved.
- **Other options:** check only in the pages, or only in the database.
- **For:** anyone can call Supabase directly with the public key and skip the pages, so only the database is a real guarantee. The pages make the messages friendly.
- **Against:** each rule is written twice, in TypeScript and in SQL, and the two must agree. Tests check both.
- **My words:** _to write_

## 27. Customers read their tickets through a function

- **Chosen:** only staff may read the `tickets` table. Customers read their own tickets through the database function `my_tickets()`, which returns everything except the urgency and the deadline counters.
- **Other options:** accept it (a customer could see their own urgency by calling the database directly); move the urgency into a separate staff-only table; hide single columns.
- **For:** small change, one place to read, easy to test. Single columns can't be hidden, because staff and customers use the same database role. A separate table would change many functions late in the week.
- **Against:** customers get no live updates for ticket changes, only for new messages. A ticket closed without a message shows up on their next page load. Every customer page must use the function, not the table.
- **My words:** _to write_

## 28. Staff translate a customer message only when they ask

- **Chosen:** a "Translate to English" button under each customer message, for staff. The AI translates that one message, and the answer is shown under it, not saved.
- **Other options:** translate every message automatically when it arrives; save each translation; no translation after the first message.
- **For:** no cost for messages that are already in English or that staff can read, nothing new to store or protect, and the original always stays in view. Customers often write a later reply in Sinhala or Tamil, which the sorting step never saw.
- **Against:** staff wait a few seconds, and translating the same message twice costs twice. Translations have not been measured.
- **My words:** _to write_
