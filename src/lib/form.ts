// Reads one field of a form. Browsers send a line break as two characters
// (\r\n) but count it as one, so without this a long message that fits its box
// would be refused.
export function readField(form: FormData, name: string): string {
  return String(form.get(name) ?? "").replaceAll("\r\n", "\n").trim();
}

// A chat has no title, so the ticket gets the start of the first message.
export function makeTitle(message: string, max = 80): string {
  const line = message.trim().replace(/\s+/g, " ");
  if (line.length < 3) return `Chat: ${line}`; // the database wants at least 3 characters
  if (line.length <= max) return line;
  const start = line.slice(0, max);
  const lastSpace = start.lastIndexOf(" ");
  return `${(lastSpace > max / 2 ? start.slice(0, lastSpace) : start).trimEnd()}…`;
}

export const MIN_PASSWORD = 8;

// Explains what is wrong with a new password, or returns nothing.
export function findPasswordProblem(password: string): string | undefined {
  if (password.length < MIN_PASSWORD) return `Use a password with at least ${MIN_PASSWORD} characters.`;
  if (new TextEncoder().encode(password).length > 72) return "That password is too long. Use a shorter one.";
}

// Shortens a long file name in the middle, so that it keeps its ending (.jpg).
export function shortenFileName(name: string, max = 100): string {
  if (name.length <= max) return name;
  const dot = name.lastIndexOf(".");
  const ending = dot > 0 && name.length - dot <= 10 ? name.slice(dot) : "";
  return `${name.slice(0, max - ending.length - 1)}…${ending}`;
}
