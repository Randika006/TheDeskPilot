import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { Label, Labels } from "./scoring.ts";

// Reading and writing the files of the AI test.

export type Part = "practice" | "final";
export type Ticket = { id: number; part: Part; language: string; text: string; english: string | null; second_person?: true };
export type Answer = Label & { id: number; language: string; milliseconds: number; inputTokens: number; outputTokens: number };
export type Run = { model: string; part: Part; date: string; answers: Answer[]; failed: { id: number; error: string }[] };

export const CATEGORIES = ["Service not working", "Order or delivery", "Bill or payment", "Question"];
export const URGENCIES = ["urgent", "high", "medium", "low"];
export const MOODS = ["calm", "unhappy", "angry"];

// Dollars for a million tokens in and out: Anthropic's list prices, December
// 2026. Runware lists the same input prices; its output prices are not checked.
export const PRICES: Record<string, [number, number]> = {
  "claude-opus-5-6": [4, 20],
  "claude-sonnet-5-6": [2, 10],
  "claude-haiku-5-5": [0.1, 0.5],
};

const file = (name: string) => path.join(import.meta.dirname, name);
const readJson = (name: string) => JSON.parse(readFileSync(file(name), "utf8"));
export const writeText = (name: string, text: string) => writeFileSync(file(name), text);

export const readAllTickets = (): Ticket[] => readJson("tickets.json");
export const readTickets = (part: Part) => readAllTickets().filter((ticket) => ticket.part === part);

export const answersFile = (part: Part, model: string) => `answers/${part}-${model}.json`;
export const hasFile = (name: string) => existsSync(file(name));
export const readRun = (part: Part, model: string): Run => readJson(answersFile(part, model));

// "natural" says if the Sinhala or Tamil sounds like a real person.
type PersonLabels = Record<string, Label & { natural: boolean }>;
// person1again: person 1 labelled the practice tickets a second time, because
// the first tickets were judged before they were used to the scale.
export type LabelFile = { person1: PersonLabels; person2: PersonLabels; person1again?: PersonLabels };
export const readLabelFile = (): LabelFile => readJson("labels.json");
export function readLabels(): { person1: Labels; person2: Labels; firstRound: Labels; secondRound: Labels } {
  if (!hasFile("labels.json")) return { person1: new Map(), person2: new Map(), firstRound: new Map(), secondRound: new Map() };
  const saved = readLabelFile();
  const toMap = (labels: PersonLabels): Labels =>
    new Map(Object.entries(labels).map(([id, label]) => [Number(id), label]));
  const firstRound = toMap(saved.person1);
  const secondRound = toMap(saved.person1again ?? {});
  // The second answer counts.
  return { person1: new Map([...firstRound, ...secondRound]), person2: toMap(saved.person2), firstRound, secondRound };
}

export function readPart(): Part {
  const part = process.argv[2];
  if (part !== "practice" && part !== "final") {
    console.error('Say which tickets to use: "practice" or "final".');
    process.exit(1);
  }
  return part;
}
