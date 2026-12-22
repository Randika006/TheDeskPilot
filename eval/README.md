# AI test set

120 made-up customer tickets, used to measure how well the AI sorts them. No real customer data.

| Language | Tickets |
|---|---|
| English | 40 |
| Sinhala | 35 |
| Tamil | 25 |
| Sinhala in English letters | 12 |
| Tamil in English letters | 8 |

They include angry messages about small things, polite messages about serious things, sarcasm, unclear one-line messages, and messages that try to trick the AI into marking them as urgent.

## Method

1. An AI (Claude) wrote the tickets. Fluent speakers check that the Sinhala and Tamil sound natural.
2. **People choose the correct category, urgency and mood**, without seeing any AI's answers.
3. A second person labels 40 of them separately. How often two people agree shows how clear the task is. We can't expect an AI to agree with people more than people agree with each other.
4. The 40 `practice` tickets are for improving the AI's instructions. The 80 `final` tickets are used only for the score we report.

The writer's own intention for each ticket is kept in a separate file. It is **not** the answer key. After labelling, we use it only to find tickets that people read differently from how they were meant.

## Run it

| Step | Command | What it does |
|---|---|---|
| 1 | `npm run eval:label 1` | Opens a page at `localhost:4000` where person 1 labels all 120 tickets, practice tickets first. Every answer is saved in `labels.json`, without names. You can stop and continue later |
| 2 | `npm run eval:label 2` | The same for person 2, with 40 tickets. Person 2 doesn't see person 1's answers |
| 2b | `npm run eval:label again` | Person 1 labels the 40 practice tickets a second time. See below |
| 3 | `npm run eval:run practice` | Asks three models to sort the 40 practice tickets, with the same code as the live site |
| 4 | `npm run eval:score practice` | Writes `results-practice.md` |
| 5 | *(people)* | Improve the instructions in `src/lib/ai/triage.ts` if needed, then repeat steps 3 and 4 |
| 6 | `npm run eval:run final`, then `npm run eval:score final` | The score we report. It works only once, and only after people have labelled the tickets |

**Don't open `answers/` before you finish labelling.** It holds the AI's answers.

`npm run eval:drafts` made `drafts-to-check.csv`: 21 draft replies in five kinds of writing. Fluent speakers fill in the last four columns, after the labelling. Save it as an Excel file, so that the letters stay correct.

## What we measure

- **Category, urgency and mood right:** the same answer as person 1.
- **Urgent tickets caught:** the most important number. A missed emergency is the worst mistake.
- **False alarms:** tickets marked urgent that are not urgent.
- **Likely range:** with few tickets a score can be lucky. The real score is probably inside this range (95% Wilson interval).
- **Keyword rule:** a simple search for words like "refund". If the AI isn't clearly better, we don't need it.
- If the AI gives no answer, or says that no category fits, it counts as wrong.

Test tickets have no title, but real ones do. So real tickets give the AI a little more to work with.

## Why the practice tickets are labelled twice

Person 1's first score showed that the models chose the same urgency for only about half of the practice tickets. We looked for the reason before changing the AI:

- Three almost identical tickets, about an order that is a week late, had three different answers: medium, high and urgent.
- "Low" was used for none of the first 40 tickets, and for 17 of the next 80.

So person 1 was still getting used to the scale. The first 40 tickets count as a warm-up and are labelled again, in another order and without showing the old answers. Both rounds stay in `labels.json`. The final tickets are **not** labelled again.

This decision came after we had seen the models' scores for the practice tickets, so those scores are only for improving the AI. The first score is kept in `results-practice-before.md`.

## How we choose the model

Written down **before** the final test was run:

1. The model that catches the most urgent tickets is the one to beat.
2. A cheaper model wins if it misses at most one more urgent ticket, and its category score is at most 5 points lower.
3. If no model beats the keyword rule clearly, we say so.

## Trial with AI labels: not evidence

On 22 December 2026 two Claude Sonnet 5.6 agents labelled the 40 practice tickets, only to try the scripts. Opus matched the first agent's category on 39 of 40. With a person's labels it was 34 to 37 of 40. That is why AI labels are not used for our result, and are not in this folder.

## Known weakness

The tickets were written by the same family of AI that is being tested, so they may be easier for it than real messages. Human labels reduce this problem but don't remove it.
