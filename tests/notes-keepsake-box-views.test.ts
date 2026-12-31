import { describe, it, expect } from 'vitest';
import { boxSideboardItem, boxPage, boxItemPage } from '../worker/keepsake-box-views';
import { sideboard } from '../worker/keepsake-views';
import type { BoxItem } from '../worker/keepsake-box';

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';
const page: BoxItem = { id: A, kind: 'page', title: 'A <b>page</b>', line: 'made "for" you', created: '2026-12-01T10:00:00.000Z', page: { key: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.html', type: 'text/html' } };
const film: BoxItem = { id: B, kind: 'film', title: 'A film', line: '', created: '2026-12-02T10:00:00.000Z', film: { key: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb.mp4', type: 'video/mp4', poster: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc.jpg' } };
const HREF = '/for-you/reading-room/box';

describe('the box on the sideboard', () => {
  it('is absent when the box is empty', () => {
    expect(boxSideboardItem({ items: [], seen: [], href: HREF })).toBe('');
  });

  it('links to the box and has a dot while something is unopened', () => {
    const html = boxSideboardItem({ items: [page, film], seen: [{ id: A, at: '2026-12-03T00:00:00.000Z' }], href: HREF });
    expect(html).toContain(`href="${HREF}"`);
    expect(html).toContain('The keepsake box');
    expect(html).toMatch(/class="keep-item box new"/);
  });

  it('has no dot once everything is opened', () => {
    const seen = [{ id: A, at: '2026-12-03T00:00:00.000Z' }, { id: B, at: '2026-12-03T00:00:00.000Z' }];
    expect(boxSideboardItem({ items: [page, film], seen, href: HREF })).toMatch(/class="keep-item box"/);
  });

  it('makes the sideboard show even with no songs or photos', () => {
    const html = sideboard({ songs: [], songsPlayed: [], album: [], albumSeen: null, mediaBase: '/m', home: '/for-you/reading-room', box: { items: [film], seen: [], href: HREF } });
    expect(html).toContain('The keepsake box');
    expect(sideboard({ songs: [], songsPlayed: [], album: [], albumSeen: null, mediaBase: '/m', home: '/h', box: { items: [], seen: [], href: HREF } })).toBe('');
  });
});

describe('the open box', () => {
  const html = boxPage({ items: [page, film], seen: [{ id: B, at: '2026-12-03T00:00:00.000Z' }], back: '/for-you/reading-room', itemBase: HREF });

  it('lists the cards in stored order, escaped, linking to each item', () => {
    expect(html.indexOf(`${HREF}/${A}`)).toBeGreaterThan(-1);
    expect(html.indexOf(`${HREF}/${A}`)).toBeLessThan(html.indexOf(`${HREF}/${B}`));
    expect(html).toContain('A &lt;b&gt;page&lt;/b&gt;');
    expect(html).toContain('made &quot;for&quot; you');
    expect(html).not.toContain('<b>page</b>');
  });

  it('marks what she has not opened and leads back to the room', () => {
    expect(html).toMatch(new RegExp(`class="card new" href="${HREF}/${A}"`));
    expect(html).toMatch(new RegExp(`class="card" href="${HREF}/${B}"`));
    expect(html).toContain('href="/for-you/reading-room"');
    expect(html).toContain('Back to the reading room');
  });
});

describe('an opened keepsake', () => {
  it('shows a page in a frame that never gets the site origin', () => {
    const html = boxItemPage({ item: page, back: HREF, pageSrc: `${HREF}/${A}/page`, mediaBase: '/for-you/media', seenAction: '/for-you/reading-room/box/seen', csrf: 'tok' });
    expect(html).toContain(`<iframe src="${HREF}/${A}/page"`);
    expect(html).toContain('title="A &lt;b&gt;page&lt;/b&gt;"');
    expect(html).not.toContain('allow-same-origin');
    expect(html).toContain('Back to the box');
    expect(html).toContain('data-seen="/for-you/reading-room/box/seen"');
  });

  it('plays a film inline with its still', () => {
    const html = boxItemPage({ item: film, back: HREF, pageSrc: '', mediaBase: '/for-you/media' });
    expect(html).toMatch(/<video[^>]*playsinline/);
    expect(html).toContain('poster="/for-you/media/cccccccc-cccc-4ccc-8ccc-cccccccccccc.jpg"');
    expect(html).toContain('src="/for-you/media/bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb.mp4"');
  });

  it('records nothing in a preview', () => {
    const html = boxItemPage({ item: page, back: HREF, pageSrc: 'x', mediaBase: '/m' });
    expect(html).not.toContain('data-seen');
    expect(html).not.toContain('fetch(');
  });
});

describe('the reading room page', () => {
  it('puts the box on the sideboard where the caller says it opens', async () => {
    const { readingRoomPage } = await import('../worker/reading-room-views');
    const html = readingRoomPage({
      books: [], played: [], replies: [], back: '/for-you', mediaBase: '/for-you/media',
      keepsakes: { songs: [], songsPlayed: [], album: [], albumSeen: null, box: { items: [film], seen: [], href: '/for-you/admin/reading-room/box' } },
    });
    expect(html).toContain('href="/for-you/admin/reading-room/box"');
  });
});

describe('the full-screen layout', () => {
  it('stretches the main element that the shell wraps around the bar and the frame', () => {
    const html = boxItemPage({ item: page, back: HREF, pageSrc: 'x', mediaBase: '/m' });
    expect(html).toMatch(/main \{[^}]*display: flex[^}]*flex-direction: column[^}]*height: 100dvh/);
  });
});

