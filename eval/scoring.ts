// The arithmetic behind our AI results. No AI and no files here, so it is easy
// to test and to explain.

export type Label = { category: string; urgency: string; mood: string };
// No label means that the AI failed to answer. That counts as wrong.
export type Labels = Map<number, Label>;

export type Score = { right: number; total: number };

export function percent({ right, total }: Score): string {
  return total === 0 ? "-" : `${Math.round((right / total) * 100)}% (${right}/${total})`;
}

// With few tickets, a score can be good by luck. This gives the range that the
// real score is probably in (a 95% Wilson interval).
export function likelyRange({ right, total }: Score): string {
  if (total === 0) return "-";
  const z = 1.96;
  const share = right / total;
  const middle = share + z ** 2 / (2 * total);
  const spread = z * Math.sqrt((share * (1 - share)) / total + z ** 2 / (4 * total ** 2));
  const scale = 1 + z ** 2 / total;
  const show = (value: number) => Math.round(Math.min(Math.max(value / scale, 0), 1) * 100);
  return `${show(middle - spread)}-${show(middle + spread)}%`;
}

// How often the answers are the same as the people's answers.
export function agreement(people: Labels, answers: Labels, field: keyof Label): Score {
  const ids = [...people.keys()];
  return {
    right: ids.filter((id) => answers.get(id)?.[field] === people.get(id)![field]).length,
    total: ids.length,
  };
}

// Of the tickets that people call urgent, how many did the AI call urgent?
export function urgentCaught(people: Labels, answers: Labels): Score {
  const urgent = [...people.keys()].filter((id) => people.get(id)!.urgency === "urgent");
  return { right: urgent.filter((id) => answers.get(id)?.urgency === "urgent").length, total: urgent.length };
}

// Of the tickets that are NOT urgent, how many did the AI call urgent?
export function falseAlarms(people: Labels, answers: Labels): Score {
  const others = [...people.keys()].filter((id) => people.get(id)!.urgency !== "urgent");
  return { right: others.filter((id) => answers.get(id)?.urgency === "urgent").length, total: others.length };
}

export const only = (labels: Labels, ids: Set<number>): Labels => new Map([...labels].filter(([id]) => ids.has(id)));

export function middle(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const half = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[half] : (sorted[half - 1] + sorted[half]) / 2;
}
