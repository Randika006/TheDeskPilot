// Dates and sizes the way people in Sri Lanka expect to read them.

const timeZone = "Asia/Colombo";

export const formatTime = (date: string) =>
  new Date(date).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone });

export const formatDay = (date: string) =>
  new Date(date).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone });

// For lists, where space is short: "14:30" today, "24 Dec, 09:00" on other days.
export function formatShortTime(date: string, now = new Date()): string {
  const time = new Date(date).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone });
  return formatDay(date) === formatDay(now.toISOString()) ? time : `${formatDay(date)}, ${time}`;
}

export function formatSize(bytes: number): string {
  return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

// The biggest unit that makes sense: "35 min", "2 h 5 min", "3 days".
export function formatMinutes(minutes: number | null): string {
  if (minutes === null) return "None yet";
  if (minutes < 1) return "Under 1 min";
  const total = Math.round(minutes);
  if (total < 60) return `${total} min`;
  if (total < 48 * 60) return `${Math.floor(total / 60)} h${total % 60 ? ` ${total % 60} min` : ""}`;
  return `${Math.round(total / 60 / 24)} days`;
}
