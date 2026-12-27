import { describe, it, expect } from 'vitest';
import {
  parseBox, parseBoxSeen, upsertBoxItem, removeBoxItem, moveBoxItem, boxKeys, boxUnseen, markSeen, parseBoxForm,
  BOX_INVALID, type BoxItem,
} from '../worker/keepsake-box';

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';
const C = '33333333-3333-4333-8333-333333333333';
const PAGE_KEY = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.html';
const FILM_KEY = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb.mp4';
const POSTER = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc.jpg';

const page: BoxItem = { id: A, kind: 'page', title: 'A page', line: 'made for you', created: '2026-12-01T10:00:00.000Z', page: { key: PAGE_KEY, type: 'text/html' } };
const film: BoxItem = { id: B, kind: 'film', title: 'A film', line: '', created: '2026-12-02T10:00:00.000Z', film: { key: FILM_KEY, type: 'video/mp4', poster: POSTER } };

describe('parseBox', () => {
  it('is empty when nothing is stored', () => {
    expect(parseBox(null)).toEqual([]);
  });

  it('round-trips a page and a film', () => {
    expect(parseBox(JSON.stringify([page, film]))).toEqual([page, film]);
  });

  it('refuses a page without its file and a film without its film', () => {
    const { page: _p, ...noPage } = page;
    const { film: _f, ...noFilm } = film;
    expect(() => parseBox(JSON.stringify([noPage]))).toThrow();
    expect(() => parseBox(JSON.stringify([noFilm]))).toThrow();
  });

  it('refuses a repeated id', () => {
    expect(() => parseBox(JSON.stringify([page, { ...film, id: A }]))).toThrow();
  });

  it('refuses a bad media key', () => {
    expect(() => parseBox(JSON.stringify([{ ...page, page: { key: '../x.html', type: 'text/html' } }]))).toThrow();
  });
});

describe('changing the box', () => {
  it('adds a new item last and keeps an edited one in place', () => {
    const third = { ...page, id: C, title: 'Third' };
    expect(upsertBoxItem([page, film], third).map((i) => i.id)).toEqual([A, B, C]);
    expect(upsertBoxItem([page, film], { ...page, title: 'Renamed' })).toEqual([{ ...page, title: 'Renamed' }, film]);
  });

  it('removes and moves items', () => {
    expect(removeBoxItem([page, film], A)).toEqual([film]);
    expect(moveBoxItem([page, film], B, -1).map((i) => i.id)).toEqual([B, A]);
    expect(moveBoxItem([page, film], A, -1)).toEqual([page, film]);
    expect(moveBoxItem([page, film], B, 1)).toEqual([page, film]);
  });

  it('lists every file the box uses', () => {
    expect(boxKeys([page, film])).toEqual([PAGE_KEY, FILM_KEY, POSTER]);
  });
});

describe('seen', () => {
  it('lists what she has not opened yet', () => {
    expect(boxUnseen([page, film], [{ id: A, at: '2026-12-03T10:00:00.000Z' }])).toEqual([B]);
  });

  it('keeps the first time she opened something', () => {
    const once = markSeen([], A, '2026-12-03T10:00:00.000Z');
    expect(markSeen(once, A, '2026-12-04T10:00:00.000Z')).toEqual([{ id: A, at: '2026-12-03T10:00:00.000Z' }]);
  });

  it('drops unreadable rows', () => {
    expect(parseBoxSeen(JSON.stringify([{ id: A, at: 'nope' }, { id: B, at: '2026-12-03T10:00:00.000Z' }]))).toEqual([{ id: B, at: '2026-12-03T10:00:00.000Z' }]);
    expect(parseBoxSeen(null)).toEqual([]);
  });
});

describe('parseBoxForm', () => {
  const form = (v: Record<string, string>) => (name: string) => v[name] ?? '';

  it('reads a page or a film', () => {
    expect(parseBoxForm(form({ title: ' A page ', line: 'x\ny', kind: 'page' }))).toEqual({ draft: { title: 'A page', line: 'x y', kind: 'page', noteDate: '' } });
    expect(parseBoxForm(form({ title: 'A film', kind: 'film', noteDate: '2026-12-24' })).draft).toEqual({ title: 'A film', line: '', kind: 'film', noteDate: '2026-12-24' });
  });

  it('refuses an empty or long title and a long line', () => {
    expect(parseBoxForm(form({ title: '', kind: 'page' })).error).toBe(BOX_INVALID);
    expect(parseBoxForm(form({ title: 'x'.repeat(121), kind: 'page' })).error).toBe(BOX_INVALID);
    expect(parseBoxForm(form({ title: 'ok', line: 'x'.repeat(201), kind: 'page' })).error).toBe(BOX_INVALID);
    expect(BOX_INVALID).toBe('A keepsake needs a title of up to 120 characters, and a line of up to 200.');
  });
});
