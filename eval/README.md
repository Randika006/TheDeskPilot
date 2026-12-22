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

## Known weakness

The tickets were written by the same family of AI that is being tested, so they may be easier for it than real messages. Human labels reduce this problem but don't remove it.
