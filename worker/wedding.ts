import { isAttachment, type Attachment } from './notes';
import type { Person } from './list';

// The wedding planner. Like "Our list", each person writes only their own log, so a stale read of
// one log can never undo the other person's work; pages merge the two. Nothing here holds content:
// every idea, guest and photo lives in KV and R2.

export type { Person };
export type Reaction = 'love' | 'maybe' | 'no';
export type Side = 'his' | 'hers' | 'both';
export type Sure = 'must' | 'hope' | 'maybe';

export interface Idea {
  id: string;
  topic: string;
  title: string;
  note: string;
  link: string;
  photo?: Attachment;
  colours: string[];
  at: string;
}

export interface Guest {
  id: string;
  name: string;
  group: string;
  side: Side;
  sure: Sure;
  note: string;
  at: string;
}

export interface Toggle { idea: string; on: boolean; at: string }
export interface WeddingReaction { idea: string; value: Reaction; at: string }
export interface WeddingComment { id: string; idea: string; text: string; at: string }

export interface WeddingLog {
  ideas: Idea[];
  /** At most one per idea: this person's latest edit. */
  ideaEdits: Idea[];
  /** At most one per idea. */
  reactions: WeddingReaction[];
  comments: WeddingComment[];
  /** At most one per idea; the newest from either person decides. */
  flags: Toggle[];
  chosen: Toggle[];
  guests: Guest[];
  guestEdits: Guest[];
  /** Ids of ideas and guests this person removed. */
  gone: string[];
  /** When this person last looked; empty if never. */
  seen: string;
}

export interface Named { id: string; name: string }
export interface WeddingSettings { topics: Named[]; groups: Named[] }

export const EMPTY_WEDDING_LOG: WeddingLog = {
  ideas: [], ideaEdits: [], reactions: [], comments: [], flags: [], chosen: [], guests: [], guestEdits: [], gone: [], seen: '',
};

export const DEFAULT_WEDDING_SETTINGS: WeddingSettings = {
  topics: [
    { id: 'venue', name: 'Venue' },
    { id: 'feel', name: 'Feel of the day' },
    { id: 'colours', name: 'Colours' },
    { id: 'flowers', name: 'Flowers' },
    { id: 'food', name: 'Food and drink' },
    { id: 'music', name: 'Music' },
    { id: 'wear', name: 'What we wear' },
    { id: 'children', name: 'The children' },
    { id: 'else', name: 'Everything else' },
  ],
  groups: [
    { id: 'family', name: 'Family' },
    { id: 'friends', name: 'Friends' },
    { id: 'work', name: 'Work' },
    { id: 'other', name: 'Other' },
  ],
};

export const WEDDING_LIMITS = {
  title: 100, note: 1000, link: 500, name: 80, comment: 1000, colours: 6,
  ideasPerPerson: 500, guestsPerPerson: 400, commentsPerIdea: 200, topics: 30, groups: 20,
};

const REACTIONS: Reaction[] = ['love', 'maybe', 'no'];
const SIDES: Side[] = ['his', 'hers', 'both'];
const SURES: Sure[] = ['must', 'hope', 'maybe'];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const SLUG = /^[a-z0-9-]{1,40}$/;
const COLOUR = /^#[0-9a-f]{6}$/;

const isId = (v: unknown): v is string => typeof v === 'string' && UUID.test(v);
const isSlug = (v: unknown): v is string => typeof v === 'string' && SLUG.test(v);
const isTime = (v: unknown): v is string => typeof v === 'string' && !Number.isNaN(Date.parse(v));
const isText = (v: unknown, max: number, required = false): v is string =>
  typeof v === 'string' && v.length <= max && (!required || v.trim() !== '');
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** An empty link, or an http(s) web address. */
export function isWebLink(link: string): boolean {
  if (link === '') return true;
  if (link.length > WEDDING_LIMITS.link) return false;
  try {
    const url = new URL(link);
    return url.protocol === 'https:' || url.protocol === 'http:';
  } catch {
    return false;
  }
}

function isIdea(v: unknown): v is Idea {
  return isObj(v) && isId(v.id) && isSlug(v.topic) && isText(v.title, WEDDING_LIMITS.title, true) &&
    isText(v.note, WEDDING_LIMITS.note) && typeof v.link === 'string' && isWebLink(v.link) &&
    (v.photo === undefined || isAttachment(v.photo)) &&
    Array.isArray(v.colours) && v.colours.length <= WEDDING_LIMITS.colours && v.colours.every((c) => typeof c === 'string' && COLOUR.test(c)) &&
    isTime(v.at);
}

