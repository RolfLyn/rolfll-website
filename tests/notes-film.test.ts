import { describe, it, expect } from 'vitest';
import { parseNotes, attachmentKeys, findByMediaKey } from '../worker/notes';
import { readerPage, adminPage } from '../worker/views';
import { handleRequest } from '../worker/index';
import type { Env } from '../worker/types';
import { memoryKV, memoryR2 } from './notes-helpers';

const KEY = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb.mp4';
const POSTER = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc.jpg';
const note = { date: '2026-12-23', text: 'hello', video: { key: KEY, type: 'video/mp4', poster: POSTER } };

describe('a film in a note', () => {
  it('is kept when stored, and counted as one of its files', () => {
    const [n] = parseNotes(JSON.stringify([note]));
    expect(n.video).toEqual({ key: KEY, type: 'video/mp4', poster: POSTER });
    expect(attachmentKeys(n)).toEqual([KEY, POSTER]);
    expect(findByMediaKey([n], KEY)?.date).toBe('2026-12-23');
    expect(findByMediaKey([n], POSTER)?.date).toBe('2026-12-23');
  });
  it('refuses a bad film', () => {
    expect(() => parseNotes(JSON.stringify([{ ...note, video: { key: 'x', type: 'video/mp4' } }]))).toThrow();
  });
  it('plays inline on her page, today and in older notes', () => {
    const today = readerPage({ current: parseNotes(JSON.stringify([note]))[0], archive: [], mediaBase: '/m' });
    expect(today).toContain(`<video class="film" controls playsinline preload="metadata" poster="/m/${POSTER}" src="/m/${KEY}"></video>`);
    const older = readerPage({ current: null, archive: parseNotes(JSON.stringify([note])), mediaBase: '/m' });
    expect(older).toContain(`preload="none" poster="/m/${POSTER}" src="/m/${KEY}"`);
  });
  it('shows as Film in the admin list', () => {
    const n = parseNotes(JSON.stringify([note]))[0];
    expect(adminPage({ base: '/a', today: '2026-12-23', current: n, csrf: 't', notes: [n], form: { date: '2026-12-24', text: '' } })).toContain('<span class="tag">Film</span>');
  });
});

describe('editing a note with a film', () => {
  it('keeps the film when the text is saved again', async () => {
    const kv = memoryKV();
    const env: Env = {
      NOTES: kv, MEDIA: memoryR2(), ASSETS: { fetch: async () => new Response('asset') }, NOTES_PATH: '/for-you',
      READER_PASSWORD: 'reader-pw', ADMIN_PASSWORD: 'admin-pw', COOKIE_SECRET: 'test-secret',
    };
    const NOW = new Date('2026-12-23T20:00:00Z');
    kv.data.set('notes', JSON.stringify([note]));
    const ip = { 'CF-Connecting-IP': '1.2.3.4' };
    const login = await handleRequest(new Request('https://rolfll.com/for-you/admin/login', { method: 'POST', body: new URLSearchParams({ password: 'admin-pw' }), headers: ip }), env, NOW);
    const cookie = login.headers.get('Set-Cookie')!.split(';')[0];
    const page = await (await handleRequest(new Request('https://rolfll.com/for-you/admin', { headers: { Cookie: cookie, ...ip } }), env, NOW)).text();
    const csrf = page.match(/name="csrf" value="([^"]+)"/)![1];
    const body = new FormData();
    for (const [k, v] of Object.entries({ csrf, date: '2026-12-23', original: '2026-12-23', text: 'hello again' })) body.append(k, v);
    const res = await handleRequest(new Request('https://rolfll.com/for-you/admin/save', { method: 'POST', body, headers: { Cookie: cookie, ...ip } }), env, NOW);
    expect(res.status).toBe(303);
    const saved = JSON.parse(kv.data.get('notes')!)[0];
    expect(saved.text).toBe('hello again');
    expect(saved.video).toEqual({ key: KEY, type: 'video/mp4', poster: POSTER });
  });
});
