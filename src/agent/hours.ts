import { CLINIC, DAY_LABELS, DAY_ORDER, type DayKey } from "./clinic";

export interface BudapestClock {
  day: DayKey;
  time: string;
}

export function budapestClock(now: Date = new Date()): BudapestClock {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: CLINIC.timeZone,
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const weekday = parts.find((p) => p.type === "weekday")?.value ?? "Mon";
  const hour = parts.find((p) => p.type === "hour")?.value ?? "00";
  const minute = parts.find((p) => p.type === "minute")?.value ?? "00";
  const index = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(weekday);
  return { day: DAY_ORDER[Math.max(index, 0)], time: `${hour}:${minute}` };
}

export function isOpenAt(day: DayKey, time: string): boolean {
  const slot = CLINIC.hours[day];
  if (!slot) return false;
  return time >= slot.open && time < slot.close;
}

/** "08:00" -> "8", "13:30" -> "13:30" – friendlier for TTS. */
export function spokenTime(time: string): string {
  const [h, m] = time.split(":");
  const hour = String(Number(h));
  return m === "00" ? hour : `${hour}:${m}`;
}

export function describeDay(day: DayKey): string {
  const slot = CLINIC.hours[day];
  const label = DAY_LABELS[day];
  if (!slot) return `${capitalize(label)} zárva vagyunk.`;
  return `${capitalize(label)}: ${spokenTime(slot.open)} és ${spokenTime(slot.close)} óra között vagyunk nyitva.`;
}

export function capitalize(text: string): string {
  return text.charAt(0).toLocaleUpperCase("hu-HU") + text.slice(1);
}