function isGuest(v: unknown): v is Guest {
  return isObj(v) && isId(v.id) && isText(v.name, WEDDING_LIMITS.name, true) && isSlug(v.group) &&
    SIDES.includes(v.side as Side) && SURES.includes(v.sure as Sure) && isText(v.note, WEDDING_LIMITS.note) && isTime(v.at);
}

const isToggle = (v: unknown): v is Toggle => isObj(v) && isId(v.idea) && typeof v.on === 'boolean' && isTime(v.at);
const isReaction = (v: unknown): v is WeddingReaction =>
  isObj(v) && isId(v.idea) && REACTIONS.includes(v.value as Reaction) && isTime(v.at);
const isComment = (v: unknown): v is WeddingComment =>
  isObj(v) && isId(v.id) && isId(v.idea) && isText(v.text, WEDDING_LIMITS.comment, true) && isTime(v.at);
const isNamed = (v: unknown): v is Named => isObj(v) && isSlug(v.id) && isText(v.name, WEDDING_LIMITS.name, true);
const every = <T>(v: unknown, check: (x: unknown) => x is T): v is T[] => Array.isArray(v) && v.every(check);

function pick<T>(item: T, keys: (keyof T)[]): T {
  const out = {} as T;
  for (const k of keys) if (item[k] !== undefined) out[k] = item[k];
  return out;
}
const IDEA_KEYS: (keyof Idea)[] = ['id', 'topic', 'title', 'note', 'link', 'photo', 'colours', 'at'];
const GUEST_KEYS: (keyof Guest)[] = ['id', 'name', 'group', 'side', 'sure', 'note', 'at'];

export function parseWeddingLog(raw: string | null): WeddingLog {
  if (raw === null) return EMPTY_WEDDING_LOG;
  const d: unknown = JSON.parse(raw);
  const ok = isObj(d) && every(d.ideas, isIdea) && every(d.ideaEdits, isIdea) && every(d.reactions, isReaction) &&
    every(d.comments, isComment) && every(d.flags, isToggle) && every(d.chosen, isToggle) &&
    every(d.guests, isGuest) && every(d.guestEdits, isGuest) && every(d.gone, isId) &&
    typeof d.seen === 'string' && (d.seen === '' || isTime(d.seen));
  if (!ok) throw new Error('Stored wedding data is invalid');
  const v = d as unknown as WeddingLog;
  return {
    ideas: v.ideas.map((i) => pick(i, IDEA_KEYS)), ideaEdits: v.ideaEdits.map((i) => pick(i, IDEA_KEYS)),
    reactions: v.reactions.map((r) => ({ idea: r.idea, value: r.value, at: r.at })),
    comments: v.comments.map((c) => ({ id: c.id, idea: c.idea, text: c.text, at: c.at })),
    flags: v.flags.map((t) => ({ idea: t.idea, on: t.on, at: t.at })), chosen: v.chosen.map((t) => ({ idea: t.idea, on: t.on, at: t.at })),
    guests: v.guests.map((g) => pick(g, GUEST_KEYS)), guestEdits: v.guestEdits.map((g) => pick(g, GUEST_KEYS)),
    gone: [...v.gone], seen: v.seen,
  };
}

export function parseWeddingSettings(raw: string | null): WeddingSettings {
  if (raw === null) return DEFAULT_WEDDING_SETTINGS;
  const d: unknown = JSON.parse(raw);
  if (!isObj(d) || !every(d.topics, isNamed) || !every(d.groups, isNamed) || !d.topics.length || !d.groups.length) {
    throw new Error('Stored wedding settings are invalid');
  }
  return { topics: d.topics.map((t) => ({ id: t.id, name: t.name })), groups: d.groups.map((g) => ({ id: g.id, name: g.name })) };
}

export const addIdea = (log: WeddingLog, idea: Idea): WeddingLog => ({ ...log, ideas: [...log.ideas, idea] });
export const editIdea = (log: WeddingLog, edit: Idea): WeddingLog =>
  ({ ...log, ideaEdits: [...log.ideaEdits.filter((e) => e.id !== edit.id), edit] });
export const addGuest = (log: WeddingLog, guest: Guest): WeddingLog => ({ ...log, guests: [...log.guests, guest] });
export const editGuest = (log: WeddingLog, edit: Guest): WeddingLog =>
  ({ ...log, guestEdits: [...log.guestEdits.filter((e) => e.id !== edit.id), edit] });

/** Null clears this person's reaction. */
export function react(log: WeddingLog, idea: string, value: Reaction | null, at: string): WeddingLog {
  const rest = log.reactions.filter((r) => r.idea !== idea);
  return { ...log, reactions: value ? [...rest, { idea, value, at }] : rest };
}

export function toggle(log: WeddingLog, which: 'flags' | 'chosen', idea: string, on: boolean, at: string): WeddingLog {
  return { ...log, [which]: [...log[which].filter((t) => t.idea !== idea), { idea, on, at }] };
}

