# AI results: practice tickets

40 tickets. "Right" means the same answer as person 1. Made by `npm run eval:score practice`; don't edit by hand.

## Overall

|  | Category right | Likely range | Urgency right | Urgent tickets caught | Likely range | False alarms | Mood right |
|---|---|---|---|---|---|---|---|
| Keyword rule (no AI) | 78% (31/40) | 62-88% | 35% (14/40) | 0% (0/12) | 0-24% | 0% (0/28) | 43% (17/40) |
| claude-opus-5-6 | 85% (34/40) | 71-93% | 75% (30/40) | 92% (11/12) | 65-99% | 4% (1/28) | 50% (20/40) |
| claude-sonnet-5-6 | 85% (34/40) | 71-93% | 70% (28/40) | 92% (11/12) | 65-99% | 4% (1/28) | 65% (26/40) |
| claude-haiku-5-5 | 85% (34/40) | 71-93% | 78% (31/40) | 83% (10/12) | 55-95% | 4% (1/28) | 63% (25/40) |

## Category right, for each language

|  | English | Sinhala in English letters | Tamil | Sinhala | Tamil in English letters |
|---|---|---|---|---|---|
| Keyword rule (no AI) | 79% (11/14) | 50% (2/4) | 89% (8/9) | 73% (8/11) | 100% (2/2) |
| claude-opus-5-6 | 86% (12/14) | 100% (4/4) | 89% (8/9) | 82% (9/11) | 50% (1/2) |
| claude-sonnet-5-6 | 86% (12/14) | 100% (4/4) | 89% (8/9) | 82% (9/11) | 50% (1/2) |
| claude-haiku-5-5 | 86% (12/14) | 100% (4/4) | 89% (8/9) | 82% (9/11) | 50% (1/2) |

## Cost and speed

|  | Cost of 1,000 tickets | Middle time | Failed |
|---|---|---|---|
| Keyword rule (no AI) | 0 | 0 s | 0 |
| claude-opus-5-6 | $6.39 | 1.7 s | 0 |
| claude-sonnet-5-6 | $3.44 | 1.8 s | 0 |
| claude-haiku-5-5 | $0.21 | 2.2 s | 0 |

## Person 1, the same tickets twice

| Category | Urgency | Mood |
|---|---|---|
| 78% (31/40) | 60% (24/40) | 70% (28/40) |

## Mistakes, by ticket number

|  | Urgent tickets missed | Wrong category |
|---|---|---|
| claude-opus-5-6 | 60 | 51, 67, 72, 76, 80, 86 |
| claude-sonnet-5-6 | 60 | 51, 67, 72, 76, 80, 86 |
| claude-haiku-5-5 | 60, 98 | 51, 67, 72, 76, 80, 86 |
