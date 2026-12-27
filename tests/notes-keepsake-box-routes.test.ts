import { describe, it, expect } from 'vitest';
import { handleRequest } from '../worker/index';
import type { Env } from '../worker/types';
import { memoryKV, memoryR2 } from './notes-helpers';

const NOW = new Date('2026-10-01T10:00:00Z');
const IP = { 'CF-Connecting-IP': '1.2.3.4' };
const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';
const UNKNOWN = '99999999-9999-4999-8999-999999999999';
const PAGE_KEY = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.html';
const FILM_KEY = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb.mp4';
const POSTER = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc.jpg';
const PAGE_HTML = '<!doctype html><p id="x">hello</p><script>document.cookie</script>';

const page = { id: A, kind: 'page', title: 'A page', line: '', created: '2026-09-01T10:00:00.000Z', page: { key: PAGE_KEY, type: 'text/html' } };
const film = { id: B, kind: 'film', title: 'A film', line: '', created: '2026-09-02T10:00:00.000Z', film: { key: FILM_KEY, type: 'video/mp4', poster: POSTER } };

const get = (path: string, cookie?: string, extra: Record<string, string> = {}) =>
  new Request(`https://rolfll.com${path}`, { headers: { ...IP, ...extra, ...(cookie ? { Cookie: cookie } : {}) } });
const post = (path: string, fields: Record<string, string>, cookie?: string) =>
  new Request(`https://rolfll.com${path}`, { method: 'POST', body: new URLSearchParams(fields), headers: cookie ? { Cookie: cookie, ...IP } : IP });

async function setup() {
  const kv = memoryKV();
  const media = memoryR2();
  const env: Env = {
    NOTES: kv, MEDIA: media, ASSETS: { fetch: async () => new Response('asset') }, NOTES_PATH: '/for-you',
    READER_PASSWORD: 'reader-pw', ADMIN_PASSWORD: 'admin-pw', COOKIE_SECRET: 'test-secret',
  };
  kv.data.set('notes', JSON.stringify([
    { date: '2026-10-01', text: 'today' },
    { date: '2026-09-30', text: 'with a film', video: { key: FILM_KEY, type: 'video/mp4', poster: POSTER } },
  ]));
  kv.data.set('keepsake_box', JSON.stringify([page, film]));
  await media.put(PAGE_KEY, new TextEncoder().encode(PAGE_HTML).buffer as ArrayBuffer, { httpMetadata: { contentType: 'text/html' } });
  await media.put(FILM_KEY, new Uint8Array(20).fill(1).buffer, { httpMetadata: { contentType: 'video/mp4' } });
  await media.put(POSTER, new Uint8Array(5).fill(2).buffer, { httpMetadata: { contentType: 'image/jpeg' } });
  const login = async (role: 'reader' | 'admin') => {
    const res = await handleRequest(post(role === 'reader' ? '/for-you/login' : '/for-you/admin/login', { password: `${role}-pw` }), env, NOW);
    return res.headers.get('Set-Cookie')!.split(';')[0];
  };
  const reader = await login('reader');
  const csrf = (await (await handleRequest(get('/for-you', reader), env, NOW)).text()).match(/name="csrf" value="([^"]+)"/)![1];
  return { env, kv, media, reader, csrf, login };
}

