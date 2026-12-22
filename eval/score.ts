import { answersFile, hasFile, PRICES, readLabels, readPart, readRun, readTickets, writeText, type Run } from "./files.ts";
import { sortByKeywords } from "./keywords.ts";
import { agreement, falseAlarms, likelyRange, middle, only, percent, urgentCaught, type Labels } from "./scoring.ts";

// Step 3: npm run eval:score practice
// Compares the saved answers with the people's labels and writes a report.

const part = readPart();
const tickets = readTickets(part);
const ids = new Set(tickets.map((ticket) => ticket.id));
const labels = readLabels();
const people = only(labels.person1, ids);

if (people.size < tickets.length) {
  console.error(`Only ${people.size} of ${tickets.length} ${part} tickets are labelled by a person. There is nothing to compare with yet.`);
  process.exit(1);
}

const runs: Run[] = Object.keys(PRICES).filter((model) => hasFile(answersFile(part, model))).map((model) => readRun(part, model));
const contestants: { name: string; answers: Labels; run?: Run }[] = [
  { name: "Keyword rule (no AI)", answers: new Map(tickets.map((ticket) => [ticket.id, sortByKeywords(ticket.text)])) },
  ...runs.map((run) => ({ name: run.model, answers: new Map(run.answers.map((answer) => [answer.id, answer])), run })),
];

const table = (rows: string[][]) =>
  rows.map((row, index) => `| ${row.join(" | ")} |${index === 0 ? `\n|${row.map(() => "---").join("|")}|` : ""}`).join("\n");

function costAndTime(run?: Run): string[] {
  if (!run) return ["0", "0 s", "0"];
  const [priceIn, priceOut] = PRICES[run.model];
  const dollars = run.answers.reduce((sum, answer) => sum + (answer.inputTokens * priceIn + answer.outputTokens * priceOut) / 1_000_000, 0);
  return [
    `$${((dollars / run.answers.length) * 1000).toFixed(2)}`,
    `${(middle(run.answers.map((answer) => answer.milliseconds)) / 1000).toFixed(1)} s`,
    String(run.failed.length),
  ];
}

const sections = [
  `# AI results: ${part} tickets`,
  `${tickets.length} tickets. "Right" means the same answer as person 1. Made by \`npm run eval:score ${part}\`; don't edit by hand.`,
  "## Overall",
  table([
    ["", "Category right", "Likely range", "Urgency right", "Urgent tickets caught", "Likely range", "False alarms", "Mood right"],
    ...contestants.map(({ name, answers }) => {
      const category = agreement(people, answers, "category");
      const caught = urgentCaught(people, answers);
      return [
        name, percent(category), likelyRange(category), percent(agreement(people, answers, "urgency")),
        percent(caught), likelyRange(caught), percent(falseAlarms(people, answers)), percent(agreement(people, answers, "mood")),
      ];
    }),
  ]),
  "## Category right, for each language",
  table([
    ["", ...new Set(tickets.map((ticket) => ticket.language))],
    ...contestants.map(({ name, answers }) => [
      name,
      ...[...new Set(tickets.map((ticket) => ticket.language))].map((language) => {
        const inLanguage = new Set(tickets.filter((ticket) => ticket.language === language).map((ticket) => ticket.id));
        return percent(agreement(only(people, inLanguage), answers, "category"));
      }),
    ]),
  ]),
  "## Cost and speed",
  table([
    ["", "Cost of 1,000 tickets", "Middle time", "Failed"],
    ...contestants.map(({ name, run }) => [name, ...costAndTime(run)]),
  ]),
];

// How often two people agree. An AI can't be expected to do better than that.
const second = only(labels.person2, ids);
if (second.size > 0) {
  const both = only(people, new Set(second.keys()));
  sections.push("## Two people, the same tickets", table([
    ["Category", "Urgency", "Mood"],
    [percent(agreement(both, second, "category")), percent(agreement(both, second, "urgency")), percent(agreement(both, second, "mood"))],
  ]));
}

// How often person 1 gave the same answer twice. It shows how steady the labels are.
const again = only(labels.secondRound, ids);
if (again.size > 0) {
  const before = only(labels.firstRound, new Set(again.keys()));
  sections.push("## Person 1, the same tickets twice", table([
    ["Category", "Urgency", "Mood"],
    [percent(agreement(before, again, "category")), percent(agreement(before, again, "urgency")), percent(agreement(before, again, "mood"))],
  ]));
}

const wrong = runs.map((run) => {
  const answers = new Map(run.answers.map((answer) => [answer.id, answer]));
  const missed = [...people].filter(([id, label]) => label.urgency === "urgent" && answers.get(id)?.urgency !== "urgent").map(([id]) => id);
  const category = [...people].filter(([id, label]) => answers.get(id)?.category !== label.category).map(([id]) => id);
  return [run.model, missed.join(", ") || "none", category.join(", ") || "none"];
});
sections.push("## Mistakes, by ticket number", table([["", "Urgent tickets missed", "Wrong category"], ...wrong]));

const report = `${sections.join("\n\n")}\n`;
writeText(`results-${part}.md`, report);
console.log(report);
