// The wall calendar: where the two of them are each day, kept by him as stretches and travel days.
// Dates are plain YYYY-MM-DD strings; "today" comes in from the caller, so nothing here knows a time zone.

export type StretchKind = 'sg' | 'dk' | 'highlight';
export type Place = 'sg' | 'dk' | 'apart';

export interface Stretch { id: string; kind: StretchKind; start: string; end: string; label?: string }
export interface TravelDay { id: string; date: string; note: string }
export interface Plan { stretches: Stretch[]; travel: TravelDay[]; updated: string }
export interface DayLook { place: Place; travel?: { from: Place; to: Place; note: string }; highlight?: string }

export const TEXT_MAX = 80;
export const DATES_INVALID = 'Dates must be real dates, and the end on or after the start.';
export const OVERLAP = 'That overlaps another together stretch.';
export const LABEL_NEEDED = `A highlight needs a label of up to ${TEXT_MAX} characters.`;
export const TRAVEL_INVALID = `A travel day needs a date and a note of up to ${TEXT_MAX} characters.`;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

export function isDate(v: unknown): v is string {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const [y, m, d] = v.split('-').map(Number);
  // This century only: a typo like 2207 would otherwise make every page walk tens of thousands of days.
  if (y < 2000 || y > 2099) return false;
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
}

