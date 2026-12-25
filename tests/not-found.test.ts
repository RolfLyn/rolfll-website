import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { handleRequest } from '../worker/index';
import type { Env } from '../worker/types';

const assets = {
  fetch: async (request: Request) => {
    const { pathname } = new URL(request.url);
    if (pathname === '/404') return new Response('not found page', { headers: { 'Content-Type': 'text/html' } });
    if (pathname === '/works') return new Response('works');
    return new Response(null, { status: 404 });
  },
};
const env = { ASSETS: assets, NOTES_PATH: '/for-you' } as unknown as Env;
const get = (path: string, method = 'GET') =>
  handleRequest(new Request(`https://rolfll.com${path}`, { method }), env, new Date());

describe('unknown addresses', () => {
  it('get the 404 page, with a 404 status', async () => {
    const res = await get('/nope');
    expect(res.status).toBe(404);
    expect(res.headers.get('Content-Type')).toContain('text/html');
    expect(await res.text()).toBe('not found page');
  });

  it('leaves real pages and non-GET requests alone', async () => {
    const page = await get('/works');
    expect(page.status).toBe(200);
    expect(await page.text()).toBe('works');
    expect(await (await get('/nope', 'POST')).text()).toBe('');
  });

  it('builds a 404 page that leads back into the site', () => {
    const html = readFileSync('dist/404.html', 'utf-8');
    expect(html).toContain('This page does not exist.');
    expect(html).toContain('href="/works"');
    // Astro drops a line break before a link, which once ran the words together.
    expect(html.replace(/<[^>]+>/g, "").replace(/\s+/g, " ")).toContain("or go to works, resume or contact.");
    expect(html).not.toContain('—');
  });
});
