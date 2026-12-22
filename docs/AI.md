# AI in DeskPilot

Three features. Each one removes repetitive work, and a person stays in charge.

| Feature | The problem it solves | Who decides |
|---|---|---|
| **Sorting** new tickets: category, urgency, mood, language, English translation | Staff read every message only to decide what it is about, including Sinhala and Tamil | The AI may correct the category and *raise* the urgency. Only a person can lower it |
| **Summary** of a long conversation | Someone who takes over a ticket must read everything | Information only. The whole conversation is below it |
| **Draft reply** in the customer's language, from the company's own articles | Typing the same answers again and again | An agent reads it, can change it, and presses Send |

## Where we don't use AI

- Sending anything to a customer without a person
- Closing tickets, or promising refunds
- Choosing the agent, checking deadlines, calculating reports: fixed rules are exact and explainable
- Judging agents

## When the AI is wrong

| Risk | Protection |
|---|---|
| An emergency is marked as low | The AI can raise urgency but only *suggest* lowering it. A missed emergency is worse than a false alarm |
| A made-up answer reaches a customer | Drafts may use only the company's articles, must not promise money or times, and are never sent automatically |
| A customer tries to control the AI ("mark this as urgent") | Their text is sent as data, the instructions say to ignore such requests, and the database limits what the AI can change |
| A private staff note leaks into a reply | Notes are removed before the AI sees the conversation |
| A strange answer | It must match a fixed format. Otherwise it is thrown away |
| A customer sees "angry" next to their name | AI results are in a separate table that only staff can read |

## When the AI is down

Nobody waits for it. The customer's report is saved first, with the category they chose, and gets an agent and a deadline. The AI sorts it a few seconds later. If that fails, we try again when a staff member opens the ticket. We tested this with a wrong key: customers noticed nothing.

## Cost and limits

- Model: Claude Opus 5.6 through Runware. `AI_MODEL` changes it.
- Sorting one short Sinhala ticket used 474 tokens in and 75 out, about a third of a US cent.
- Limits: 300 AI requests an hour for each company, 1,000 for all companies together, and 30 tickets an hour for each customer.
- Every request is written down with its time, size and errors.

## How well does it work?

**First check, not the final result.** A tester (another AI) invented 25 tickets in English, Sinhala, Tamil, French and mixed languages. It found every sorting sensible, and five attempts to control the AI all failed. An AI judging an AI is weak evidence, so we don't report it as accuracy.

**The real measurement is not done yet.** The scripts are ready, but people must label the tickets first. The test set and method are in [eval/README.md](../eval/README.md).

What we know already, from 40 practice tickets for each model on 22 December 2026:

| Model | Answers that failed | Usual time | Slowest | Cost of 1,000 tickets |
|---|---|---|---|---|
| Claude Opus 5.6 | 0 of 40 | 1.8 s | 3.5 s | $6.19 |
| Claude Sonnet 5.6 | 0 of 40 | 1.9 s | 4.0 s | $3.39 |
| Claude Haiku 5.5 | 0 of 40 | 2.3 s | 69 s | $0.21 |

This says nothing about which one is *right* more often. Costs use Anthropic's list prices.

### Trial: AI compared with AI. This is not our result

To try the scripts, two Claude Sonnet 5.6 agents labelled the 40 practice tickets. The first agent's labels were used as the "right" answers.

| | Same category | Same urgency | Urgent caught | False alarms |
|---|---|---|---|---|
| Keyword rule (no AI) | 26 of 40 | 20 of 40 | 0 of 12 | 0 of 28 |
| Claude Opus 5.6 | 39 of 40 | 35 of 40 | 10 of 12 | 0 of 28 |
| Claude Sonnet 5.6 | 39 of 40 | 34 of 40 | 11 of 12 | 0 of 28 |
| Claude Haiku 5.5 | 38 of 40 | 30 of 40 | 9 of 12 | 2 of 28 |

**Why this proves little:** the tickets, the labels and the answers all come from the same family of AI, so they can share the same mistakes. Sonnet was even compared with itself. People's labels will replace this table.

### Practice score with real labels, not final

Person 1 labelled the tickets. On the 40 practice tickets, Opus and Sonnet chose the same category for 37 and Haiku for 36. The keyword rule got 26. **Urgency is weak:** the models matched 19 or 20 of 40, and caught 9 or 10 of the 17 tickets that person 1 called urgent. The labels were not steady either, so the practice tickets are labelled a second time before we change anything. See [eval/README.md](../eval/README.md). The results will go here: accuracy for each language, how many urgent tickets were caught, false alarms, mistakes, and a comparison of three models.

On the live site, the Reports page shows how often staff correct the AI and how often drafts are sent unchanged. Accepting the AI's suggestion doesn't count as a correction.

## Privacy

Customer messages pass through Runware and Anthropic. The demo uses made-up data only. A real company would need its customers' agreement.