describe('tapping the box on the sideboard', () => {
  // Runs the sideboard's own script against a tiny stand-in page and taps the box.
  it('lets the link through instead of trying to open a sheet', () => {
    const html = sideboard({ songs: [], songsPlayed: [], album: [], albumSeen: null, mediaBase: '/m', home: '/for-you/reading-room', box: { items: [film], seen: [], href: HREF } });
    const script = /<script>([\s\S]*?)<\/script>\s*$/.exec(html)![1];
    const listeners: Record<string, (e: unknown) => void> = {};
    const el = (cls: string[], attrs: Record<string, string> = {}) => ({ cls, attrs, hidden: true, classList: { add() {}, remove() {}, contains: (c: string) => cls.includes(c), toggle() {} },
      getAttribute: (n: string) => attrs[n] ?? null, setAttribute() {}, removeAttribute() {}, querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, focus() {}, style: {} });
    const box = el(['keep-item', 'box'], { href: HREF });
    const matches = (node: ReturnType<typeof el>, sel: string) => sel.split(',').some((s) => {
      const m = /^\.([\w-]+)(?:\[([\w-]+)\])?$/.exec(s.trim());
      return !!m && node.cls.includes(m[1]) && (!m[2] || m[2] in node.attrs);
    });
    const board = { ...el(['sideboard']), getAttribute: () => null };
    const document = {
      querySelector: (s: string) => (s === '.sideboard' ? board : null), querySelectorAll: () => [], getElementById: () => null,
      addEventListener: (type: string, f: (e: unknown) => void) => { listeners[type] = f; }, body: el([]), documentElement: el([]),
    };
    const window = { addEventListener() {}, location: { hash: '', search: '' }, history: { replaceState() {} }, matchMedia: () => ({ matches: false }) };
    new Function('document', 'window', 'localStorage', 'fetch', 'navigator', script)(document, window, { getItem: () => null, setItem() {}, removeItem() {} }, () => Promise.resolve(), {});
    let blocked = false;
    listeners.click({ target: { closest: (s: string) => (matches(box, s) ? box : null) }, preventDefault: () => { blocked = true; } });
    expect(blocked).toBe(false);
  });
});