describe('the keepsake box for her', () => {
  it('needs her login', async () => {
    const { env } = await setup();
    const html = await (await handleRequest(get('/for-you/reading-room/box'), env, NOW)).text();
    expect(html).not.toContain('A page');
    expect(html).toContain('/for-you/login');
  });

  it('shows the box on the sideboard and opens it', async () => {
    const { env, reader } = await setup();
    const room = await (await handleRequest(get('/for-you/reading-room', reader), env, NOW)).text();
    expect(room).toContain('href="/for-you/reading-room/box"');
    const box = await (await handleRequest(get('/for-you/reading-room/box', reader), env, NOW)).text();
    expect(box).toContain(`href="/for-you/reading-room/box/${A}"`);
    expect(box).toContain('A film');
  });

  it('opens a page in a frame pointing at its sandboxed file', async () => {
    const { env, reader } = await setup();
    const html = await (await handleRequest(get(`/for-you/reading-room/box/${A}`, reader), env, NOW)).text();
    expect(html).toContain(`<iframe src="/for-you/reading-room/box/${A}/page"`);
    expect(html).toContain('data-seen="/for-you/reading-room/box/seen"');
  });

  it('serves the page file only to her, with the sandbox headers', async () => {
    const { env, reader } = await setup();
    const res = await handleRequest(get(`/for-you/reading-room/box/${A}/page`, reader), env, NOW);
    expect(res.status).toBe(200);
    expect(await res.text()).toBe(PAGE_HTML);
    expect(res.headers.get('Content-Type')).toBe('text/html; charset=utf-8');
    expect(res.headers.get('Content-Security-Policy')).toBe('sandbox allow-scripts');
    expect(res.headers.get('Cache-Control')).toBe('no-store');
    expect(res.headers.get('X-Robots-Tag')).toBe('noindex, nofollow');
    expect(res.headers.get('Referrer-Policy')).toBe('no-referrer');
    expect(res.headers.get('X-Content-Type-Options')).toBe('nosniff');
    const anon = await handleRequest(get(`/for-you/reading-room/box/${A}/page`), env, NOW);
    expect(anon.status).toBe(404);
  });

  it('keeps the sandbox on a ranged request', async () => {
    const { env, reader } = await setup();
    const res = await handleRequest(get(`/for-you/reading-room/box/${A}/page`, reader, { Range: 'bytes=0-3' }), env, NOW);
    expect(res.headers.get('Content-Security-Policy')).toBe('sandbox allow-scripts');
  });

  it('does not serve a film as a page, and 404s unknown ids', async () => {
    const { env, reader } = await setup();
    expect((await handleRequest(get(`/for-you/reading-room/box/${B}/page`, reader), env, NOW)).status).toBe(404);
    expect((await handleRequest(get(`/for-you/reading-room/box/${UNKNOWN}`, reader), env, NOW)).status).toBe(404);
    expect((await handleRequest(get(`/for-you/reading-room/box/${UNKNOWN}/page`, reader), env, NOW)).status).toBe(404);
  });

  it('plays a film through the media route', async () => {
    const { env, kv, reader } = await setup();
    kv.data.set('notes', JSON.stringify([{ date: '2026-10-01', text: 'today' }]));
    const html = await (await handleRequest(get(`/for-you/reading-room/box/${B}`, reader), env, NOW)).text();
    expect(html).toContain(`src="/for-you/media/${FILM_KEY}"`);
    expect((await handleRequest(get(`/for-you/media/${FILM_KEY}`, reader), env, NOW)).status).toBe(200);
    expect((await handleRequest(get(`/for-you/media/${POSTER}`, reader), env, NOW)).status).toBe(200);
  });

  it('records the first opening, with a valid form only', async () => {
    const { env, kv, reader, csrf } = await setup();
    const bad = await handleRequest(post('/for-you/reading-room/box/seen', { id: A, csrf: 'nope', quiet: '1' }, reader), env, NOW);
    expect(bad.status).toBe(403);
    const ok = await handleRequest(post('/for-you/reading-room/box/seen', { id: A, csrf, quiet: '1' }, reader), env, NOW);
    expect(ok.status).toBe(204);
    await handleRequest(post('/for-you/reading-room/box/seen', { id: A, csrf, quiet: '1' }, reader), env, new Date('2026-10-02T10:00:00Z'));
    expect(JSON.parse(kv.data.get('keepsake_box_seen')!)).toEqual([{ id: A, at: NOW.toISOString() }]);
    const unknown = await handleRequest(post('/for-you/reading-room/box/seen', { id: UNKNOWN, csrf, quiet: '1' }, reader), env, NOW);
    expect(unknown.status).toBe(404);
  });

  it('lights the reading room link until everything is opened', async () => {
    const { env, kv, reader } = await setup();
    kv.data.set('notes', JSON.stringify([{ date: '2026-10-01', text: 'today' }]));
    const dot = async () => (await (await handleRequest(get('/for-you', reader), env, NOW)).text()).match(/<a[^>]*href="\/for-you\/reading-room"[^>]*>/)![0];
    expect(await dot()).toMatch(/unread|new/);
    kv.data.set('keepsake_box_seen', JSON.stringify([{ id: A, at: NOW.toISOString() }, { id: B, at: NOW.toISOString() }]));
    expect(await dot()).not.toMatch(/unread|new/);
  });

  it('leaves the box out when its data cannot be read, and the room still works', async () => {
    const { env, kv, reader } = await setup();
    kv.data.set('keepsake_box', '{broken');
    const res = await handleRequest(get('/for-you/reading-room', reader), env, NOW);
    expect(res.status).toBe(200);
    expect(await res.text()).not.toContain('The keepsake box');
  });
});

