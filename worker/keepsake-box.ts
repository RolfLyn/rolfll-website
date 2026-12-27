import { MEDIA_KEY, type Attachment, type Film } from './notes';
import { KEEPSAKE_LIMITS } from './keepsakes';

// The keepsake box on the reading room's sideboard: whole pages he made, shown as they are, and films.

export const BOX_INVALID = `A keepsake needs a title of up to ${KEEPSAKE_LIMITS.title} characters, and a line of up to ${KEEPSAKE_LIMITS.line}.`;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export type BoxKind = 'page' | 'film';

export interface BoxItem {
  id: string;
  kind: BoxKind;
  title: string;
  /** His optional line about it; may be empty. */
  line: string;
  /** ISO time of the first save; kept on edits. */
  created: string;
  page?: Attachment;
  film?: Film;
}

export interface BoxSeen { id: string; at: string }

export interface BoxDraft { title: string; line: string; kind: BoxKind; noteDate: string }

const isTime = (t: unknown): t is string => typeof t === 'string' && !Number.isNaN(Date.parse(t));
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const isKey = (v: unknown): v is string => typeof v === 'string' && MEDIA_KEY.test(v);
const isFile = (v: unknown): v is Attachment => isRecord(v) && isKey(v.key) && typeof v.type === 'string';
const isFilm = (v: unknown): v is Film => isFile(v) && ((v as Film).poster === undefined || isKey((v as Film).poster));

function isItem(v: unknown): v is BoxItem {
  if (!isRecord(v) || typeof v.id !== 'string' || !UUID.test(v.id)) return false;
  if (typeof v.title !== 'string' || v.title.trim() === '' || v.title.length > KEEPSAKE_LIMITS.title) return false;
  if (typeof v.line !== 'string' || v.line.length > KEEPSAKE_LIMITS.line || !isTime(v.created)) return false;
  if (v.kind === 'page') return isFile(v.page);
  if (v.kind === 'film') return isFilm(v.film);
  return false;
}

export function parseBox(raw: string | null): BoxItem[] {
  if (raw === null) return [];
  const data: unknown = JSON.parse(raw);
  if (!Array.isArray(data) || !data.every(isItem)) throw new Error('Stored keepsakes are invalid');
  if (new Set(data.map((x) => x.id)).size !== data.length) throw new Error('Stored keepsakes repeat an id');
  return data.map((i) => ({
    id: i.id, kind: i.kind, title: i.title, line: i.line, created: i.created,
    ...(i.kind === 'page' && i.page ? { page: { key: i.page.key, type: i.page.type } } : {}),
    ...(i.kind === 'film' && i.film ? { film: { key: i.film.key, type: i.film.type, ...(i.film.poster ? { poster: i.film.poster } : {}) } } : {}),
  }));
}

export function parseBoxSeen(raw: string | null): BoxSeen[] {
  if (raw === null) return [];
  const data: unknown = JSON.parse(raw);
  if (!Array.isArray(data)) return [];
  return data.filter((r): r is BoxSeen => isRecord(r) && typeof r.id === 'string' && isTime(r.at)).map((r) => ({ id: r.id, at: r.at }));
}

/** A new item goes last; an edited one keeps its place. */
export function upsertBoxItem(items: BoxItem[], item: BoxItem): BoxItem[] {
  return items.some((i) => i.id === item.id) ? items.map((i) => (i.id === item.id ? item : i)) : [...items, item];
}

export function removeBoxItem(items: BoxItem[], id: string): BoxItem[] {
  return items.filter((i) => i.id !== id);
}

export function moveBoxItem(items: BoxItem[], id: string, by: -1 | 1): BoxItem[] {
  const at = items.findIndex((i) => i.id === id);
  const to = at + by;
  if (at < 0 || to < 0 || to >= items.length) return items;
  const next = [...items];
  [next[at], next[to]] = [next[to], next[at]];
  return next;
}

export function boxKeys(items: BoxItem[]): string[] {
  return items.flatMap((i) => [i.page?.key, i.film?.key, i.film?.poster].filter((k): k is string => Boolean(k)));
}

export function boxUnseen(items: BoxItem[], seen: BoxSeen[]): string[] {
  return items.filter((i) => !seen.some((s) => s.id === i.id)).map((i) => i.id);
}

/** Only the first time counts. */
export function markSeen(seen: BoxSeen[], id: string, at: string): BoxSeen[] {
  return seen.some((s) => s.id === id) ? seen : [...seen, { id, at }];
}

export function dropSeen(seen: BoxSeen[], id: string): BoxSeen[] {
  return seen.filter((s) => s.id !== id);
}

const oneLine = (v: string) => v.replace(/\s*[\r\n]+\s*/g, ' ').trim();

export function parseBoxForm(get: (name: string) => string): { draft: BoxDraft; error?: string } {
  const draft: BoxDraft = {
    title: oneLine(get('title') ?? ''), line: oneLine(get('line') ?? ''),
    kind: get('kind') === 'film' ? 'film' : 'page', noteDate: (get('noteDate') ?? '').trim(),
  };
  const ok = draft.title !== '' && draft.title.length <= KEEPSAKE_LIMITS.title && draft.line.length <= KEEPSAKE_LIMITS.line;
  return ok ? { draft } : { draft, error: BOX_INVALID };
}
