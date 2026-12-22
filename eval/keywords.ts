import type { Label } from "./scoring.ts";

// The simplest thing that could replace the AI: looking for words. If the AI
// isn't clearly better than this, we don't need the AI.
// The words were chosen without reading the test tickets.

const CATEGORY_WORDS: [string, string[]][] = [
  ["Bill or payment", [
    "bill", "payment", "paid", "refund", "charge", "invoice", "money", "card",
    "බිල", "ගෙව", "මුදල", "සල්ලි", "பில்", "கட்டண", "பணம்", "salli", "gewwa", "panam", "kattanam",
  ]],
  ["Order or delivery", [
    "order", "deliver", "parcel", "package", "bought", "exchange", "courier",
    "ඇණවුම", "ඕඩර්", "පාර්සල", "බෙදාහැරීම", "ஆர்டர்", "பார்சல்", "டெலிவரி", "oder", "parsal",
  ]],
  ["Service not working", [
    "not working", "doesn't work", "down", "broken", "error", "slow", "internet", "wifi", "signal", "login", "log in", "crash",
    "වැඩ කරන්නේ නැ", "වැඩ නැ", "ඉන්ටර්නෙට්", "සිග්නල්", "வேலை செய்யவில்லை", "இன்டர்நெட்", "இணைய", "சிக்னல்",
    "weda na", "wada na", "wela seiyala", "velai seiyala",
  ]],
];
const URGENT_WORDS = [
  "urgent", "emergency", "immediately", "danger", "fire", "hospital", "stolen", "hacked",
  "හදිසි", "ඉක්මන", "අනතුර", "රෝහල", "அவசர", "உடனடி", "ஆபத்து", "மருத்துவமனை", "hadisi", "ikmanata", "avasaram", "udane",
];
const ANGRY_WORDS = ["worst", "useless", "terrible", "ridiculous", "liar", "thief", "cheat", "!!", "හොර", "බොරු", "திருட", "மோசமான", "hora", "boru", "mosamana"];
const UNHAPPY_WORDS = ["disappointed", "unhappy", "worried", "sorry", "problem", "still", "කනගාටු", "තවම", "இன்னும்", "கவலை", "thawama", "innum"];

const URGENCY_OF: Record<string, string> = {
  "Service not working": "high", "Order or delivery": "medium", "Bill or payment": "medium", Question: "low",
};

export function sortByKeywords(text: string): Label {
  const lower = text.toLowerCase();
  const has = (words: string[]) => words.some((word) => lower.includes(word));
  const category = CATEGORY_WORDS.find(([, words]) => has(words))?.[0] ?? "Question";
  return {
    category,
    urgency: has(URGENT_WORDS) ? "urgent" : URGENCY_OF[category],
    mood: has(ANGRY_WORDS) ? "angry" : has(UNHAPPY_WORDS) ? "unhappy" : "calm",
  };
}
