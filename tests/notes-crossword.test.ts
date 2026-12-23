import { describe, it, expect } from 'vitest';
import { checkCrossword, slots } from '../worker/crossword';
import { timeLeft } from '../worker/opening';
import { handleRequest } from '../worker/index';
import type { Env } from '../worker/types';
import { memoryKV, memoryR2 } from './notes-helpers';

const OPENS = '2026-12-25T12:00:00Z';
const BEFORE = new Date(Date.parse(OPENS) - 1);
const AT = new Date(OPENS);
const puzzle = {
  id: 'test', opens: OPENS, shut: { title: 'A box', line: 'Opens later' }, title: 'Secret title', done: 'Secret ending',
  grid: ['CAT', 'O#O', 'WIN'], shaded: [[0, 0]],
  across: [[1, 'Secret </script> clue'], [3, 'Not lose']], down: [[1, 'It moos'], [2, 'Heavy weight']],
};

describe('crossword data', () => {
  it('works out the words from the grid', () => {
    expect(slots(puzzle.grid)).toEqual({
      across: [{ n: 1, row: 0, col: 0, length: 3 }, { n: 3, row: 2, col: 0, length: 3 }],
      down: [{ n: 1, row: 0, col: 0, length: 3 }, { n: 2, row: 0, col: 2, length: 3 }],
    });
    expect(checkCrossword(puzzle).down[1]).toEqual({ n: 2, row: 0, col: 2, length: 3, clue: 'Heavy weight' });
  });
  it('refuses missing or misnumbered clues, a loose opening time and shaded black squares', () => {
    expect(() => checkCrossword({ ...puzzle, across: [[1, 'x']] })).toThrow('needs 2 clues');
    expect(() => checkCrossword({ ...puzzle, across: [[1, 'x'], [2, 'y']] })).toThrow('number 3');
    expect(() => checkCrossword({ ...puzzle, opens: '2026-12-25 04:00' })).toThrow('UTC');
    expect(() => checkCrossword({ ...puzzle, shaded: [[1, 1]] })).toThrow('shaded');
  });
});

it('says how long is left', () => {
  expect(timeLeft(((24 + 20) * 3600 + 11 * 60 + 5) * 1000)).toBe('1 day 20 h 11 min 05 s');
  expect(timeLeft(61_000)).toBe('1 min 01 s');
  expect(timeLeft(-5)).toBe('00 s');
});

const IP = { 'CF-Connecting-IP': '1.2.3.4' };
async function setup(stored: string | null = JSON.stringify(puzzle)) {
  const kv = memoryKV();
  const env: Env = {
    NOTES: kv, MEDIA: memoryR2(), ASSETS: { fetch: async () => new Response('asset') }, NOTES_PATH: '/for-you',
    READER_PASSWORD: 'reader-pw', ADMIN_PASSWORD: 'admin-pw', COOKIE_SECRET: 'test-secret',
  };
  kv.data.set('notes', JSON.stringify([{ date: '2026-12-20', text: 'a note' }]));
  if (stored !== null) kv.data.set('crossword', stored);
  const login = async (path: string, password: string) => (await handleRequest(new Request(`https://x.com/for-you${path}`, {
    method: 'POST', body: new URLSearchParams({ password }), headers: IP,
  }), env, BEFORE)).headers.get('Set-Cookie')!.split(';')[0];
  const reader = await login('/login', 'reader-pw');
  const admin = await login('/admin/login', 'admin-pw');
  const page = async (path: string, cookie: string, when: Date) => {
    const res = await handleRequest(new Request(`https://x.com/for-you${path}`, { headers: { Cookie: cookie, ...IP } }), env, when);
    return { status: res.status, body: await res.text() };
  };
  return { reader, admin, page };
}

describe('the present', () => {
  it('gives nothing away until the very moment it opens', async () => {
    const { reader, page } = await setup();
    for (const path of ['', '/present', '/present?open=1']) {
      const { status, body } = await page(path, reader, BEFORE);
      expect(status).toBe(200);
      expect(body).toContain('A box');
      expect(body).toContain('data-left="1"');
      expect(body).not.toMatch(/secret|crossword|puzzle|across/i);
      expect(body).not.toContain('CAT');
    }
    expect((await page('/present', reader, AT)).body).toContain('Secret title');
    const front = (await page('', reader, AT)).body;
    expect(front).toContain('It is time');
    expect(front).not.toContain('time-left');
  });
  it('keeps clues from closing the data block', async () => {
    const { reader, page } = await setup();
    expect((await page('/present', reader, AT)).body).toContain('Secret \\u003c/script> clue');
  });
  it('asks for a password, and keeps the early look for him', async () => {
    const { reader, admin, page } = await setup();
    expect((await page('/present', '', AT)).body).not.toContain('Secret');
    expect((await page('/admin/present?open=1', reader, BEFORE)).body).not.toContain('Secret');
    expect((await page('/admin/present?open=1', admin, BEFORE)).body).toContain('Secret title');
    expect((await page('/admin/present', admin, BEFORE)).body).not.toContain('Secret');
  });
  it('leaves the notes alone when there is none, or it cannot be read', async () => {
    for (const stored of [null, '{broken']) {
      const { reader, page } = await setup(stored);
      const { status, body } = await page('', reader, BEFORE);
      expect(status).toBe(200);
      expect(body).toContain('a note');
      expect(body).not.toContain('opening-link');
    }
  });
});
