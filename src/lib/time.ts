// All schedule times are shown and entered in the team's time zone (default: Pakistan).
export const TZ = process.env.NEXT_PUBLIC_TIMEZONE || "Asia/Karachi";

export function fmtDateTime(d: Date) {
  return new Intl.DateTimeFormat("en-GB", { timeZone: TZ, dateStyle: "medium", timeStyle: "short" }).format(d);
}
export function fmtTime(d: Date) {
  return new Intl.DateTimeFormat("en-GB", { timeZone: TZ, timeStyle: "short" }).format(d);
}
export function dayKey(d: Date) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d); // YYYY-MM-DD
}
export function fmtDay(d: Date) {
  return new Intl.DateTimeFormat("en-GB", { timeZone: TZ, weekday: "short", day: "numeric", month: "short" }).format(d);
}

// Offset in minutes of TZ from UTC at a given instant.
function tzOffset(at: Date) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: TZ, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit",
  }).formatToParts(at);
  const g = (t: string) => Number(parts.find((p) => p.type === t)!.value);
  const asUtc = Date.UTC(g("year"), g("month") - 1, g("day"), g("hour"), g("minute"), g("second"));
  return (asUtc - at.getTime()) / 60000;
}

// "2026-12-22T18:30" in TZ -> Date
export function fromLocalInput(v: string) {
  const [date, time] = v.split("T");
  const [y, m, d] = date.split("-").map(Number);
  const [hh, mm] = time.split(":").map(Number);
  const guess = new Date(Date.UTC(y, m - 1, d, hh, mm));
  return new Date(guess.getTime() - tzOffset(guess) * 60000);
}

// Start of the day (in TZ) containing `at`, as a UTC Date
export function startOfDay(at: Date) {
  return fromLocalInput(`${dayKey(at)}T00:00`);
}

export function toLocalInput(d: Date) {
  const shifted = new Date(d.getTime() + tzOffset(d) * 60000);
  return shifted.toISOString().slice(0, 16);
}
