# AI results: final tickets

80 tickets. "Right" means the same answer as person 1. Made by `npm run eval:score final`; don't edit by hand.

## Overall

|  | Category right | Likely range | Urgency right | Urgent tickets caught | Likely range | False alarms | Mood right |
|---|---|---|---|---|---|---|---|
| Keyword rule (no AI) | 63% (50/80) | 52-72% | 39% (31/80) | 20% (5/25) | 9-39% | 5% (3/55) | 74% (59/80) |
| claude-opus-5-6 | 70% (56/80) | 59-79% | 70% (56/80) | 80% (20/25) | 61-91% | 4% (2/55) | 75% (60/80) |
| claude-sonnet-5-6 | 69% (55/80) | 58-78% | 69% (55/80) | 84% (21/25) | 65-94% | 4% (2/55) | 68% (54/80) |
| claude-haiku-5-5 | 71% (57/80) | 61-80% | 64% (51/80) | 64% (16/25) | 45-80% | 0% (0/55) | 64% (51/80) |

## Category right, for each language

|  | English | Tamil | Sinhala in English letters | Tamil in English letters | Sinhala |
|---|---|---|---|---|---|
| Keyword rule (no AI) | 54% (14/26) | 69% (11/16) | 88% (7/8) | 83% (5/6) | 54% (13/24) |
| claude-opus-5-6 | 65% (17/26) | 69% (11/16) | 88% (7/8) | 83% (5/6) | 67% (16/24) |
| claude-sonnet-5-6 | 65% (17/26) | 63% (10/16) | 88% (7/8) | 83% (5/6) | 67% (16/24) |
| claude-haiku-5-5 | 65% (17/26) | 69% (11/16) | 88% (7/8) | 83% (5/6) | 71% (17/24) |

## Cost and speed

|  | Cost of 1,000 tickets | Middle time | Failed |
|---|---|---|---|
| Keyword rule (no AI) | 0 | 0 s | 0 |
| claude-opus-5-6 | $6.33 | 1.6 s | 0 |
| claude-sonnet-5-6 | $3.48 | 1.7 s | 0 |
| claude-haiku-5-5 | $0.22 | 2.2 s | 0 |

## Two people, the same tickets

| Category | Urgency | Mood |
|---|---|---|
| 85% (34/40) | 70% (28/40) | 75% (30/40) |

## Mistakes, by ticket number

|  | Urgent tickets missed | Wrong category |
|---|---|---|
| claude-opus-5-6 | 10, 29, 56, 62, 74 | 2, 6, 9, 15, 18, 21, 26, 34, 44, 45, 48, 53, 57, 58, 70, 73, 79, 81, 94, 101, 106, 107, 116, 120 |
| claude-sonnet-5-6 | 10, 29, 56, 62 | 2, 6, 9, 15, 18, 21, 26, 34, 44, 45, 48, 53, 57, 58, 70, 73, 79, 81, 94, 101, 104, 106, 107, 116, 120 |
| claude-haiku-5-5 | 10, 30, 56, 62, 74, 83, 96, 99, 103 | 2, 6, 9, 15, 18, 21, 25, 26, 34, 44, 45, 48, 53, 57, 70, 73, 79, 81, 94, 101, 106, 116, 120 |