export const addComment = (log: WeddingLog, comment: WeddingComment): WeddingLog => ({ ...log, comments: [...log.comments, comment] });

/** Removes one of this person's comments; returns the same log when it is not theirs. */
export function removeComment(log: WeddingLog, id: string): WeddingLog {
  return log.comments.some((c) => c.id === id) ? { ...log, comments: log.comments.filter((c) => c.id !== id) } : log;
}

/** Removes an idea or a guest, and everything this person attached to it. */
export function removeThing(log: WeddingLog, id: string): WeddingLog {
  return {
    ...log,
    ideas: log.ideas.filter((i) => i.id !== id),
    ideaEdits: log.ideaEdits.filter((i) => i.id !== id),
    reactions: log.reactions.filter((r) => r.idea !== id),
    comments: log.comments.filter((c) => c.idea !== id),
    flags: log.flags.filter((t) => t.idea !== id),
    chosen: log.chosen.filter((t) => t.idea !== id),
    guests: log.guests.filter((g) => g.id !== id),
    guestEdits: log.guestEdits.filter((g) => g.id !== id),
    gone: log.gone.includes(id) ? log.gone : [...log.gone, id],
  };
}

export const markSeen = (log: WeddingLog, at: string): WeddingLog => ({ ...log, seen: at });

export type IdeaDraft = Omit<Idea, 'id' | 'at' | 'photo'>;
export type GuestDraft = Omit<Guest, 'id' | 'at'>;
type Get = (name: string) => string;

export function parseIdeaForm(get: Get, settings: WeddingSettings): { draft: IdeaDraft; error?: string } {
  const colours: string[] = [];
  for (let n = 1; n <= WEDDING_LIMITS.colours; n++) {
    const c = get(`colour${n}`).trim().toLowerCase();
    if (get(`use${n}`) === '1' && COLOUR.test(c)) colours.push(c);
  }
  const draft: IdeaDraft = { topic: get('topic'), title: get('title').trim(), note: get('note').trim(), link: get('link').trim(), colours };
  const error = !settings.topics.some((t) => t.id === draft.topic) ? 'Pick one of the topics.'
    : !isText(draft.title, WEDDING_LIMITS.title, true) ? `An idea needs a title of up to ${WEDDING_LIMITS.title} characters.`
      : draft.note.length > WEDDING_LIMITS.note ? `A note can be up to ${WEDDING_LIMITS.note} characters.`
        : !isWebLink(draft.link) ? 'A link needs to start with https:// or http://.'
          : undefined;
  return error ? { draft, error } : { draft };
}

export function parseGuestForm(get: Get, settings: WeddingSettings): { draft: GuestDraft; error?: string } {
  const draft = { name: get('name').trim(), group: get('group'), side: get('side') as Side, sure: get('sure') as Sure, note: get('note').trim() };
  const error = !isText(draft.name, WEDDING_LIMITS.name, true) ? `A guest needs a name of up to ${WEDDING_LIMITS.name} characters.`
    : !settings.groups.some((g) => g.id === draft.group) ? 'Pick one of the groups.'
      : !SIDES.includes(draft.side) ? 'Pick whose side they are on.'
        : !SURES.includes(draft.sure) ? 'Pick how sure we are.'
          : draft.note.length > WEDDING_LIMITS.note ? `A note can be up to ${WEDDING_LIMITS.note} characters.`
            : undefined;
  return error ? { draft, error } : { draft };
}

/** A topic or group name: trimmed, 1 to 80 characters. */
export function parseName(value: string): string | null {
  const name = value.trim();
  return name !== '' && name.length <= WEDDING_LIMITS.name ? name : null;
}

export interface ViewComment { id: string; text: string; at: string; author: Person }

export interface ViewIdea extends Idea {
  /** Who added it first. */
  author: Person;
  reactions: Partial<Record<Person, Reaction>>;
  comments: ViewComment[];
  flagged: boolean;
  chosen: boolean;
  /** Both love it. */
  canChoose: boolean;
  isNew: boolean;
}

export interface ViewGuest extends Guest { author: Person; isNew: boolean }

export interface WeddingView {
  topics: (Named & { ideas: ViewIdea[]; newCount: number })[];
  chosen: ViewIdea[];
  talk: ViewIdea[];
  guests: ViewGuest[];
  counts: { total: number; his: number; hers: number; both: number; must: number; hope: number; maybe: number };
  newCount: number;
}

const PEOPLE: Person[] = ['reader', 'admin'];

function newest<T extends { at: string }>(items: T[]): T | undefined {
  return items.reduce<T | undefined>((best, x) => (!best || x.at > best.at ? x : best), undefined);
}

