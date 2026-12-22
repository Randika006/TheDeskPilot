import path from "node:path";
import { readSheet } from "read-excel-file/node";
import { CATEGORIES, writeText, type LabelFile } from "./files.ts";
import type { Label } from "./scoring.ts";

// Step 1: npm run eval:labels
// Copies the people's answers from the two Excel sheets into labels.json. Names
// and comments stay behind in the sheets, which are never uploaded.

const URGENCIES = ["urgent", "high", "medium", "low"];
const MOODS = ["calm", "unhappy", "angry"];

async function readPerson(name: string): Promise<Record<string, Label>> {
  const [, ...rows] = await readSheet(path.join(import.meta.dirname, name), "Tickets");
  const labels: Record<string, Label> = {};
  const problems: number[] = [];

  for (const [id, , , , category, urgency, mood] of rows) {
    const cells = [category, urgency, mood].map((cell) => String(cell ?? "").trim());
    if (cells.every((cell) => cell === "")) continue; // not labelled yet
    const label = { category: cells[0], urgency: cells[1].toLowerCase(), mood: cells[2].toLowerCase() };
    if (CATEGORIES.includes(label.category) && URGENCIES.includes(label.urgency) && MOODS.includes(label.mood)) {
      labels[String(id)] = label;
    } else {
      problems.push(Number(id));
    }
  }
  console.log(`${name}: ${Object.keys(labels).length} of ${rows.length} tickets labelled.`);
  if (problems.length > 0) console.log(`  Incomplete or misspelled: ticket ${problems.join(", ")}`);
  return labels;
}

const labels: LabelFile = {
  person1: await readPerson("labels-person-1.xlsx"),
  person2: await readPerson("labels-person-2.xlsx"),
};
writeText("labels.json", `${JSON.stringify(labels, null, 1)}\n`);
