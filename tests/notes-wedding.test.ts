import { describe, it, expect } from 'vitest';
import {
  DEFAULT_WEDDING_SETTINGS, EMPTY_WEDDING_LOG, parseIdeaForm, parseGuestForm, parseName, parseWeddingLog, parseWeddingSettings,
  addIdea, editIdea, react, toggle, addComment, removeComment, addGuest, editGuest, removeThing, markSeen, mergeWedding,
} from '../worker/wedding';
import { A, B, C, D, T1, T2, T3, idea, guest } from './wedding-fixtures';

const s = DEFAULT_WEDDING_SETTINGS;
const f = (o: Record<string, string>) => (n: string) => o[n] ?? '';

describe('wedding forms', () => {
  it('reads an idea, keeping only ticked, valid colours', () => {
    expect(parseIdeaForm(f({
      topic: 'colours', title: ' Sage ', note: 'n', link: 'https://e.com/x',
      colour1: '#A3B18A', use1: '1', colour2: '#ffffff', colour3: 'nope', use3: '1',
    }), s)).toEqual({ draft: { topic: 'colours', title: 'Sage', note: 'n', link: 'https://e.com/x', colours: ['#a3b18a'] } });
  });
  it('refuses a missing title, an unknown topic and a link that is not a web address', () => {
    expect(parseIdeaForm(f({ topic: 'venue', title: '' }), s).error).toBeTruthy();
    expect(parseIdeaForm(f({ topic: 'nope', title: 'x' }), s).error).toBeTruthy();
    for (const link of ['javascript:alert(1)', 'data:text/html,x', 'ftp://x', 'not a link']) {
      expect(parseIdeaForm(f({ topic: 'venue', title: 'x', link }), s).error).toBeTruthy();
    }
    expect(parseIdeaForm(f({ topic: 'venue', title: 'x', link: 'http://e.com' }), s).error).toBeUndefined();
  });
  it('reads a guest and refuses an unknown side, sureness or group', () => {
    expect(parseGuestForm(f({ name: 'A Guest', group: 'friends', side: 'both', sure: 'hope', note: '' }), s))
      .toEqual({ draft: { name: 'A Guest', group: 'friends', side: 'both', sure: 'hope', note: '' } });
    expect(parseGuestForm(f({ name: 'A', group: 'friends', side: 'x', sure: 'hope' }), s).error).toBeTruthy();
    expect(parseGuestForm(f({ name: 'A', group: 'friends', side: 'his', sure: 'x' }), s).error).toBeTruthy();
    expect(parseGuestForm(f({ name: 'A', group: 'nope', side: 'his', sure: 'hope' }), s).error).toBeTruthy();
    expect(parseGuestForm(f({ name: '', group: 'friends', side: 'his', sure: 'hope' }), s).error).toBeTruthy();
  });
  it('reads a topic or group name', () => {
    expect(parseName('  Cake ')).toBe('Cake');
    expect(parseName('   ')).toBeNull();
    expect(parseName('x'.repeat(81))).toBeNull();
  });
});

