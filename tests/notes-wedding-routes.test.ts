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

describe('saving', () => {
  const W = (kv: { data: Map<string, string> }, who: 'reader' | 'admin') => parseWeddingLog(kv.data.get(`wedding_${who}`) ?? null);
  async function both() {
    const s = await setup();
    return { ...s, rc: await s.csrf('/wedding', s.reader), ac: await s.csrf('/admin/wedding', s.admin) };
  }
  const addAs = async (s: Awaited<ReturnType<typeof both>>, who: 'reader' | 'admin', fields: Record<string, string> = {}) => {
    const res = await s.post(who === 'reader' ? '/wedding/save' : '/admin/wedding/save', who === 'reader' ? s.reader : s.admin,
      { csrf: who === 'reader' ? s.rc : s.ac, do: 'add-idea', tab: 'venue', topic: 'venue', title: 'A barn', ...fields });
    return { res, id: W(s.kv, who).ideas.at(-1)?.id ?? '' };
  };

  it('adds an idea and shows it to both', async () => {
    const s = await both();
    const { res, id } = await addAs(s, 'reader', { note: 'by the water' });
    expect(res.status).toBe(303);
    expect(res.headers.get('Location')).toBe(`/for-you/wedding?tab=venue#idea-${id}`);
    expect((await s.page('/admin/wedding?tab=venue', s.admin)).body).toContain('A barn');
    expect((await s.page('/wedding?tab=venue', s.reader)).body).toContain('by the water');
  });

  it('reader save leaves the admin log byte-identical', async () => {
    const s = await both();
    const { id } = await addAs(s, 'admin');
    await s.post('/admin/wedding/save', s.admin, { csrf: s.ac, do: 'comment', id, text: 'his', tab: 'venue' });
    const before = s.kv.data.get('wedding_admin');
    for (const fields of <Record<string, string>[]>[
      { do: 'react', id, value: 'love' }, { do: 'flag', id, on: '1' }, { do: 'comment', id, text: 'hers' },
      { do: 'edit-idea', id, topic: 'venue', title: 'Renamed' }, { do: 'remove', id },
    ]) {
      await s.post('/wedding/save', s.reader, { csrf: s.rc, tab: 'venue', ...fields });
      expect(s.kv.data.get('wedding_admin')).toBe(before);
    }
    expect(W(s.kv, 'reader').gone).toEqual([id]);
  });

  it('needs two loves before choosing', async () => {
    const s = await both();
    const { id } = await addAs(s, 'reader');
    await s.post('/wedding/save', s.reader, { csrf: s.rc, do: 'react', id, value: 'love', tab: 'venue' });
    expect((await s.post('/wedding/save', s.reader, { csrf: s.rc, do: 'choose', id, on: '1', tab: 'venue' })).status).toBe(400);
    await s.post('/admin/wedding/save', s.admin, { csrf: s.ac, do: 'react', id, value: 'love', tab: 'venue' });
    expect((await s.post('/wedding/save', s.reader, { csrf: s.rc, do: 'choose', id, on: '1', tab: 'venue' })).status).toBe(303);
    expect((await s.page('/admin/wedding', s.admin)).body).toContain('Our wedding so far');
    await s.post('/wedding/save', s.reader, { csrf: s.rc, do: 'react', id, value: 'clear', tab: 'venue' });
    expect((await s.page('/admin/wedding', s.admin)).body).not.toContain('Our wedding so far');
  });

  it('refuses without the token and when not logged in', async () => {
    const s = await both();
    expect((await s.post('/wedding/save', s.reader, { csrf: 'nope', do: 'add-idea', topic: 'venue', title: 'x' })).status).toBe(403);
    expect((await s.post('/admin/wedding/save', s.admin, { csrf: s.rc, do: 'add-idea', topic: 'venue', title: 'x' })).status).toBe(403);
    const anon = await s.post('/wedding/save', '', { csrf: s.rc, do: 'add-idea', topic: 'venue', title: 'x' });
    expect(anon.status).toBe(303);
    expect(W(s.kv, 'reader').ideas).toEqual([]);
  });

  it('refuses a link that is not a web address and keeps the typed title', async () => {
    const s = await both();
    const { res } = await addAs(s, 'reader', { title: 'Keep me', link: 'javascript:alert(1)' });
    expect(res.status).toBe(400);
    const body = await res.text();
    expect(body).toContain('A link needs to start with https:// or http://.');
    expect(body).toContain('value="Keep me"');
    expect(W(s.kv, 'reader').ideas).toEqual([]);
  });

  it('either can remove an idea, and its comments go with it', async () => {
    const s = await both();
    const { id } = await addAs(s, 'reader');
    await s.post('/wedding/save', s.reader, { csrf: s.rc, do: 'comment', id, text: 'a comment here', tab: 'venue' });
    await s.post('/admin/wedding/save', s.admin, { csrf: s.ac, do: 'remove', id, tab: 'venue' });
    const body = (await s.page('/wedding?tab=venue', s.reader)).body;
    expect(body).not.toContain('A barn');
    expect(body).not.toContain('a comment here');
  });

  it('only removes your own comments, and 404s on things that are not there', async () => {
    const s = await both();
    const { id } = await addAs(s, 'reader');
    await s.post('/wedding/save', s.reader, { csrf: s.rc, do: 'comment', id, text: 'mine', tab: 'venue' });
    const cid = W(s.kv, 'reader').comments[0].id;
    expect((await s.post('/admin/wedding/save', s.admin, { csrf: s.ac, do: 'uncomment', id: cid, tab: 'venue' })).status).toBe(404);
    expect((await s.post('/wedding/save', s.reader, { csrf: s.rc, do: 'uncomment', id: cid, tab: 'venue' })).status).toBe(303);
    expect((await s.post('/wedding/save', s.reader, { csrf: s.rc, do: 'react', id: A, value: 'love', tab: 'venue' })).status).toBe(404);
    expect((await s.post('/wedding/save', s.reader, { csrf: s.rc, do: 'nonsense', id, tab: 'venue' })).status).toBe(400);
  });
});

