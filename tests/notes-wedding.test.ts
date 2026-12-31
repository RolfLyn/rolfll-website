import { describe, it, expect } from 'vitest';
import {
  DEFAULT_WEDDING_SETTINGS, EMPTY_WEDDING_LOG, parseIdeaForm, parseGuestForm, parseName, parseWeddingLog, parseWeddingSettings,
  addIdea, editIdea, react, toggle, addComment, removeComment, addGuest, editGuest, removeThing, markSeen,
} from '../worker/wedding';
import { A, B, C, T1, T2, T3, idea, guest } from './wedding-fixtures';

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
