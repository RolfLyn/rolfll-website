import { describe, it, expect } from 'vitest';
import { handleRequest } from '../worker/index';
import type { Env } from '../worker/types';
import { memoryKV, memoryR2 } from './notes-helpers';

const NOW = new Date('2026-12-01T10:00:00Z');
const IP = { 'CF-Connecting-IP': '1.2.3.4' };
const get = (path: string, cookie?: string) =>
  new Request(`https://rolfll.com${path}`, { headers: cookie ? { Cookie: cookie, ...IP } : IP });
const postForm = (path: string, fields: Record<string, string | File>, cookie?: string) => {
  const body = new FormData();
  for (const [name, value] of Object.entries(fields)) body.append(name, value);
  return new Request(`https://rolfll.com${path}`, { method: 'POST', body, headers: cookie ? { Cookie: cookie, ...IP } : IP });
};
const GIFT = {
  id: 'g1', title: 'Placeholder gift', from: '2026-11-30', until: '2027-01-07',
  box: { kicker: 'A gift', heading: 'Something for later', tag: 'For you' },
  reveals: [{ kicker: 'First', heading: 'Part one', text: 'What happens.', photos: ['one.jpg'], next: 'And then?' }],
  pick: { kicker: 'Your choice', heading: 'Pick our day', text: 'A line.' },
  days: ['2027-01-04', '2027-01-05'].map((id, i) => ({ id, name: `Day${i}`, heading: `Heading ${id}` })),
  chosenLine: 'Booking it.', summary: ['One'], pendingLine: 'Times later.', bookedLine: 'Soon.',
};

async function setup() {
  const kv = memoryKV();
  const env: Env = {
    NOTES: kv, MEDIA: memoryR2(), ASSETS: { fetch: async () => new Response('asset') }, NOTES_PATH: '/for-you',
    READER_PASSWORD: 'reader-pw', ADMIN_PASSWORD: 'admin-pw', COOKIE_SECRET: 'test-secret',
  };
  kv.data.set('notes', JSON.stringify([{ date: '2026-12-01', text: 'today' }]));
  const login = async (role: 'reader' | 'admin') => {
    const path = role === 'reader' ? '/for-you/login' : '/for-you/admin/login';
    const res = await handleRequest(postForm(path, { password: `${role}-pw` }), env, NOW);
    return res.headers.get('Set-Cookie')!.split(';')[0];
  };
  const admin = await login('admin');
  const page = async (path: string, cookie: string) => (await handleRequest(get(path, cookie), env, NOW)).text();
  const csrf = (await page('/for-you/admin', admin)).match(/name="csrf" value="([^"]+)"/)![1];
  const adminDo = (path: string, fields: Record<string, string | File> = {}) =>
    handleRequest(postForm(`/for-you/admin/gift${path}`, { csrf, ...fields }, admin), env, NOW);
  await adminDo('/photos', { photos: new File([new Uint8Array(10)], 'one.jpg', { type: 'image/jpeg' }) });
  await adminDo('/save', { gift: JSON.stringify(GIFT) });
  const reader = await login('reader');
  return { env, kv, admin, reader, page, adminDo };
}

describe('archiving the gift', () => {
  it('hides it from her and keeps everything, then brings it back', async () => {
    const { env, kv, admin, reader, page, adminDo } = await setup();
    const key = JSON.parse(kv.data.get('gift_photos')!)[0].key;
    const before = kv.data.get('gift');
    const res = await adminDo('/archive', { archived: '1' });
    expect(res.status).toBe(303);
    expect(res.headers.get('Location')).toBe('/for-you/admin/gift?msg=gift-archived');
    expect(kv.data.get('gift')).toBe(before);
    expect(await page('/for-you', reader)).not.toContain('gift-link');
    expect((await handleRequest(get('/for-you/gift', reader), env, NOW)).status).toBe(404);
    expect((await handleRequest(get(`/for-you/media/${key}`, reader), env, NOW)).status).toBe(404);
    expect((await handleRequest(postForm('/for-you/gift/save', { csrf: 'x', step: 'unwrap' }, reader), env, NOW)).status).not.toBe(200);
    const adminPage = await page('/for-you/admin/gift', admin);
    expect(adminPage).toContain('The gift is archived');
    expect(adminPage).toContain('Show the gift again');
    expect((await handleRequest(get('/for-you/admin/gift/preview', admin), env, NOW)).status).toBe(200);

    expect((await adminDo('/archive', { archived: '0' })).headers.get('Location')).toBe('/for-you/admin/gift?msg=gift-shown');
    expect(await page('/for-you', reader)).toContain('gift-link');
    expect(await page('/for-you/admin/gift', admin)).toContain('Archive the gift');
  });
});