describe('files shared between a note and the box', () => {
  it('keeps a film the box still uses when its note is deleted', async () => {
    const { env, kv, login } = await setup();
    const admin = await login('admin');
    const csrf = (await (await handleRequest(get('/for-you/admin', admin), env, NOW)).text()).match(/name="csrf" value="([^"]+)"/)![1];
    await handleRequest(post('/for-you/admin/delete', { csrf, date: '2026-09-30' }, admin), env, NOW);
    const trash = JSON.parse(kv.data.get('trash') ?? '[]').map((t: { key: string }) => t.key);
    expect(trash).not.toContain(FILM_KEY);
    expect(trash).not.toContain(POSTER);
  });
});

describe('the keepsake box in admin', () => {
  async function admin() {
    const ctx = await setup();
    const cookie = await ctx.login('admin');
    const csrf = (await (await handleRequest(get('/for-you/admin', cookie), ctx.env, NOW)).text()).match(/name="csrf" value="([^"]+)"/)![1];
    const send = (path: string, fields: Record<string, string | File>) => {
      const body = new FormData();
      for (const [k, v] of Object.entries({ csrf, ...fields })) body.append(k, v);
      return handleRequest(new Request(`https://rolfll.com/for-you/admin/reading-room/box${path}`, { method: 'POST', body, headers: { Cookie: cookie, ...IP } }), ctx.env, NOW);
    };
    const box = () => JSON.parse(ctx.kv.data.get('keepsake_box') ?? '[]');
    const trash = () => JSON.parse(ctx.kv.data.get('trash') ?? '[]').map((t: { key: string }) => t.key);
    const adminPage = async () => (await handleRequest(get('/for-you/admin/reading-room', cookie), ctx.env, NOW)).text();
    return { ...ctx, cookie, send, box, trash, adminPage };
  }
  const htmlFile = (name = 'card.html') => new File(['<!doctype html><p>hi</p>'], name, { type: 'application/octet-stream' });

  it('adds a page with its file', async () => {
    const { send, box, media } = await admin();
    const res = await send('/save', { kind: 'page', title: 'New page', line: 'a line', file: htmlFile() });
    expect(res.status).toBe(303);
    const added = box()[2];
    expect(added).toMatchObject({ kind: 'page', title: 'New page', line: 'a line' });
    expect(media.objects.get(added.page.key)?.contentType).toBe('text/html');
  });

  it('adds a film by pointing at a note that has one, copying nothing', async () => {
    const { send, box, media } = await admin();
    const before = media.objects.size;
    await send('/save', { kind: 'film', title: 'Same film', noteDate: '2026-09-30' });
    expect(box()[2].film).toEqual({ key: FILM_KEY, type: 'video/mp4', poster: POSTER });
    expect(media.objects.size).toBe(before);
  });

  it('adds an uploaded film with a still', async () => {
    const { send, box } = await admin();
    await send('/save', { kind: 'film', title: 'Uploaded', film: new File([new Uint8Array(8)], 'f.mp4', { type: 'video/mp4' }), poster: new File([new Uint8Array(8)], 's.jpg', { type: 'image/jpeg' }) });
    const f = box()[2].film;
    expect(f.key).toMatch(/\.mp4$/);
    expect(f.poster).toMatch(/\.jpg$/);
  });

  it('keeps what was typed and explains a missing file', async () => {
    const { send, box } = await admin();
    const noPage = await send('/save', { kind: 'page', title: 'Typed title' });
    expect(noPage.status).toBe(400);
    const html = await noPage.text();
    expect(html).toContain('value="Typed title"');
    expect(html).toContain('A new page needs its HTML file.');
    const noFilm = await send('/save', { kind: 'film', title: 'x' });
    expect(await noFilm.text()).toContain('A film needs a note with a film, or a film file.');
    expect(box()).toHaveLength(2);
  });

  it('replaces a page and sends the old file to the trash', async () => {
    const { send, box, trash } = await admin();
    await send('/save', { id: A, kind: 'page', title: 'Renamed', file: htmlFile() });
    expect(box()[0].title).toBe('Renamed');
    expect(box()[0].page.key).not.toBe(PAGE_KEY);
    expect(trash()).toContain(PAGE_KEY);
  });

  it('deletes an item with its seen row, keeping a film a note still uses', async () => {
    const { send, box, trash, kv } = await admin();
    kv.data.set('keepsake_box_seen', JSON.stringify([{ id: A, at: NOW.toISOString() }, { id: B, at: NOW.toISOString() }]));
    await send('/delete', { id: A });
    await send('/delete', { id: B });
    expect(box()).toEqual([]);
    expect(JSON.parse(kv.data.get('keepsake_box_seen')!)).toEqual([]);
    expect(trash()).toContain(PAGE_KEY);
    expect(trash()).not.toContain(FILM_KEY);
  });

  it('moves items up and down', async () => {
    const { send, box } = await admin();
    await send('/move', { id: B, by: '-1' });
    expect(box().map((i: { id: string }) => i.id)).toEqual([B, A]);
  });

  it('lists the box with when she opened each item and offers notes with films', async () => {
    const { kv, adminPage } = await admin();
    kv.data.set('keepsake_box_seen', JSON.stringify([{ id: A, at: '2026-09-15T21:10:00.000Z' }]));
    const html = await adminPage();
    expect(html).toContain('id="box"');
    expect(html).toMatch(/Opened [^<]*Sep/);
    expect(html).toContain('Not opened yet');
    expect(html).toContain('<option value="2026-09-30">');
    expect(html).not.toContain('<option value="2026-10-01">');
  });

  it('refuses to save over a box it cannot read', async () => {
    const { send, kv, adminPage } = await admin();
    kv.data.set('keepsake_box', '{broken');
    expect(await adminPage()).toContain('The keepsake box could not be read.');
    const res = await send('/save', { kind: 'page', title: 'x', file: htmlFile() });
    expect(res.status).not.toBe(303);
    expect(kv.data.get('keepsake_box')).toBe('{broken');
  });

  it('previews the box and its items without recording anything', async () => {
    const { env, cookie, kv } = await admin();
    const room = await (await handleRequest(get('/for-you/admin/reading-room/preview', cookie), env, NOW)).text();
    expect(room).toContain('href="/for-you/admin/reading-room/box"');
    const item = await (await handleRequest(get(`/for-you/admin/reading-room/box/${A}`, cookie), env, NOW)).text();
    expect(item).toContain(`<iframe src="/for-you/admin/reading-room/box/${A}/page"`);
    expect(item).not.toContain('data-seen');
    const file = await handleRequest(get(`/for-you/admin/reading-room/box/${A}/page`, cookie), env, NOW);
    expect(file.headers.get('Content-Security-Policy')).toBe('sandbox allow-scripts');
    expect(kv.data.get('keepsake_box_seen')).toBeUndefined();
  });
});

describe('review fixes', () => {
  it('plays a box film for her even when the note it came from is still in the future', async () => {
    const { env, kv, reader } = await setup();
    kv.data.set('notes', JSON.stringify([
      { date: '2026-10-01', text: 'today' },
      { date: '2026-12-31', text: 'later', video: { key: FILM_KEY, type: 'video/mp4', poster: POSTER } },
    ]));
    expect((await handleRequest(get(`/for-you/media/${FILM_KEY}`, reader), env, NOW)).status).toBe(200);
    expect((await handleRequest(get(`/for-you/media/${POSTER}`, reader), env, NOW)).status).toBe(200);
  });

  it('still hides a future note film that is not in the box', async () => {
    const { env, kv, reader } = await setup();
    kv.data.set('keepsake_box', JSON.stringify([page]));
    kv.data.set('notes', JSON.stringify([
      { date: '2026-10-01', text: 'today' },
      { date: '2026-12-31', text: 'later', video: { key: FILM_KEY, type: 'video/mp4', poster: POSTER } },
    ]));
    expect((await handleRequest(get(`/for-you/media/${FILM_KEY}`, reader), env, NOW)).status).toBe(404);
  });
});