export function addDays(date: string, n: number): string {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
const text = (v: unknown) => typeof v === 'string' && v.trim() !== '' && v.length <= TEXT_MAX;

function isStretch(v: unknown): v is Stretch {
  return isRecord(v) && typeof v.id === 'string' && UUID.test(v.id) && (v.kind === 'sg' || v.kind === 'dk' || v.kind === 'highlight') &&
    isDate(v.start) && isDate(v.end) && v.start <= v.end && (v.kind !== 'highlight' || text(v.label)) && (v.label === undefined || typeof v.label === 'string');
}

function isTravel(v: unknown): v is TravelDay {
  return isRecord(v) && typeof v.id === 'string' && UUID.test(v.id) && isDate(v.date) && text(v.note);
}

export function parseCalendar(raw: string | null): Plan {
  if (raw === null) return { stretches: [], travel: [], updated: '' };
  const data: unknown = JSON.parse(raw);
  if (!isRecord(data) || !Array.isArray(data.stretches) || !Array.isArray(data.travel) || typeof data.updated !== 'string' ||
    !data.stretches.every(isStretch) || !data.travel.every(isTravel)) {
    throw new Error('Stored calendar is invalid');
  }
  return {
    stretches: data.stretches.map((s) => ({ id: s.id, kind: s.kind, start: s.start, end: s.end, ...(s.kind === 'highlight' ? { label: s.label } : {}) })),
    travel: data.travel.map((t) => ({ id: t.id, date: t.date, note: t.note })),
    updated: data.updated,
  };
}

/** Where they are on a day from the together stretches alone. */
function basePlace(plan: Plan, date: string): Place {
  const s = plan.stretches.find((x) => x.kind !== 'highlight' && x.start <= date && date <= x.end);
  return s ? (s.kind as Place) : 'apart';
}

export function dayLook(plan: Plan, date: string): DayLook {
  const trip = plan.travel.find((t) => t.date === date);
  const highlight = plan.stretches.find((x) => x.kind === 'highlight' && x.start <= date && date <= x.end)?.label;
  const look: DayLook = trip
    ? { place: basePlace(plan, addDays(date, -1)), travel: { from: basePlace(plan, addDays(date, -1)), to: basePlace(plan, addDays(date, 1)), note: trip.note } }
    : { place: basePlace(plan, date) };
  if (highlight) look.highlight = highlight;
  return look;
}

export function isTogether(plan: Plan, date: string): boolean {
  if (basePlace(plan, date) !== 'apart') return true;
  if (!plan.travel.some((t) => t.date === date)) return false;
  return basePlace(plan, addDays(date, -1)) !== 'apart' || basePlace(plan, addDays(date, 1)) !== 'apart';
}

function span(plan: Plan): { first: string; last: string } | null {
  const dates = [...plan.stretches.flatMap((s) => [s.start, s.end]), ...plan.travel.map((t) => t.date)].sort();
  return dates.length ? { first: dates[0], last: dates[dates.length - 1] } : null;
}

/** Unbroken runs of together days, travel days included, in date order. */
export function togetherRuns(plan: Plan): { start: string; end: string }[] {
  const s = span(plan);
  if (!s) return [];
  const runs: { start: string; end: string }[] = [];
  for (let d = s.first; d <= s.last; d = addDays(d, 1)) {
    if (!isTogether(plan, d)) continue;
    const last = runs[runs.length - 1];
    if (last && last.end === addDays(d, -1)) last.end = d; else runs.push({ start: d, end: d });
  }
  return runs;
}

export function daysTogether(plan: Plan): number {
  const s = span(plan);
  if (!s) return 0;
  let n = 0;
  for (let d = s.first; d <= s.last; d = addDays(d, 1)) if (isTogether(plan, d)) n++;
  return n;
}

export function nextTogether(plan: Plan, today: string): { now: true } | { inDays: number } | null {
  if (isTogether(plan, today)) return { now: true };
  const s = span(plan);
  if (!s) return null;
  for (let d = addDays(today, 1); d <= s.last; d = addDays(d, 1)) if (isTogether(plan, d)) return { inDays: daysBetween(today, d) };
  return null;
}

export function planMonths(plan: Plan): string[] {
  const s = span(plan);
  if (!s) return [];
  const months: string[] = [];
  for (let m = s.first.slice(0, 7); m <= s.last.slice(0, 7); m = addDays(`${m}-01`, 32).slice(0, 7)) months.push(m);
  return months;
}

export function pickMonth(plan: Plan, today: string, asked: string | null): string {
  const months = planMonths(plan);
  const want = asked && /^\d{4}-(0[1-9]|1[0-2])$/.test(asked) ? asked : today.slice(0, 7);
  if (!months.length) return today.slice(0, 7);
  if (want < months[0]) return months[0];
  if (want > months[months.length - 1]) return months[months.length - 1];
  return want;
}

const dayNumber = (date: string) => String(Number(date.slice(8)));

export function monthNotes(plan: Plan, month: string): { day: string; text: string }[] {
  const notes: { at: string; day: string; text: string }[] = plan.travel
    .filter((t) => t.date.startsWith(month))
    .map((t) => ({ at: t.date, day: dayNumber(t.date), text: t.note }));
  for (const s of plan.stretches) {
    if (s.kind !== 'highlight' || s.end.slice(0, 7) < month || s.start.slice(0, 7) > month) continue;
    notes.push({ at: s.start, day: s.start === s.end ? dayNumber(s.start) : `${dayNumber(s.start)}–${dayNumber(s.end)}`, text: s.label ?? '' });
  }
  return notes.sort((a, b) => a.at.localeCompare(b.at)).map(({ day, text: t }) => ({ day, text: t }));
}

const oneLine = (v: string) => v.replace(/\s*[\r\n]+\s*/g, ' ').trim();

export function checkStretch(plan: Plan, draft: { id?: string; kind: string; start: string; end: string; label: string }): { stretch?: Stretch; error?: string } {
  const kind = draft.kind === 'dk' || draft.kind === 'highlight' ? draft.kind : 'sg';
  if (!isDate(draft.start) || !isDate(draft.end) || draft.end < draft.start) return { error: DATES_INVALID };
  const label = oneLine(draft.label ?? '');
  if (kind === 'highlight' && !text(label)) return { error: LABEL_NEEDED };
  if (kind !== 'highlight' && plan.stretches.some((s) => s.id !== draft.id && s.kind !== 'highlight' && s.start <= draft.end && draft.start <= s.end)) {
    return { error: OVERLAP };
  }
  return { stretch: { id: draft.id || crypto.randomUUID(), kind, start: draft.start, end: draft.end, ...(kind === 'highlight' ? { label } : {}) } };
}

export function checkTravel(_plan: Plan, draft: { id?: string; date: string; note: string }): { travel?: TravelDay; error?: string } {
  const note = oneLine(draft.note ?? '');
  if (!isDate(draft.date) || !text(note)) return { error: TRAVEL_INVALID };
  return { travel: { id: draft.id || crypto.randomUUID(), date: draft.date, note } };
}

const byStart = (a: Stretch, b: Stretch) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end);
const byDate = (a: TravelDay, b: TravelDay) => a.date.localeCompare(b.date);

export const upsertStretch = (plan: Plan, s: Stretch): Plan => ({ ...plan, stretches: [...plan.stretches.filter((x) => x.id !== s.id), s].sort(byStart) });
export const removeStretch = (plan: Plan, id: string): Plan => ({ ...plan, stretches: plan.stretches.filter((x) => x.id !== id) });
export const upsertTravel = (plan: Plan, t: TravelDay): Plan => ({ ...plan, travel: [...plan.travel.filter((x) => x.id !== t.id), t].sort(byDate) });
export const removeTravel = (plan: Plan, id: string): Plan => ({ ...plan, travel: plan.travel.filter((x) => x.id !== id) });
