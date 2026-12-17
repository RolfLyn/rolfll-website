import { describe, it, expect } from 'vitest';
import { noteDay, ZONES } from '../worker/dates';
import { handleRequest } from '../worker/index';
import type { Env } from '../worker/types';
import { memoryKV, memoryR2 } from './notes-helpers';

// 20:00 UTC on the 17th is 4am on the 18th in Singapore and noon on the 17th in Seattle.
const SG_FOUR = new Date('2026-12-17T20:00:00Z');
const SEA_FOUR = new Date('2026-12-18T12:00:00Z');

describe('her day in each place', () => {
  it('turns at 4am where she is', () => {
    expect(noteDay(SG_FOUR)).toBe('2026-12-18');
    expect(noteDay(SG_FOUR, ZONES.singapore.tz)).toBe('2026-12-18');
    expect(noteDay(SG_FOUR, ZONES.seattle.tz)).toBe('2026-12-17');
    expect(noteDay(new Date(SEA_FOUR.getTime() - 60_000), ZONES.seattle.tz)).toBe('2026-12-17');
    expect(noteDay(SEA_FOUR, ZONES.seattle.tz)).toBe('2026-12-18');
    expect(ZONES.denmark.tz).toBe('Europe/Copenhagen');
  });
});

const IP = { 'CF-Connecting-IP': '1.2.3.4' };
const get = (path: string, cookie?: string) => new Request(`https://rolfll.com${path}`, { headers: cookie ? { Cookie: cookie, ...IP } : IP });
const post = (path: string, fields: Record<string, string>, cookie?: string) =>
  new Request(`https://rolfll.com${path}`, { method: 'POST', body: new URLSearchParams(fields), headers: cookie ? { Cookie: cookie, ...IP } : IP });

async function setup() {
  const kv = memoryKV();
  const env: Env = {
    NOTES: kv, MEDIA: memoryR2(), ASSETS: { fetch: async () => new Response('asset') }, NOTES_PATH: '/for-you',
    READER_PASSWORD: 'reader-pw', ADMIN_PASSWORD: 'admin-pw', COOKIE_SECRET: 'test-secret',
  };
  kv.data.set('notes', JSON.stringify([{ date: '2026-12-17', text: 'note of the 17th' }, { date: '2026-12-18', text: 'note of the 18th' }]));
  const login = async (role: 'reader' | 'admin') =>
    (await handleRequest(post(role === 'reader' ? '/for-you/login' : '/for-you/admin/login', { password: `${role}-pw` }), env, SG_FOUR)).headers.get('Set-Cookie')!.split(';')[0];
  const admin = await login('admin');
  const reader = await login('reader');
  const page = async (path: string, cookie: string, when = SG_FOUR) => (await handleRequest(get(path, cookie), env, when)).text();
  const csrf = (await page('/for-you/admin', admin)).match(/name="csrf" value="([^"]+)"/)![1];
  const setZone = (zone: string) => handleRequest(post('/for-you/admin/zone', { csrf, zone }, admin), env, SG_FOUR);
  return { kv, admin, reader, page, setZone };
}

describe('the time switch', () => {
  it('is Singapore until changed, and holds the next note back in Seattle until 4am there', async () => {
    const { kv, admin, reader, page, setZone } = await setup();
    expect(await page('/for-you', reader)).toContain('note of the 18th');
    expect(await page('/for-you/admin', admin)).toContain('<option value="singapore" selected>Singapore</option>');

    const res = await setZone('seattle');
    expect(res.status).toBe(303);
    expect(res.headers.get('Location')).toBe('/for-you/admin?msg=zone-saved');
    expect(kv.data.get('reader_zone')).toBe('seattle');
    expect(await page('/for-you/admin', admin)).toContain('<option value="seattle" selected>Seattle</option>');
    const early = await page('/for-you', reader);
    expect(early).toContain('note of the 17th');
    expect(early).not.toContain('note of the 18th');
    expect(await page('/for-you', reader, SEA_FOUR)).toContain('note of the 18th');
  });

  it('refuses a place it does not know, changing nothing', async () => {
    const { kv, setZone } = await setup();
    expect((await setZone('mars')).status).toBe(400);
    expect(kv.data.get('reader_zone')).toBeUndefined();
  });

  it('falls back to Singapore if the stored value is odd', async () => {
    const { kv, reader, page } = await setup();
    kv.data.set('reader_zone', 'nowhere');
    expect(await page('/for-you', reader)).toContain('note of the 18th');
  });
});
