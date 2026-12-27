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
  await media.put(PAGE_KEY, new TextEncoder().encode(PAGE_HTML), { httpMetadata: { contentType: 'text/html' } });
  await media.put(FILM_KEY, new Uint8Array(20).fill(1), { httpMetadata: { contentType: 'video/mp4' } });
  await media.put(POSTER, new Uint8Array(5).fill(2), { httpMetadata: { contentType: 'image/jpeg' } });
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
