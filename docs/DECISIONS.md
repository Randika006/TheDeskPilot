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
