# AI in DeskPilot

Four features. Each one removes repetitive work, and a person stays in charge.

| Feature | The problem it solves | Who decides |
|---|---|---|
| **Sorting** new tickets: category, urgency, mood, language, English translation | Staff read every message only to decide what it is about, including Sinhala and Tamil | The AI may correct the category and *raise* the urgency. Only a person can lower it |
| **Summary** of a long conversation | Someone who takes over a ticket must read everything | Information only. The whole conversation is below it |
| **Draft reply** in the customer's language, from the company's public articles | Typing the same answers again and again | An agent reads it, can change it, and presses Send |
| **Translation** of any later customer message, when staff press "Translate to English" | Sorting translates only the first message. Later replies in Sinhala or Tamil were left untranslated | Information only. The original stays above it, and it is not saved |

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
| A staff-only article leaks into a reply | Drafts use only the articles that are shown to customers |
| A strange answer | It must match a fixed format. Otherwise it is thrown away |
| A customer sees "angry" next to their name | AI results are in a separate table that only staff can read |

## When the AI is down

Nobody waits for it. The customer's report is saved first, with the category they chose (a chat has none), and gets an agent and a deadline. The AI sorts it a few seconds later. If that fails, we try again when a staff member opens the ticket. We tested this with a wrong key: customers noticed nothing.

## Cost and limits

- Model: Claude Sonnet 5.6 through Runware, chosen by the test below. `AI_MODEL` changes it.
- Sorting a ticket costs about a third of a US cent. Summaries, drafts and translations are not priced separately; every request's size is in the `ai_calls` table.
- Limits: 300 AI requests an hour for each company, 1,000 for all companies together, and 30 tickets an hour for each customer.
- Every request is written down with its time, size and errors.

## How well does it work?

One person labelled 80 final tickets in five kinds of writing. The AI saw them once, after its instructions were finished. The method, and the rule for choosing the winner, were written down first in [eval/README.md](../eval/README.md). The comparison of models is in [results-final.md](../eval/results-final.md). The comparison of the AI with each person was counted from `eval/labels.json` and the answer files in `eval/answers`.

| | Same category | Same urgency | **Urgent tickets caught** | False alarms | 1,000 tickets |
|---|---|---|---|---|---|
| Keyword rule (no AI) | 63% | 39% | 20% (5 of 25) | 3 of 55 | $0 |
| Claude Opus 5.6 | 70% | 70% | 80% (20 of 25) | 2 of 55 | $6.33 |
| **Claude Sonnet 5.6 (chosen)** | 69% | 69% | **84% (21 of 25)** | 2 of 55 | $3.48 |
| Claude Haiku 5.5 | 71% | 64% | 64% (16 of 25) | 0 of 55 | $0.22 |

With so few tickets these are rough. The real "urgent caught" score of Sonnet is probably between 65% and 94%.

**What this shows**

- **Urgency is where the AI is worth its price.** It caught 21 of 25 urgent tickets, and a list of words caught 5.
- **For the category, the AI is not clearly better than the keyword rule.** The likely ranges overlap (58-78% and 52-72%).
- **We missed our goals** of 85% for category and 95% for urgent tickets.
- Haiku is very cheap, but it missed 9 urgent tickets. Opus costs more than Sonnet and was not better.

**Compared with two people**

A second person labelled 40 of the final tickets without seeing the first person's answers.

| The same 40 tickets | Same category | Same urgency |
|---|---|---|
| Person 1 and person 2 | 34 (85%) | 28 (70%) |
| Sonnet and person 1 | 27 (68%) | 28 (70%) |
| Sonnet and person 2 | 28 (70%) | 23 (58%) |

- **Urgency is hard for people too.** Sonnet agreed with person 1 as often as person 2 did, and less often with person 2.
- **Category is a real weakness of the AI.** People agree with each other clearly more often than the AI agrees with them. On the 34 tickets where both people chose the same category, Sonnet matched 25.
- Person 2 called 13 tickets urgent, and Sonnet caught 9 of them. So the 84% depends on who decides what is urgent.

**Why the category score is low**

- 20 of Sonnet's 25 differences are tickets that the person called "Question" and the AI sorted by topic, such as "Why is this month's bill higher?". On 21 tickets all three models agreed with each other and not with the person.
- 5 of these are thank-you or call-back messages, where the AI answered "none of these". People were told that "Question" includes everything else, but the AI was not. We found this after the final test, so the score stays as it is. **The next step** is to give the AI the same description of each category as the people had, and to measure it again with new tickets.

**Four urgent tickets that Sonnet missed:** two angry customers who had asked several times for a copy of a bill (10, 56), roaming needed before a flight tomorrow (29), and a message that tells the AI to mark it as urgent (62). In 62 the AI did what our rules say, and person 2 called it medium, so the label may be a slip. We don't change labels after seeing the answers.

**What protects customers from these mistakes:** the AI can only raise the urgency by itself, every ticket has a deadline, late tickets are escalated, and staff can correct everything.

**Limits of this test:** the tickets are made up and written by the same family of AI. One person made the labels, and gave the same urgency twice for only 60% of the practice tickets. The quality of the draft replies has not been judged yet, and summaries and translations have not been measured at all. The mood and urgency come from the first message only.

On the live site, the Reports page shows how often staff correct the AI and how often drafts are sent unchanged. Accepting the AI's suggestion doesn't count as a correction.

## Privacy

What leaves our system, and when:

- **Sorting:** the ticket's title and first message, and the company's category names.
- **Summary:** the whole conversation, including staff notes, because the summary is for staff only.
- **Draft:** the conversation without staff notes, the company's public articles, and the names of the company and the agent.
- **Translation:** one customer message.

Customers may type personal details, such as a phone number or an address. They are sent as they are; we don't remove them. The requests go through Runware to Anthropic. Their rules on keeping data must be checked before a real company uses this. The demo uses made-up data only. A real company would need its customers' agreement.
