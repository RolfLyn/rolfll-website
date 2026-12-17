const TIME_ZONE = 'Europe/Copenhagen';
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export function todayInCopenhagen(now: Date = new Date()): string {
  return dateIn(TIME_ZONE, now);
}

/** The places she can be, for the admin's time switch. Singapore is where she mostly is. */
export const ZONES = {
  singapore: { name: 'Singapore', tz: 'Asia/Singapore' },
  seattle: { name: 'Seattle', tz: 'America/Los_Angeles' },
  denmark: { name: 'Denmark', tz: 'Europe/Copenhagen' },
} as const;
export type ZoneId = keyof typeof ZONES;
export const DEFAULT_ZONE: ZoneId = 'singapore';
export const isZone = (value: unknown): value is ZoneId => typeof value === 'string' && Object.hasOwn(ZONES, value);

/** The day her daily notes are on: each new note goes live at 4am where she is. */
export function noteDay(now: Date = new Date(), timeZone: string = ZONES[DEFAULT_ZONE].tz): string {
  return dateIn(timeZone, new Date(now.getTime() - 4 * 3_600_000));
}

function dateIn(timeZone: string, now: Date): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const part = (type: string) => parts.find((p) => p.type === type)!.value;
  return `${part('year')}-${part('month')}-${part('day')}`;
}

export function isValidDate(value: string): boolean {
  if (!DATE_PATTERN.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function nextEmptyDate(taken: string[], today: string): string {
  const takenSet = new Set(taken);
  let date = today;
  while (takenSet.has(date)) date = addDays(date, 1);
  return date;
}

export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}