describe('photos', () => {
  const JPEG = () => new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3])], 'barn.jpg', { type: 'image/jpeg' });
  async function withPhoto() {
    const s = await setup();
    const rc = await s.csrf('/wedding', s.reader);
    const ac = await s.csrf('/admin/wedding', s.admin);
    await s.post('/wedding/save', s.reader, { csrf: rc, do: 'add-idea', tab: 'venue', topic: 'venue', title: 'A barn', photo: JPEG() });
    const saved = parseWeddingLog(s.kv.data.get('wedding_reader') ?? null).ideas[0];
    return { ...s, rc, ac, saved };
  }

  it('stores a photo with an idea and serves it to both', async () => {
    const { media, reader, admin, page, saved } = await withPhoto();
    expect(saved.photo?.type).toBe('image/jpeg');
    expect(media.objects.has(saved.photo!.key)).toBe(true);
    expect((await page(`/media/${saved.photo!.key}`, reader)).status).toBe(200);
    expect((await page(`/admin/media/${saved.photo!.key}`, admin)).status).toBe(200);
    expect((await page('/wedding?tab=venue', reader)).body).toContain(`src="/for-you/media/${saved.photo!.key}"`);
  });

  it('refuses a too-big or wrong-type photo, keeps the typed title, stores nothing', async () => {
    const s = await setup();
    const rc = await s.csrf('/wedding', s.reader);
    const big = new File([new Uint8Array(10 * 1024 * 1024 + 1)], 'big.jpg', { type: 'image/jpeg' });
    const odd = new File([new Uint8Array([1, 2, 3])], 'thing.pdf', { type: 'application/pdf' });
    for (const photo of [big, odd]) {
      const res = await s.post('/wedding/save', s.reader, { csrf: rc, do: 'add-idea', tab: 'venue', topic: 'venue', title: 'Keep this title', photo });
      expect(res.status).toBe(400);
      expect(await res.text()).toContain('value="Keep this title"');
    }
    expect(s.media.objects.size).toBe(0);
    expect(parseWeddingLog(s.kv.data.get('wedding_reader') ?? null).ideas).toEqual([]);
  });

  it('keeps the photo on an edit without a new one, and retires it when replaced or removed', async () => {
    const s = await withPhoto();
    const id = s.saved.id;
    const old = s.saved.photo!.key;
    await s.post('/admin/wedding/save', s.admin, { csrf: s.ac, do: 'edit-idea', id, tab: 'venue', topic: 'venue', title: 'Still a barn' });
    let body = (await s.page('/wedding?tab=venue', s.reader)).body;
    expect(body).toContain('Still a barn');
    expect(body).toContain(old);
    await s.post('/admin/wedding/save', s.admin, { csrf: s.ac, do: 'edit-idea', id, tab: 'venue', topic: 'venue', title: 'New photo', photo: JPEG() });
    body = (await s.page('/wedding?tab=venue', s.reader)).body;
    expect(body).not.toContain(old);
    expect(s.kv.data.get('trash') ?? '').toContain(old);
    const second = parseWeddingLog(s.kv.data.get('wedding_admin') ?? null).ideaEdits[0].photo!.key;
    await s.post('/wedding/save', s.reader, { csrf: s.rc, do: 'edit-idea', id, tab: 'venue', topic: 'venue', title: 'No photo', 'remove-photo': '1' });
    body = (await s.page('/wedding?tab=venue', s.reader)).body;
    expect(body).not.toContain(second);
    expect(s.kv.data.get('trash') ?? '').toContain(second);
  });

  it('retires the photo when the idea is removed', async () => {
    const s = await withPhoto();
    await s.post('/admin/wedding/save', s.admin, { csrf: s.ac, do: 'remove', id: s.saved.id, tab: 'venue' });
    expect(s.kv.data.get('trash') ?? '').toContain(s.saved.photo!.key);
    expect((await s.page(`/media/${s.saved.photo!.key}`, s.reader)).status).toBe(404);
  });

  it('does not serve a photo to someone not logged in', async () => {
    const { page, saved } = await withPhoto();
    expect((await page(`/media/${saved.photo!.key}`, '')).status).toBe(404);
  });
});

