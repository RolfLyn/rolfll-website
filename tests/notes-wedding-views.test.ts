import { describe, it, expect } from 'vitest';
import { weddingPage } from '../worker/wedding-views';
import {
  DEFAULT_WEDDING_SETTINGS, EMPTY_WEDDING_LOG, addIdea, addGuest, react, toggle, markSeen, mergeWedding, type WeddingLog,
} from '../worker/wedding';
import { A, B, C, T1, T2, idea, guest } from './wedding-fixtures';

const s = DEFAULT_WEDDING_SETTINGS;
const page = (reader: WeddingLog, admin: WeddingLog, o: Partial<Parameters<typeof weddingPage>[0]> = {}) => weddingPage({
  view: mergeWedding({ reader, admin }, s, 'reader'), settings: s, me: 'reader', names: { reader: 'Her', admin: 'Him' },
  tab: 'venue', action: '/w/save', home: '/w', back: '/', mediaBase: '/m', csrf: 'tok', ...o,
});

describe('the wedding page', () => {
  it('escapes everything she or he typed', () => {
    const html = page(addIdea(EMPTY_WEDDING_LOG, idea(A, { title: '<b>x</b>', note: '"n"', link: 'https://e.com/?a=1&b=<2>' })), EMPTY_WEDDING_LOG);
    expect(html).toContain('&lt;b&gt;x&lt;/b&gt;');
    expect(html).not.toContain('<b>x</b>');
    expect(html).toContain('href="https://e.com/?a=1&amp;b=&lt;2&gt;"');
    expect(html).toContain('rel="noopener"');
  });
  it('shows the choose button only after two loves', () => {
    const reader = react(addIdea(EMPTY_WEDDING_LOG, idea(A)), A, 'love', T1);
    expect(page(reader, EMPTY_WEDDING_LOG)).not.toContain('name="do" value="choose"');
    const both = page(reader, react(EMPTY_WEDDING_LOG, A, 'love', T1));
    expect(both).toContain('name="do" value="choose"');
    expect(both).toContain('Choose this');
  });
  it('shows the summary and the strip only when there is something in them', () => {
    const empty = page(EMPTY_WEDDING_LOG, EMPTY_WEDDING_LOG);
    expect(empty).not.toContain('Our wedding so far');
    expect(empty).not.toContain('class="talk"');
    const reader = toggle(react(addIdea(EMPTY_WEDDING_LOG, idea(A, { title: 'The barn' })), A, 'love', T1), 'flags', A, true, T1);
    const admin = toggle(react(EMPTY_WEDDING_LOG, A, 'love', T1), 'chosen', A, true, T2);
    const full = page(reader, admin);
    expect(full).toContain('Our wedding so far');
    expect(full).toContain('class="talk"');
    expect(full).toContain('href="/w?tab=venue#idea-' + A + '"');
  });
  it('marks new ideas and their tab with a dot', () => {
    const html = page(markSeen(EMPTY_WEDDING_LOG, T1), addIdea(EMPTY_WEDDING_LOG, idea(A, { at: T2, topic: 'music' })), { tab: 'music' });
    expect(html).toMatch(/<a class="tab[^"]*" href="\/w\?tab=music"[^>]*>Music<i class="dot"/);
    expect(html).toContain('class="idea new"');
  });
  it('shows the colours and who added it', () => {
    const html = page(EMPTY_WEDDING_LOG, addIdea(EMPTY_WEDDING_LOG, idea(A, { topic: 'colours', colours: ['#a3b18a'] })), { tab: 'colours' });
    expect(html).toContain('background:#a3b18a');
    expect(html).toContain('Added by Him');
    expect(html).toContain('type="color"');
  });
  it('shows guest counts and guests by group', () => {
    const reader = addGuest(addGuest(EMPTY_WEDDING_LOG, guest(A, { name: 'Amy', side: 'hers', sure: 'hope' })), guest(B, { name: 'Bo', group: 'family' }));
    const html = page(reader, EMPTY_WEDDING_LOG, { tab: 'guests' });
    expect(html).toContain('2 guests: 0 his, 1 hers, 1 both. 1 must, 1 hope, 0 maybe.');
    expect(html.indexOf('Family')).toBeLessThan(html.indexOf('Bo'));
    expect(html).toContain('Amy');
  });
  it('offers to remove only empty topics', () => {
    const html = page(addIdea(EMPTY_WEDDING_LOG, idea(A)), EMPTY_WEDDING_LOG);
    expect(html).not.toMatch(/name="do" value="topic-remove"><input type="hidden" name="id" value="venue"/);
    expect(html).toMatch(/name="do" value="topic-remove"><input type="hidden" name="id" value="music"/);
  });
  it('keeps the typed values after an error, with the form open', () => {
    const html = page(EMPTY_WEDDING_LOG, EMPTY_WEDDING_LOG, { error: 'A link needs to start with https:// or http://.', draft: { form: 'add-idea', title: 'My "barn"', link: 'nope' } });
    expect(html).toContain('A link needs to start with https:// or http://.');
    expect(html).toContain('value="My &quot;barn&quot;"');
    expect(html).toMatch(/<details class="add" open>/);
  });
  it('carries the token and the tab in every form', () => {
    const html = page(addIdea(EMPTY_WEDDING_LOG, idea(A)), EMPTY_WEDDING_LOG);
    const forms = html.match(/<form [^>]*>/g)!;
    const tokens = html.match(/name="csrf" value="tok"/g)!;
    expect(tokens.length).toBe(forms.length);
    expect(html).toContain('accept="image/*"');
    expect(C).toBeTruthy();
  });
});

describe('a guest whose group is gone', () => {
  it('can still be edited and removed', () => {
    const html = page(addGuest(EMPTY_WEDDING_LOG, guest(A, { name: 'Lost Guest', group: 'gone-group' })), EMPTY_WEDDING_LOG, { tab: 'guests' });
    expect(html).toContain('Not in a group');
    expect(html).toContain(`id="guest-${A}"`);
    expect(html).toMatch(new RegExp(`name="do" value="remove"><input type="hidden" name="id" value="${A}"`));
    expect(html).toMatch(new RegExp(`name="do" value="edit-guest"><input type="hidden" name="id" value="${A}"`));
  });
});