describe('wedding logs', () => {
  it('starts empty and with the starting topics and groups', () => {
    expect(parseWeddingLog(null)).toEqual(EMPTY_WEDDING_LOG);
    expect(parseWeddingSettings(null).topics.map((t) => t.name)).toEqual(['Venue', 'Feel of the day', 'Colours', 'Flowers', 'Food and drink', 'Music', 'What we wear', 'The children', 'Everything else']);
    expect(parseWeddingSettings(null).groups.map((g) => g.name)).toEqual(['Family', 'Friends', 'Work', 'Other']);
  });
  it('round-trips and refuses broken data', () => {
    let log = addIdea(EMPTY_WEDDING_LOG, idea(A, { photo: { key: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.jpg', type: 'image/jpeg' }, colours: ['#a3b18a'] }));
    log = addGuest(editIdea(log, idea(A, { title: 'New', at: T2 })), guest(B));
    log = markSeen(addComment(log, { id: C, idea: A, text: 'x', at: T1 }), T2);
    expect(parseWeddingLog(JSON.stringify(log))).toEqual(log);
    expect(() => parseWeddingLog('{"ideas":3}')).toThrow();
    expect(() => parseWeddingLog(JSON.stringify({ ...log, ideas: [idea(A, { link: 'javascript:x' })] }))).toThrow();
    expect(() => parseWeddingSettings('{"topics":[],"groups":[]}')).toThrow();
    const settings = { topics: [{ id: 'venue', name: 'Venue' }], groups: [{ id: 'friends', name: 'Friends' }] };
    expect(parseWeddingSettings(JSON.stringify(settings))).toEqual(settings);
  });
  it('keeps one reaction and one toggle per idea, and clears a reaction with null', () => {
    let log = react(react(EMPTY_WEDDING_LOG, A, 'maybe', T1), A, 'love', T2);
    expect(log.reactions).toEqual([{ idea: A, value: 'love', at: T2 }]);
    expect(react(log, A, null, T3).reactions).toEqual([]);
    log = toggle(toggle(log, 'flags', A, true, T1), 'flags', A, false, T2);
    expect(log.flags).toEqual([{ idea: A, on: false, at: T2 }]);
    expect(toggle(log, 'chosen', A, true, T3).chosen).toEqual([{ idea: A, on: true, at: T3 }]);
  });
  it('keeps one edit per idea and guest', () => {
    const log = editIdea(editIdea(EMPTY_WEDDING_LOG, idea(A, { title: 'one' })), idea(A, { title: 'two' }));
    expect(log.ideaEdits.map((e) => e.title)).toEqual(['two']);
    expect(editGuest(editGuest(EMPTY_WEDDING_LOG, guest(B)), guest(B, { name: 'x' })).guestEdits.map((g) => g.name)).toEqual(['x']);
  });
  it('removes only its own comments', () => {
    const log = addComment(EMPTY_WEDDING_LOG, { id: C, idea: A, text: 'x', at: T1 });
    expect(removeComment(log, C).comments).toEqual([]);
    expect(removeComment(log, B)).toBe(log);
  });
  it('removes an idea with everything attached to it', () => {
    let log = addIdea(EMPTY_WEDDING_LOG, idea(A));
    log = addComment(react(toggle(log, 'flags', A, true, T1), A, 'love', T1), { id: C, idea: A, text: 'x', at: T1 });
    log = editIdea(toggle(log, 'chosen', A, true, T1), idea(A, { title: 'e' }));
    expect(removeThing(log, A)).toMatchObject({ ideas: [], ideaEdits: [], reactions: [], comments: [], flags: [], chosen: [], gone: [A] });
    const g = removeThing(editGuest(addGuest(EMPTY_WEDDING_LOG, guest(B)), guest(B)), B);
    expect(g).toMatchObject({ guests: [], guestEdits: [], gone: [B] });
  });
});

describe('merging both logs', () => {
  const E = EMPTY_WEDDING_LOG;
  const view = (reader: typeof E, admin: typeof E, me: 'reader' | 'admin' = 'reader', settings = s) => mergeWedding({ reader, admin }, settings, me);
  const ids = (list: { id: string }[]) => list.map((i) => i.id);
  const topic = (v: ReturnType<typeof view>, id: string) => v.topics.find((t) => t.id === id)!;

  it('drops ideas either of them deleted', () => {
    const reader = addIdea(addIdea(E, idea(A)), idea(B));
    const admin = removeThing(E, A);
    expect(ids(topic(view(reader, admin), 'venue').ideas)).toEqual([B]);
  });
  it('lets the newest edit win, from either side', () => {
    const reader = editIdea(addIdea(E, idea(A)), idea(A, { title: 'hers', at: T2 }));
    const admin = editIdea(E, idea(A, { title: 'his', at: T3, topic: 'music' }));
    const v = view(reader, admin);
    expect(topic(v, 'music').ideas.map((i) => [i.title, i.author])).toEqual([['his', 'reader']]);
    expect(topic(v, 'venue').ideas).toEqual([]);
  });
  it('needs two loves to choose, and unchooses when a love goes', () => {
    const reader = react(addIdea(E, idea(A)), A, 'love', T1);
    let admin = toggle(E, 'chosen', A, true, T2);
    expect(view(reader, admin).chosen).toEqual([]);
    expect(topic(view(reader, admin), 'venue').ideas[0].canChoose).toBe(false);
    admin = react(admin, A, 'love', T1);
    const v = view(reader, admin);
    expect(ids(v.chosen)).toEqual([A]);
    expect(v.chosen[0]).toMatchObject({ chosen: true, canChoose: true, reactions: { reader: 'love', admin: 'love' } });
    admin = react(admin, A, 'maybe', T3);
    expect(view(reader, admin).chosen).toEqual([]);
  });
  it('flags and unflags with the newest toggle from either side', () => {
    const reader = toggle(addIdea(E, idea(A)), 'flags', A, true, T1);
    expect(ids(view(reader, E).talk)).toEqual([A]);
    expect(view(reader, toggle(E, 'flags', A, false, T2)).talk).toEqual([]);
    expect(ids(view(reader, toggle(E, 'flags', A, false, '2026-12-01T00:00:00.000Z')).talk)).toEqual([A]);
  });
  it('shows what the other added since I last looked as new, not my own', () => {
    const reader = markSeen(addIdea(E, idea(A, { at: T3 })), T2);
    const admin = addComment(addIdea(E, idea(B, { at: T1 })), { id: C, idea: B, text: 'hi', at: T3 });
    const v = view(reader, admin, 'reader');
    expect(topic(v, 'venue').ideas.map((i) => [i.id, i.isNew])).toEqual([[A, false], [B, true]]);
    expect(topic(v, 'venue').newCount).toBe(1);
    expect(v.newCount).toBe(1);
    expect(view(reader, markSeen(admin, T3), 'admin').newCount).toBe(0);
    expect(view(addGuest(E, guest(D, { at: T3 })), markSeen(E, T2), 'admin').guests[0].isNew).toBe(true);
  });
  it('puts an idea whose topic was removed in the last topic', () => {
    const v = view(addIdea(E, idea(A, { topic: 'gone-topic' })), E);
    expect(ids(topic(v, 'else').ideas)).toEqual([A]);
  });
  it('lists comments from both, oldest first, with who wrote them', () => {
    const reader = addComment(addIdea(E, idea(A)), { id: C, idea: A, text: 'second', at: T2 });
    const admin = addComment(E, { id: D, idea: A, text: 'first', at: T1 });
    expect(topic(view(reader, admin), 'venue').ideas[0].comments.map((c) => [c.text, c.author])).toEqual([['first', 'admin'], ['second', 'reader']]);
  });
  it('counts guests by side and sureness, sorted by name', () => {
    const reader = addGuest(addGuest(E, guest(A, { name: 'Zed', side: 'his', sure: 'hope' })), guest(B, { name: 'Amy', side: 'hers' }));
    const admin = editGuest(addGuest(E, guest(C, { name: 'Bo', sure: 'maybe' })), guest(A, { name: 'Zed', side: 'his', sure: 'must', at: T2 }));
    const v = view(reader, admin);
    expect(v.guests.map((g) => g.name)).toEqual(['Amy', 'Bo', 'Zed']);
    expect(v.counts).toEqual({ total: 3, his: 1, hers: 1, both: 1, must: 2, hope: 0, maybe: 1 });
  });
});