/** One view of both logs, for `me`: what the other person did since `me` last looked is new. */
export function mergeWedding(logs: Record<Person, WeddingLog>, settings: WeddingSettings, me: Person): WeddingView {
  const other: Person = me === 'reader' ? 'admin' : 'reader';
  const seen = logs[me].seen;
  const gone = new Set(PEOPLE.flatMap((p) => logs[p].gone));
  const after = (at: string) => seen === '' || at > seen;

  const ideas: ViewIdea[] = PEOPLE.flatMap((author) => logs[author].ideas.filter((i) => !gone.has(i.id)).map((original) => {
    const edits = PEOPLE.flatMap((p) => logs[p].ideaEdits.filter((e) => e.id === original.id).map((e) => ({ e, by: p })));
    const current = currentVersion(original, logs);
    const reactions: Partial<Record<Person, Reaction>> = {};
    for (const p of PEOPLE) {
      const r = logs[p].reactions.find((x) => x.idea === original.id);
      if (r) reactions[p] = r.value;
    }
    const comments = PEOPLE.flatMap((p) => logs[p].comments.filter((c) => c.idea === original.id)
      .map((c) => ({ id: c.id, text: c.text, at: c.at, author: p })))
      .sort((a, b) => a.at.localeCompare(b.at));
    const state = (which: 'flags' | 'chosen') => newest(PEOPLE.flatMap((p) => logs[p][which].filter((t) => t.idea === original.id)))?.on ?? false;
    const canChoose = reactions.reader === 'love' && reactions.admin === 'love';
    const isNew = (author === other && after(original.at)) ||
      edits.some((x) => x.by === other && after(x.e.at)) ||
      comments.some((c) => c.author === other && after(c.at));
    return {
      ...current, id: original.id, author, reactions, comments,
      flagged: state('flags'), chosen: canChoose && state('chosen'), canChoose, isNew,
    };
  }));

  const known = new Set(settings.topics.map((t) => t.id));
  const lastTopic = settings.topics[settings.topics.length - 1].id;
  const topics = settings.topics.map((t) => {
    const inTopic = ideas.filter((i) => (known.has(i.topic) ? i.topic : lastTopic) === t.id).sort((a, b) => b.at.localeCompare(a.at));
    return { ...t, ideas: inTopic, newCount: inTopic.filter((i) => i.isNew).length };
  });
  const ordered = topics.flatMap((t) => t.ideas);

  const guests: ViewGuest[] = PEOPLE.flatMap((author) => logs[author].guests.filter((g) => !gone.has(g.id)).map((original) => {
    const edits = PEOPLE.flatMap((p) => logs[p].guestEdits.filter((e) => e.id === original.id).map((e) => ({ ...e, by: p })));
    const last = newest(edits);
    const current = last && last.at >= original.at ? last : original;
    const isNew = (author === other && after(original.at)) || edits.some((x) => x.by === other && after(x.at));
    return { ...pick(current, GUEST_KEYS), id: original.id, author, isNew };
  })).sort((a, b) => a.name.localeCompare(b.name));

  const count = (f: (g: Guest) => boolean) => guests.filter(f).length;
  return {
    topics,
    chosen: ordered.filter((i) => i.chosen),
    talk: ordered.filter((i) => i.flagged),
    guests,
    counts: {
      total: guests.length,
      his: count((g) => g.side === 'his'), hers: count((g) => g.side === 'hers'), both: count((g) => g.side === 'both'),
      must: count((g) => g.sure === 'must'), hope: count((g) => g.sure === 'hope'), maybe: count((g) => g.sure === 'maybe'),
    },
    newCount: ideas.filter((i) => i.isNew).length + guests.filter((g) => g.isNew).length,
  };
}

/** The version of an idea that counts: its newest edit from either person, or the original. Ties go to the earlier in reading order. */
function currentVersion(original: Idea, logs: Record<Person, WeddingLog>): Idea {
  const last = newest(PEOPLE.flatMap((p) => logs[p].ideaEdits.filter((e) => e.id === original.id)));
  return last && last.at >= original.at ? last : original;
}

/**
 * Every photo the planner still shows: for each idea not removed, the photo of its current version.
 * Photos of older versions are no longer in use, so replacing or removing a photo lets it be cleaned up.
 */
export function weddingKeys(logs: Record<Person, WeddingLog>): string[] {
  const gone = new Set(PEOPLE.flatMap((p) => logs[p].gone));
  return PEOPLE.flatMap((p) => logs[p].ideas)
    .filter((i) => !gone.has(i.id))
    .map((i) => currentVersion(i, logs).photo?.key)
    .filter((k): k is string => Boolean(k));
}