describe('guests, topics and groups', () => {
  async function ready() {
    const s = await setup();
    const rc = await s.csrf('/wedding', s.reader);
    const ac = await s.csrf('/admin/wedding', s.admin);
    const her = (fields: Record<string, string>) => s.post('/wedding/save', s.reader, { csrf: rc, tab: 'guests', ...fields });
    const him = (fields: Record<string, string>) => s.post('/admin/wedding/save', s.admin, { csrf: ac, tab: 'guests', ...fields });
    const settings = () => JSON.parse(s.kv.data.get('wedding_settings') ?? 'null');
    return { ...s, her, him, settings };
  }

  it('adds and edits a guest and counts them', async () => {
    const s = await ready();
    const res = await s.her({ do: 'add-guest', name: 'A Guest', group: 'friends', side: 'hers', sure: 'hope', note: '' });
    expect(res.status).toBe(303);
    expect(res.headers.get('Location')).toBe('/for-you/wedding?tab=guests');
    await s.him({ do: 'add-guest', name: 'B Guest', group: 'family', side: 'his', sure: 'must', note: 'plus one?' });
    const id = parseWeddingLog(s.kv.data.get('wedding_reader') ?? null).guests[0].id;
    await s.him({ do: 'edit-guest', id, name: 'A Guest', group: 'friends', side: 'both', sure: 'must', note: '' });
    const body = (await s.page('/wedding?tab=guests', s.reader)).body;
    expect(body).toContain('2 guests: 1 his, 0 hers, 1 both. 2 must, 0 hope, 0 maybe.');
    expect(body).toContain('plus one?');
  });

  it('refuses an unknown group on a guest, keeping what was typed', async () => {
    const s = await ready();
    const res = await s.her({ do: 'add-guest', name: 'Keep Name', group: 'nope', side: 'hers', sure: 'hope' });
    expect(res.status).toBe(400);
    expect(await res.text()).toContain('value="Keep Name"');
    expect((await s.her({ do: 'edit-guest', id: A, name: 'x', group: 'friends', side: 'hers', sure: 'hope' })).status).toBe(404);
  });

  it('adds, renames and removes a topic, but not one with ideas', async () => {
    const s = await ready();
    expect((await s.her({ do: 'topic-add', name: 'The cake' })).status).toBe(303);
    const cake = s.settings().topics.at(-1);
    expect(cake.name).toBe('The cake');
    expect(cake.id).toMatch(/^the-cake-[a-z0-9]{4}$/);
    await s.him({ do: 'topic-rename', id: cake.id, name: 'Cake' });
    expect(s.settings().topics.at(-1).name).toBe('Cake');
    await s.her({ do: 'add-idea', topic: 'venue', title: 'A barn' });
    const refused = await s.her({ do: 'topic-remove', id: 'venue' });
    expect(refused.status).toBe(400);
    expect(await refused.text()).toContain('Move or remove its ideas first.');
    expect((await s.him({ do: 'topic-remove', id: cake.id })).status).toBe(303);
    expect(s.settings().topics.some((t: { id: string }) => t.id === cake.id)).toBe(false);
    expect((await s.her({ do: 'topic-rename', id: 'nope', name: 'x' })).status).toBe(404);
    expect((await s.her({ do: 'topic-add', name: '   ' })).status).toBe(400);
  });

  it('will not remove a group in use, or the last topic or group', async () => {
    const s = await ready();
    await s.her({ do: 'add-guest', name: 'A', group: 'friends', side: 'hers', sure: 'hope' });
    expect((await s.her({ do: 'group-remove', id: 'friends' })).status).toBe(400);
    for (const id of ['family', 'work', 'other']) expect((await s.her({ do: 'group-remove', id })).status).toBe(303);
    s.kv.data.set('wedding_settings', JSON.stringify({ topics: [{ id: 'venue', name: 'Venue' }], groups: [{ id: 'friends', name: 'Friends' }] }));
    expect((await s.her({ do: 'topic-remove', id: 'venue' })).status).toBe(400);
    await s.her({ do: 'remove', id: parseWeddingLog(s.kv.data.get('wedding_reader') ?? null).guests[0].id });
    expect((await s.her({ do: 'group-remove', id: 'friends' })).status).toBe(400);
  });
});

