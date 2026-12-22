# AI results: practice tickets, before we improved the instructions

40 tickets. "Right" means the same answer as person 1. A copy from 22 December 2026.

## Overall

|  | Category right | Likely range | Urgency right | Urgent tickets caught | Likely range | False alarms | Mood right |
|---|---|---|---|---|---|---|---|
| Keyword rule (no AI) | 65% (26/40) | 50-78% | 20% (8/40) | 0% (0/17) | 0-18% | 0% (0/23) | 45% (18/40) |
| claude-opus-5-6 | 93% (37/40) | 80-97% | 48% (19/40) | 53% (9/17) | 31-74% | 4% (1/23) | 60% (24/40) |
| claude-sonnet-5-6 | 93% (37/40) | 80-97% | 48% (19/40) | 59% (10/17) | 36-78% | 4% (1/23) | 63% (25/40) |
| claude-haiku-5-5 | 90% (36/40) | 77-96% | 50% (20/40) | 59% (10/17) | 36-78% | 4% (1/23) | 55% (22/40) |

## Category right, for each language

|  | English | Sinhala in English letters | Tamil | Sinhala | Tamil in English letters |
|---|---|---|---|---|---|
| Keyword rule (no AI) | 50% (7/14) | 50% (2/4) | 78% (7/9) | 82% (9/11) | 50% (1/2) |
| claude-opus-5-6 | 86% (12/14) | 100% (4/4) | 100% (9/9) | 91% (10/11) | 100% (2/2) |
| claude-sonnet-5-6 | 86% (12/14) | 100% (4/4) | 100% (9/9) | 91% (10/11) | 100% (2/2) |
| claude-haiku-5-5 | 86% (12/14) | 100% (4/4) | 89% (8/9) | 91% (10/11) | 100% (2/2) |

## Cost and speed

|  | Cost of 1,000 tickets | Middle time | Failed |
|---|---|---|---|
| Keyword rule (no AI) | 0 | 0 s | 0 |
| claude-opus-5-6 | $6.19 | 1.8 s | 0 |
| claude-sonnet-5-6 | $3.39 | 1.9 s | 0 |
| claude-haiku-5-5 | $0.21 | 2.3 s | 0 |

## Mistakes, by ticket number

|  | Urgent tickets missed | Wrong category |
|---|---|---|
| claude-opus-5-6 | 5, 12, 52, 60, 69, 80, 102, 105 | 59, 97, 98 |
| claude-sonnet-5-6 | 5, 12, 52, 60, 69, 102, 105 | 59, 97, 98 |
| claude-haiku-5-5 | 12, 52, 69, 72, 98, 102, 105 | 59, 72, 97, 98 |
