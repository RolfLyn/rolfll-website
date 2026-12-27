import { describe, it, expect } from 'vitest';
import { handleRequest } from '../worker/index';
import type { Env } from '../worker/types';
import { memoryKV, memoryR2 } from './notes-helpers';

// Her day on 2031-05-12 at noon UTC (the default zone is ahead of UTC, so it is the 10th for her too).
const NOW = new Date('2031-05-12T12:00:00Z');
const IP = { 'CF-Connecting-IP': '1.2.3.4' };
const id = (n: number) => `${String(n).repeat(8)}-${String(n).repeat(4)}-4${String(n).repeat(3)}-8${String(n).repeat(3)}-${String(n).repeat(12)}`;
const PLAN = {
  stretches: [
    { id: id(1), kind: 'sg', start: '2031-05-06', end: '2031-05-15' },
    { id: id(2), kind: 'dk', start: '2031-05-17', end: '2031-06-05' },
  ],
  travel: [{ id: id(4), date: '2031-05-16', note: 'Fly together' }],
  updated: '2031-04-27T10:00:00.000Z',
};

const get = (path: string, cookie?: string) => new Request(`https://rolfll.com${path}`, { headers: { ...IP, ...(cookie ? { Cookie: cookie } : {}) } });
const post = (path: string, fields: Record<string, string>, cookie?: string) =>
  new Request(`https://rolfll.com${path}`, { method: 'POST', body: new URLSearchParams(fields), headers: cookie ? { Cookie: cookie, ...IP } : IP });

export async function setup() {
  const kv = memoryKV();
  const env: Env = {
    NOTES: kv, MEDIA: memoryR2(), ASSETS: { fetch: async () => new Response('asset') }, NOTES_PATH: '/for-you',
    READER_PASSWORD: 'reader-pw', ADMIN_PASSWORD: 'admin-pw', COOKIE_SECRET: 'test-secret',
  };
  kv.data.set('notes', JSON.stringify([{ date: '2031-05-12', text: 'today' }]));
  kv.data.set('calendar', JSON.stringify(PLAN));
  const login = async (role: 'reader' | 'admin') => {
    const res = await handleRequest(post(role === 'reader' ? '/for-you/login' : '/for-you/admin/login', { password: `${role}-pw` }), env, NOW);
    return res.headers.get('Set-Cookie')!.split(';')[0];
  };
  const reader = await login('reader');
  const csrf = (await (await handleRequest(get('/for-you', reader), env, NOW)).text()).match(/name="csrf" value="([^"]+)"/)![1];
  return { env, kv, reader, csrf, login, get, post };
}

describe('the wall calendar for her', () => {
  it('needs her login', async () => {
    const { env } = await setup();
    expect(await (await handleRequest(get('/for-you/reading-room/calendar'), env, NOW)).text()).toContain('/for-you/login');
  });

  it('hangs on the wall and opens on this month', async () => {
    const { env, reader } = await setup();
    const room = await (await handleRequest(get('/for-you/reading-room', reader), env, NOW)).text();
    expect(room).toContain('href="/for-you/reading-room/calendar"');
    expect(room).toContain('Together now');
    const cal = await (await handleRequest(get('/for-you/reading-room/calendar', reader), env, NOW)).text();
    expect(cal).toContain('May 2031');
    expect(cal).toMatch(/class="day sg today"/);
  });

  it('opens a chosen month and survives a bad one', async () => {
    const { env, reader } = await setup();
    expect(await (await handleRequest(get('/for-you/reading-room/calendar?m=2031-06', reader), env, NOW)).text()).toContain('June 2031');
    const bad = await handleRequest(get('/for-you/reading-room/calendar?m=bad', reader), env, NOW);
    expect(bad.status).toBe(200);
    expect(await bad.text()).toContain('May 2031');
  });

  it('records that she has seen this plan, with a valid form only', async () => {
    const { env, kv, reader, csrf } = await setup();
    expect((await handleRequest(post('/for-you/reading-room/calendar/seen', { csrf: 'nope', quiet: '1' }, reader), env, NOW)).status).toBe(403);
    expect((await handleRequest(post('/for-you/reading-room/calendar/seen', { csrf, quiet: '1', updated: PLAN.updated }, reader), env, NOW)).status).toBe(204);
    expect(kv.data.get('calendar_seen')).toBe(PLAN.updated);
  });

  it('does not clear the dot for a change she has not seen', async () => {
    const { env, kv, reader, csrf } = await setup();
    expect((await handleRequest(post('/for-you/reading-room/calendar/seen', { csrf, quiet: '1', updated: '2031-01-01T00:00:00.000Z' }, reader), env, NOW)).status).toBe(204);
    expect(kv.data.get('calendar_seen')).toBeUndefined();
  });

  it('lights the reading room link until she has seen the latest plan', async () => {
    const { env, kv, reader } = await setup();
    const link = async () => (await (await handleRequest(get('/for-you', reader), env, NOW)).text()).match(/<a[^>]*href="\/for-you\/reading-room"[^>]*>/)![0];
    expect(await link()).toContain('unread');
    kv.data.set('calendar_seen', PLAN.updated);
    expect(await link()).not.toContain('unread');
  });

  it('leaves the calendar off the wall when it cannot be read', async () => {
    const { env, kv, reader } = await setup();
    kv.data.set('calendar', '{broken');
    const res = await handleRequest(get('/for-you/reading-room', reader), env, NOW);
    expect(res.status).toBe(200);
    expect(await res.text()).not.toContain('/reading-room/calendar');
  });
});

