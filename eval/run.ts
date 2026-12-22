import { sortTicket } from "../src/lib/ai/triage.ts";
import { answersFile, CATEGORIES, hasFile, PRICES, readLabels, readPart, readTickets, writeText, type Run, type Ticket } from "./files.ts";

// Step 2: npm run eval:run practice
// Asks each model to sort the test tickets, with the same code as the real
// site, and saves the answers. It never shows them.

const AT_ONCE = 5;

async function runModel(model: string, tickets: Ticket[]): Promise<Run> {
  const run: Run = { model, part: tickets[0].part, date: new Date().toISOString(), answers: [], failed: [] };
  const waiting = [...tickets];

  async function work() {
    for (let ticket = waiting.shift(); ticket; ticket = waiting.shift()) {
      const start = Date.now();
      try {
        const { answer, inputTokens, outputTokens } = await sortTicket({ subject: "", body: ticket.text, categories: CATEGORIES }, model);
        run.answers.push({
          id: ticket.id, category: answer.category, urgency: answer.urgency, mood: answer.mood, language: answer.language,
          milliseconds: Date.now() - start, inputTokens, outputTokens,
        });
      } catch (error) {
        run.failed.push({ id: ticket.id, error: String(error).slice(0, 200) });
      }
    }
  }
  await Promise.all(Array.from({ length: AT_ONCE }, work));
  run.answers.sort((a, b) => a.id - b.id);
  return run;
}

const part = readPart();
const tickets = readTickets(part);

if (part === "final") {
  // People must answer first, so that they can't be influenced by the AI.
  const { person1 } = readLabels();
  const missing = tickets.filter((ticket) => !person1.has(ticket.id)).length;
  if (missing > 0) {
    console.error(`Stop: ${missing} final tickets are not labelled by a person yet.`);
    process.exit(1);
  }
}

await Promise.all(Object.keys(PRICES).map(async (model) => {
  // The final tickets are used once. Trying again until the score looks good is cheating.
  if (part === "final" && hasFile(answersFile(part, model))) {
    return console.log(`${model}: already done, not asked again.`);
  }
  const run = await runModel(model, tickets);
  // If nothing worked, the connection is broken. Don't save that as a result.
  if (run.answers.length === 0) return console.log(`${model}: nothing worked, not saved. ${run.failed[0].error}`);
  writeText(answersFile(part, model), `${JSON.stringify(run, null, 1)}\n`);
  console.log(`${model}: ${run.answers.length} answers, ${run.failed.length} failed.`);
}));
