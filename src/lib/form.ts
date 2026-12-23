// Reads one field of a form. Browsers send a line break as two characters
// (\r\n) but count it as one, so without this a long message that fits its box
// would be refused.
export function readField(form: FormData, name: string): string {
  return String(form.get(name) ?? "").replaceAll("\r\n", "\n").trim();
}

// Cuts text to at most max characters without splitting an emoji in two. A
// split emoji is not valid text, and the database refuses the whole message.
export function cutText(text: string, max: number): string {
  const characters = Array.from(text); // whole characters, not halves of one
  return characters.length <= max ? text : characters.slice(0, max).join("");
}

// A chat has no title, so the ticket gets the start of the first message.
export function makeTitle(message: string, max = 80): string {
  const line = message.trim().replace(/\s+/g, " ");
  const length = Array.from(line).length;
  if (length < 3) return `Chat: ${line}`; // the database wants at least 3 characters
  if (length <= max) return line;
  const start = cutText(line, max);
  const lastSpace = start.lastIndexOf(" ");
  return `${(lastSpace > start.length / 2 ? start.slice(0, lastSpace) : start).trimEnd()}…`;
}

// A name that the database accepts: the first non-empty value, cut to 80
// characters. Anyone can set any name directly through Supabase.
export function toName(...values: unknown[]): string {
  for (const value of values) {
    const name = cutText(String(value ?? "").trim(), 80).trim();
    if (name) return name;
  }
  return "Customer";
}

// The same rule as the database: something@something.something, no spaces.
export function isEmail(email: string): boolean {
  return email.length <= 254 && /^[^@\s,<>]+@[^@\s,<>]+\.[^@\s,<>]+$/.test(email);
}

// A page of the desk to return to after logging in, or nothing. Anything else,
// such as another website, is ignored.
export function safeNext(path: unknown): string | undefined {
  if (typeof path !== "string" || path.includes("//") || path.includes("..")) return undefined;
  return /^\/(desk|platform)([/?][\w\-./%?=&]*)?$/.test(path) ? path : undefined;
}

export type Upload = { path: string; name: string };

// The list of uploaded files that the browser sends with a message. A hand-made
// request can send anything, so check it before it reaches the database.
// Returns null if it is not a list of up to 5 files.
export function readUploads(form: FormData): Upload[] | null {
  try {
    const value: unknown = JSON.parse(String(form.get("uploaded") ?? "") || "[]");
    if (!Array.isArray(value) || value.length > 5) return null;
    const isValid = value.every((file) => typeof file?.path === "string" && typeof file?.name === "string" && file.name.trim() !== "");
    return isValid ? value.map(({ path, name }) => ({ path, name })) : null;
  } catch {
    return null; // not JSON at all
  }
}

export const MIN_PASSWORD = 8;

// Explains what is wrong with a new password, or returns nothing.
export function findPasswordProblem(password: string): string | undefined {
  if (password.length < MIN_PASSWORD) return `Use a password with at least ${MIN_PASSWORD} characters.`;
  if (new TextEncoder().encode(password).length > 72) return "That password is too long. Use a shorter one.";
}

// Shortens a long file name in the middle, so that it keeps its ending (.jpg).
export function shortenFileName(name: string, max = 100): string {
  if (Array.from(name).length <= max) return name;
  const dot = name.lastIndexOf(".");
  const ending = dot > 0 && name.length - dot <= 10 ? name.slice(dot) : "";
  return `${cutText(name, max - Array.from(ending).length - 1)}…${ending}`;
}

// Reads the search words and the page number from the web address.
export function readPage({ search, page }: Record<string, string | string[] | undefined>): { search: string; page: number } {
  return {
    // No NUL characters, which the database refuses, and no split emoji.
    search: typeof search === "string" ? cutText(search.replaceAll("\0", "").trim(), 150) : "",
    page: Math.min(Math.max(Math.floor(Number(page)) || 1, 1), 1000),
  };
}
