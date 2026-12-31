import { describe, it, expect } from 'vitest';
import { handleRequest } from '../worker/index';
import type { Env } from '../worker/types';
import { memoryKV, memoryR2 } from './notes-helpers';
import { EMPTY_WEDDING_LOG, addIdea, markSeen, parseWeddingLog } from '../worker/wedding';
import { A, T1, T2, idea } from './wedding-fixtures';

const IP = { 'CF-Connecting-IP': '1.2.3.4' };
const NOW = new Date('2027-01-05T12:00:00Z');

export async function setup() {
  const kv = memoryKV();
  const media = memoryR2();
  const env: Env = {
    NOTES: kv, MEDIA: media, ASSETS: { fetch: async () => new Response('asset') }, NOTES_PATH: '/for-you',
    READER_PASSWORD: 'reader-pw', ADMIN_PASSWORD: 'admin-pw', COOKIE_SECRET: 'test-secret',
  };
  kv.data.set('notes', JSON.stringify([{ date: '2027-01-01', text: 'a note' }]));
  const login = async (path: string, password: string) => (await handleRequest(new Request(`https://x.com/for-you${path}`, {
    method: 'POST', body: new URLSearchParams({ password }), headers: IP,
  }), env, NOW)).headers.get('Set-Cookie')!.split(';')[0];
  const reader = await login('/login', 'reader-pw');
  const admin = await login('/admin/login', 'admin-pw');
  const page = async (path: string, cookie: string) => {
    const res = await handleRequest(new Request(`https://x.com/for-you${path}`, { headers: { Cookie: cookie, ...IP } }), env, NOW);
    return { status: res.status, body: await res.text() };
  };
  const csrf = async (path: string, cookie: string) => /name="csrf" value="([^"]+)"/.exec((await page(path, cookie)).body)?.[1] ?? '';
  const post = async (path: string, cookie: string, fields: Record<string, string | File>) => {
    const body = new FormData();
    for (const [k, v] of Object.entries(fields)) body.append(k, v);
    return handleRequest(new Request(`https://x.com/for-you${path}`, { method: 'POST', body, headers: { Cookie: cookie, ...IP } }), env, NOW);
  };
  return { kv, media, env, reader, admin, page, csrf, post };
}

describe('the door and the page', () => {
  it('shows the door on her page, with a dot when he added something new', async () => {
    const { kv, reader, page } = await setup();
    let body = (await page('', reader)).body;
    expect(body).toContain('href="/for-you/wedding"');
    expect(body).toContain('Our wedding');
    expect(body).not.toMatch(/class="wedding-link"><a [^>]*class="unread"/);
    kv.data.set('wedding_admin', JSON.stringify(addIdea(EMPTY_WEDDING_LOG, idea(A, { at: T2 }))));
    kv.data.set('wedding_reader', JSON.stringify(markSeen(EMPTY_WEDDING_LOG, T1)));
    body = (await page('', reader)).body;
    expect(body).toMatch(/class="wedding-link"><a [^>]*class="unread"/);
  });
  it('links to it from his admin page', async () => {
    const { admin, page } = await setup();
    expect((await page('/admin', admin)).body).toContain('href="/for-you/admin/wedding"');
  });
  it('shows the page to her and to him, and asks for a password otherwise', async () => {
    const { reader, admin, page } = await setup();
    const hers = await page('/wedding', reader);
    expect(hers.status).toBe(200);
    expect(hers.body).toContain('<h1>Our wedding</h1>');
    expect(hers.body).toContain('action="/for-you/wedding/save"');
    const his = await page('/admin/wedding', admin);
    expect(his.body).toContain('action="/for-you/admin/wedding/save"');
    expect((await page('/wedding', '')).body).not.toContain('Our wedding</h1>');
    expect((await page('/admin/wedding', reader)).body).not.toContain('Our wedding</h1>');
  });
  it("marks seen in the viewer's own log only", async () => {
    const { kv, reader, page } = await setup();
    kv.data.set('wedding_admin', JSON.stringify(addIdea(EMPTY_WEDDING_LOG, idea(A))));
    const before = kv.data.get('wedding_admin');
    const body = (await page('/wedding', reader)).body;
    expect(body).toContain('class="idea new"');
    expect(parseWeddingLog(kv.data.get('wedding_reader') ?? null).seen).toBe(NOW.toISOString());
    expect(kv.data.get('wedding_admin')).toBe(before);
    expect((await page('/wedding', reader)).body).not.toContain('class="idea new"');
  });
  it('keeps her page working when the wedding data is broken', async () => {
    const { kv, reader, page } = await setup();
    kv.data.set('wedding_reader', '{broken');
    const front = await page('', reader);
    expect(front.status).toBe(200);
    expect(front.body).toContain('a note');
    expect(front.body).toContain('href="/for-you/wedding"');
    const w = await page('/wedding', reader);
    expect(w.status).toBe(500);
    expect(kv.data.get('wedding_reader')).toBe('{broken');
  });
});
