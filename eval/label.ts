import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import path from "node:path";
import { CATEGORIES, hasFile, MOODS, readAllTickets, readLabelFile, URGENCIES, writeText } from "./files.ts";

// Step 1: npm run eval:label 1     (or 2, for the second person)
// Opens a page on this computer where a person labels the tickets. Every
// answer is saved in labels.json straight away, so you can stop at any time.

const person = process.argv[2] === "1" ? "person1" : process.argv[2] === "2" ? "person2" : null;
if (!person) {
  console.error("Say who is labelling: 1 or 2.");
  process.exit(1);
}

// Person 1 labels everything, practice tickets first. Person 2 labels 40.
const tickets = readAllTickets()
  .filter((ticket) => person === "person1" || ticket.second_person)
  .sort((a, b) => Number(b.part === "practice") - Number(a.part === "practice") || a.id - b.id);
const labels = hasFile("labels.json") ? readLabelFile() : { person1: {}, person2: {} };

const server = createServer(async (request, response) => {
  const send = (status: number, type: string, body: string) => response.writeHead(status, { "content-type": `${type}; charset=utf-8` }).end(body);

  if (request.method === "GET" && request.url === "/") {
    return send(200, "text/html", readFileSync(path.join(import.meta.dirname, "label.html"), "utf8"));
  }
  if (request.method === "GET" && request.url === "/data") {
    const shown = tickets.map(({ id, language, text, english }) => ({ id, language, text, english }));
    return send(200, "application/json", JSON.stringify({ person, tickets: shown, labels: labels[person] }));
  }
  // Only our own page can send JSON here. Another website can't.
  if (request.method === "POST" && request.url === "/save" && request.headers["content-type"] === "application/json") {
    let body = "";
    for await (const part of request) body += part;
    const { id, category, urgency, mood, natural } = JSON.parse(body);
    const isValid = tickets.some((ticket) => ticket.id === id) && CATEGORIES.includes(category)
      && URGENCIES.includes(urgency) && MOODS.includes(mood) && typeof natural === "boolean";
    if (!isValid) return send(400, "text/plain", "Not a valid answer");
    labels[person][id] = { category, urgency, mood, natural };
    writeText("labels.json", `${JSON.stringify(labels, null, 1)}\n`);
    return send(200, "text/plain", "Saved");
  }
  send(404, "text/plain", "Not found");
});

server.listen(4000, "127.0.0.1", () => console.log("Open http://localhost:4000 in your browser. Press Ctrl+C here to stop."));