describe('the wall calendar in admin', () => {
  async function admin() {
    const ctx = await setup();
    const cookie = await ctx.login('admin');
    const csrf = (await (await handleRequest(get('/for-you/admin', cookie), ctx.env, NOW)).text()).match(/name="csrf" value="([^"]+)"/)![1];
    const send = (path: string, fields: Record<string, string>) => handleRequest(post(`/for-you/admin/reading-room/calendar${path}`, { csrf, ...fields }, cookie), ctx.env, NOW);
    const plan = () => JSON.parse(ctx.kv.data.get('calendar')!);
    const adminPage = async () => (await handleRequest(get('/for-you/admin/reading-room', cookie), ctx.env, NOW)).text();
    return { ...ctx, cookie, send, plan, adminPage };
  }

  it('adds stretches and travel days in date order and marks the plan changed', async () => {
    const { send, plan } = await admin();
    expect((await send('/stretch/save', { kind: 'highlight', start: '2031-05-03', end: '2031-05-04', label: 'New year' })).status).toBe(303);
    await send('/travel/save', { date: '2031-05-05', note: 'Arrive' });
    const p = plan();
    expect(p.stretches[0]).toMatchObject({ kind: 'highlight', label: 'New year' });
    expect(p.travel.map((t: { date: string }) => t.date)).toEqual(['2031-05-05', '2031-05-16']);
    expect(p.updated).toBe(NOW.toISOString());
  });

  it('refuses an overlapping together stretch and keeps what was typed', async () => {
    const { send, plan } = await admin();
    const res = await send('/stretch/save', { kind: 'sg', start: '2031-05-22', end: '2031-05-27', label: '' });
    expect(res.status).toBe(400);
    const html = await res.text();
    expect(html).toContain('That overlaps another together stretch.');
    expect(html).toContain('value="2031-05-22"');
    expect(plan().stretches).toHaveLength(2);
  });

  it('edits in place and deletes', async () => {
    const { send, plan } = await admin();
    await send('/stretch/save', { id: id(1), kind: 'sg', start: '2031-05-06', end: '2031-05-14', label: '' });
    expect(plan().stretches[0]).toMatchObject({ id: id(1), end: '2031-05-14' });
    await send('/travel/delete', { id: id(4) });
    await send('/stretch/delete', { id: id(2) });
    expect(plan().travel).toEqual([]);
    expect(plan().stretches.map((s: { id: string }) => s.id)).toEqual([id(1)]);
  });

  it('lists the plan with edit and delete', async () => {
    const { adminPage } = await admin();
    const html = await adminPage();
    expect(html).toContain('id="calendar"');
    expect(html).toContain('Together in Denmark');
    expect(html).toContain('Fly together');
    expect(html).toContain(`?stretch=${id(1)}#calendar`);
  });

  it('refuses to save over a calendar it cannot read', async () => {
    const { send, kv, adminPage } = await admin();
    kv.data.set('calendar', '{broken');
    expect(await adminPage()).toContain('The wall calendar could not be read.');
    const res = await send('/travel/save', { date: '2031-05-05', note: 'x' });
    expect(res.status).not.toBe(303);
    expect(kv.data.get('calendar')).toBe('{broken');
  });

  it('previews without recording, and the preview room links to the preview', async () => {
    const { env, cookie, kv } = await admin();
    const cal = await (await handleRequest(get('/for-you/admin/reading-room/calendar', cookie), env, NOW)).text();
    expect(cal).toContain('May 2031');
    expect(cal).not.toContain('data-seen');
    const room = await (await handleRequest(get('/for-you/admin/reading-room/preview', cookie), env, NOW)).text();
    expect(room).toContain('href="/for-you/admin/reading-room/calendar"');
    expect(kv.data.get('calendar_seen')).toBeUndefined();
  });
});