describe('after the review', () => {
  it('only writes "seen" when there is something new, and a failed write never breaks the page', async () => {
    const s = await setup();
    expect((await s.page('/wedding', s.reader)).status).toBe(200);
    expect(s.kv.data.has('wedding_reader')).toBe(false);
    s.kv.data.set('wedding_admin', JSON.stringify(addIdea(EMPTY_WEDDING_LOG, idea(A))));
    const put = s.kv.put.bind(s.kv);
    s.kv.put = async (key: string, value: string) => { if (key === 'wedding_reader') throw new Error('429'); return put(key, value); };
    const res = await s.page('/wedding', s.reader);
    expect(res.status).toBe(200);
    expect(res.body).toContain('class="idea new"');
  });

  it('shows why choosing did not work', async () => {
    const s = await setup();
    const rc = await s.csrf('/wedding', s.reader);
    await s.post('/wedding/save', s.reader, { csrf: rc, do: 'add-idea', tab: 'venue', topic: 'venue', title: 'A barn' });
    const id = parseWeddingLog(s.kv.data.get('wedding_reader') ?? null).ideas[0].id;
    const res = await s.post('/wedding/save', s.reader, { csrf: rc, do: 'choose', id, on: '1', tab: 'venue' });
    expect(res.status).toBe(400);
    expect(await res.text()).toContain('An idea can be chosen once you both love it.');
  });
});
