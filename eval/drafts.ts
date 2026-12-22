import { draftReply } from "../src/lib/ai/conversation.ts";
import { hasFile, readTickets, writeText } from "./files.ts";

// npm run eval:drafts
// Writes AI draft replies for some practice tickets into a sheet, so that
// people who speak the language can judge them. Open it in Excel.

const SHEET = "drafts-to-check.csv";
if (hasFile(SHEET)) {
  console.error(`Stop: eval/${SHEET} is already there, and people may have written in it.`);
  process.exit(1);
}

const FOR_EACH_LANGUAGE = 5;
const ARTICLES = [
  { title: "How to restart your router", body: "Switch the router off at the wall. Wait 30 seconds and switch it on again. Wait 3 minutes until the light called \"Internet\" is green." },
  { title: "Charged twice", body: "Sometimes a bank shows a payment twice while it is being processed. If both payments are still there after 3 working days, send us the date, the amount and the last 4 digits of the card." },
  { title: "Delivery times", body: "Orders inside Sri Lanka usually arrive in 3 to 5 working days." },
  { title: "Something arrived broken", body: "Send us a photo of the item and of the box within 7 days, together with your order number." },
];

const seen: Record<string, number> = {};
const tickets = readTickets("practice").filter((ticket) => {
  seen[ticket.language] = (seen[ticket.language] ?? 0) + 1;
  return seen[ticket.language] <= FOR_EACH_LANGUAGE;
});

const rows = await Promise.all(tickets.map(async (ticket) => {
  const { answer } = await draftReply({
    company: "Demo Company", agent: "Kasun", subject: "", articles: ARTICLES,
    lines: [{ from: "customer", text: ticket.text }],
  });
  return [String(ticket.id), ticket.language, ticket.text, answer.reply, answer.article ?? "", "", "", "", ""];
}));

const HEADINGS = [
  "No.", "Language", "Ticket", "AI draft", "Article used",
  "Is everything true? (Yes/No)", "Natural language? (Yes/No)", "Polite? (Yes/No)", "Would you send it? (Yes / After changes / No)",
];
const cell = (text: string) => `"${text.replaceAll('"', '""')}"`;
// The first character tells Excel that the file has Sinhala and Tamil letters.
writeText(SHEET, `\uFEFF${[HEADINGS, ...rows].map((row) => row.map(cell).join(",")).join("\r\n")}\r\n`);
console.log(`Wrote ${rows.length} drafts to eval/${SHEET}`);
