# Wedding Planner (stage 1) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A shared wedding page ("Our wedding") behind a third door on her notes page, where both of them add ideas by topic, react, comment, flag things to talk about, mark ideas chosen, and keep a rough guest list.

**Architecture:** Same pattern as "Our list": each person writes only their own log in KV (`wedding_reader`, `wedding_admin`), shared topics and groups live in `wedding_settings`, and a pure merge builds the view. Server-rendered pages with plain forms (no JS needed); photos go to R2 through the existing upload, serving and trash helpers. Reader page at `/wedding`, his at `/admin/wedding`; same view, `me` differs.

**Tech Stack:** Cloudflare Worker (TypeScript), KV binding NOTES, R2 binding MEDIA, vitest.

**Spec:** `docs/superpowers/specs/2026-12-31-wedding-planner-design.md`

## Global Constraints

- Public repo: no names, ideas, guests or photos in code, tests or commits. Test data is made up.
- Stage 2 fields (price, RSVP, budget, dates) are not added, not even as empty fields.
- Nothing about the ring or the proposal.
- Copy: plain, warm, no em dashes. Labels from the spec: door "Our wedding"; reactions "Love", "Maybe", "Not for us"; summary "Our wedding so far"; strip "To talk about"; sureness "Must", "Hope", "Maybe"; sides his, hers, both.
- Starting topics, in order: Venue, Feel of the day, Colours, Flowers, Food and drink, Music, What we wear, The children, Everything else.
- Starting guest groups: Family, Friends, Work, Other.
- Must work fully in iPhone Safari: photo input `accept="image/*"` (Safari then hands over JPEG); colour swatches via `<input type="color">`.
- A reader request never writes `wedding_admin` and an admin request never writes `wedding_reader`.
- Follow existing helpers: `readerSession`/`adminSession`, `verifyCsrf`/`csrfToken`, `readForm`/`field`, `checkFile('photo', …)`, `storeUpload`, `retireOrphans`, `keysInUse`, `tryLoad`, `shell` + `READER_FONTS`, `escapeHtml`.
- Line endings in the working copy are CRLF: edit with the Edit tool, or normalise in scripts.

## Review Focus

1. **Both editing at once from stale reads.** Each write touches only the writer's own log; a delete or edit by one never drops the other's ideas, reactions or comments. (Task 5 test: `reader save leaves the admin log byte-identical`.)
2. **A link that isn't a web address.** `javascript:` or `data:` links are refused; only `http://` and `https://` are stored, and rendered with `rel="noopener"`. (Task 1 test.)
3. **An idea whose topic was removed** (a stale read during topic removal) still shows, in the last topic, never vanishes. (Task 2 test.)
4. **A reaction changed after Chosen.** If either stops loving it, it leaves "Our wedding so far" by itself. (Task 2 test.)
5. **A too-big or wrong-type photo.** A friendly error, the typed title and note kept in the form, nothing stored in R2 or KV. (Task 6 test.)

---

### Task 1: The model: logs, settings, forms

**Files:**
- Create: `worker/wedding.ts`
- Test: `tests/notes-wedding.test.ts`

**Interfaces:**
- Produces (all exported from `worker/wedding.ts`):
  - `type Person = 'reader' | 'admin'` (re-export from `./list`)
  - `type Reaction = 'love' | 'maybe' | 'no'`, `type Side = 'his' | 'hers' | 'both'`, `type Sure = 'must' | 'hope' | 'maybe'`
  - `interface Idea { id: string; topic: string; title: string; note: string; link: string; photo?: Attachment; colours: string[]; at: string }` (`Attachment` from `./notes`)
  - `interface Guest { id: string; name: string; group: string; side: Side; sure: Sure; note: string; at: string }`
  - `interface Toggle { idea: string; on: boolean; at: string }`
  - `interface WeddingLog { ideas: Idea[]; ideaEdits: Idea[]; reactions: { idea: string; value: Reaction; at: string }[]; comments: { id: string; idea: string; text: string; at: string }[]; flags: Toggle[]; chosen: Toggle[]; guests: Guest[]; guestEdits: Guest[]; gone: string[]; seen: string }`
  - `interface Named { id: string; name: string }`, `interface WeddingSettings { topics: Named[]; groups: Named[] }`
  - `EMPTY_WEDDING_LOG`, `DEFAULT_WEDDING_SETTINGS` (ids are slugs: `venue`, `feel`, `colours`, `flowers`, `food`, `music`, `wear`, `children`, `else`; groups `family`, `friends`, `work`, `other`)
  - `WEDDING_LIMITS = { title: 100, note: 1000, link: 500, name: 80, comment: 1000, colours: 6, ideasPerPerson: 500, guestsPerPerson: 400, commentsPerIdea: 200, topics: 30, groups: 20 }`
  - `parseWeddingLog(raw: string | null): WeddingLog` and `parseWeddingSettings(raw: string | null): WeddingSettings`: null gives the empty/default value; anything malformed throws (like `parseLog`).
  - Pure updates, each returning a new log: `addIdea`, `editIdea` (one edit per id, replaces earlier), `react(log, idea, value | null, at)` (null clears), `addComment`, `removeComment`, `toggle(log, 'flags' | 'chosen', idea, on, at)` (one per idea), `addGuest`, `editGuest`, `removeThing(log, id)` (drops own idea/guest and its edits, reactions, comments, toggles; adds id to `gone`), `markSeen`.
  - `parseIdeaForm(get: (name: string) => string, settings: WeddingSettings): { draft: IdeaDraft; error?: string }` with `IdeaDraft = Omit<Idea, 'id' | 'at' | 'photo'>`; colours come from fields `colour1`..`colour6`, kept only when not empty and matching `/^#[0-9a-f]{6}$/i`, lowercased.
  - `parseGuestForm(get, settings): { draft: GuestDraft; error?: string }`, `GuestDraft = Omit<Guest, 'id' | 'at'>`.
  - `parseName(value: string): string | null` (trimmed, 1..80 chars) for topic and group names.

- [ ] **Step 1: Write the failing tests**

```ts
describe('wedding forms', () => {
  const s = DEFAULT_WEDDING_SETTINGS;
  const f = (o: Record<string, string>) => (n: string) => o[n] ?? '';
  it('reads an idea', () => {
    expect(parseIdeaForm(f({ topic: 'colours', title: ' Sage ', note: 'n', link: 'https://e.com/x', colour1: '#A3B18A', colour2: 'nope' }), s))
      .toEqual({ draft: { topic: 'colours', title: 'Sage', note: 'n', link: 'https://e.com/x', colours: ['#a3b18a'] } });
  });
  it('refuses a missing title, an unknown topic and a link that is not a web address', () => {
    expect(parseIdeaForm(f({ topic: 'venue', title: '' }), s).error).toBeTruthy();
    expect(parseIdeaForm(f({ topic: 'nope', title: 'x' }), s).error).toBeTruthy();
    for (const link of ['javascript:alert(1)', 'data:text/html,x', 'ftp://x']) {
      expect(parseIdeaForm(f({ topic: 'venue', title: 'x', link }), s).error).toBeTruthy();
    }
  });
  it('reads a guest and refuses an unknown side, sureness or group', () => {
    expect(parseGuestForm(f({ name: 'A Guest', group: 'friends', side: 'both', sure: 'hope', note: '' }), s))
      .toEqual({ draft: { name: 'A Guest', group: 'friends', side: 'both', sure: 'hope', note: '' } });
    expect(parseGuestForm(f({ name: 'A', group: 'friends', side: 'x', sure: 'hope' }), s).error).toBeTruthy();
    expect(parseGuestForm(f({ name: 'A', group: 'nope', side: 'his', sure: 'hope' }), s).error).toBeTruthy();
  });
});
describe('wedding logs', () => {
  it('starts empty and with the starting topics', () => {
    expect(parseWeddingLog(null)).toEqual(EMPTY_WEDDING_LOG);
    expect(parseWeddingSettings(null).topics.map((t) => t.name)).toEqual(['Venue', 'Feel of the day', 'Colours', 'Flowers', 'Food and drink', 'Music', 'What we wear', 'The children', 'Everything else']);
    expect(parseWeddingSettings(null).groups.map((g) => g.name)).toEqual(['Family', 'Friends', 'Work', 'Other']);
  });
  it('round-trips and refuses broken data', () => {
    const log = addIdea(EMPTY_WEDDING_LOG, idea('a'));
    expect(parseWeddingLog(JSON.stringify(log))).toEqual(log);
    expect(() => parseWeddingLog('{"ideas":3}')).toThrow();
    expect(() => parseWeddingSettings('{"topics":[]}')).toThrow();
  });
  it('keeps one reaction and one toggle per idea, and clears a reaction with null', () => {
    let log = react(react(EMPTY_WEDDING_LOG, 'a', 'maybe', T1), 'a', 'love', T2);
    expect(log.reactions).toEqual([{ idea: 'a', value: 'love', at: T2 }]);
    expect(react(log, 'a', null, T3).reactions).toEqual([]);
    log = toggle(toggle(log, 'flags', 'a', true, T1), 'flags', 'a', false, T2);
    expect(log.flags).toEqual([{ idea: 'a', on: false, at: T2 }]);
  });
  it('removes an idea with everything attached to it', () => {
    let log = addIdea(EMPTY_WEDDING_LOG, idea('a'));
    log = addComment(react(toggle(log, 'flags', 'a', true, T1), 'a', 'love', T1), { id: 'c', idea: 'a', text: 'x', at: T1 });
    expect(removeThing(log, 'a')).toMatchObject({ ideas: [], reactions: [], comments: [], flags: [], gone: ['a'] });
  });
});
```
(`idea(id)` is a local helper returning a valid `Idea` in topic `venue`; `T1 < T2 < T3` are ISO strings.)

- [ ] **Step 2: Run it to make sure it fails**

Run: `npx vitest run tests/notes-wedding.test.ts`
Expected: FAIL, cannot import from `../worker/wedding`.

- [ ] **Step 3: Implement `worker/wedding.ts`** per the Interfaces block. Validation mirrors `worker/list.ts` (type guards that throw `Error('Stored wedding data is invalid')`). Links: empty, or `new URL(link)` with protocol `http:` or `https:`, max 500 chars. Error copy, one line each, plain: e.g. "An idea needs a title of up to 100 characters.", "A link needs to start with https:// or http://.".

- [ ] **Step 4: Run it to make sure it passes**

Run: `npx vitest run tests/notes-wedding.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add worker/wedding.ts tests/notes-wedding.test.ts
git commit -m "feat: the wedding planner model"
```

### Task 2: Merging both logs into one view

**Files:**
- Modify: `worker/wedding.ts`
- Test: `tests/notes-wedding.test.ts`

**Interfaces:**
- Consumes: Task 1 types.
- Produces:
  - `interface ViewIdea extends Idea { author: Person; reactions: Partial<Record<Person, Reaction>>; comments: { id: string; text: string; at: string; author: Person }[]; flagged: boolean; chosen: boolean; canChoose: boolean; isNew: boolean }`
  - `interface ViewGuest extends Guest { author: Person; isNew: boolean }`
  - `interface WeddingView { topics: (Named & { ideas: ViewIdea[]; newCount: number })[]; chosen: ViewIdea[]; talk: ViewIdea[]; guests: ViewGuest[]; counts: { total: number; his: number; hers: number; both: number; must: number; hope: number; maybe: number }; newCount: number }`
  - `mergeWedding(logs: Record<Person, WeddingLog>, settings: WeddingSettings, me: Person): WeddingView`

Rules the tests pin:
- An idea or guest is gone if its id is in either log's `gone`.
- The newest edit across both logs (by `at`) wins over the original.
- `flagged` / `chosen`: the newest toggle across both logs decides.
- `canChoose` is true only when both reactions are `love`; `chosen` is `toggle && canChoose`, so changing a reaction away from love drops it from `chosen` by itself.
- `isNew`: added (or last edited) by the other person after `logs[me].seen`. Comments by the other person after `seen` also make the idea new.
- Ideas whose topic is not in settings go in the last topic. Ideas within a topic are newest first; `chosen` and `talk` are in topic order.
- Guests sorted by name (locale compare); `counts` cover all guests.

- [ ] **Step 1: Write the failing tests**: `it('drops ideas either of them deleted')`, `it('lets the newest edit win, from either side')`, `it('needs two loves to choose, and unchooses when a love goes')`, `it('flags and unflags with the newest toggle from either side')`, `it('shows what the other added since I last looked as new, not my own')`, `it('puts an idea whose topic was removed in the last topic')`, `it('counts guests by side and sureness')`. Each builds two logs with Task 1's functions and asserts on `mergeWedding(...)` fields named above, e.g.:

```ts
const reader = react(addIdea(EMPTY_WEDDING_LOG, idea('a')), 'a', 'love', T1);
let admin = toggle(react(EMPTY_WEDDING_LOG, 'a', 'love', T1), 'chosen', 'a', true, T2);
expect(mergeWedding({ reader, admin }, DEFAULT_WEDDING_SETTINGS, 'reader').chosen.map((i) => i.id)).toEqual(['a']);
admin = react(admin, 'a', 'maybe', T3);
expect(mergeWedding({ reader, admin }, DEFAULT_WEDDING_SETTINGS, 'reader').chosen).toEqual([]);
```

- [ ] **Step 2: Run**: `npx vitest run tests/notes-wedding.test.ts`. Expected: FAIL, `mergeWedding` not exported.
- [ ] **Step 3: Implement `mergeWedding`** per the rules.
- [ ] **Step 4: Run**: same command. Expected: PASS.
- [ ] **Step 5: Commit**: `git commit -m "feat: merge both wedding logs into one view"`

### Task 3: The page

**Files:**
- Create: `worker/wedding-views.ts`
- Test: `tests/notes-wedding-views.test.ts`

**Interfaces:**
- Consumes: `WeddingView`, `WeddingSettings`, `Person` from Task 1–2; `shell`, `READER_FONTS` from `./views`; `escapeHtml` from `./html`.
- Produces: `weddingPage(d: { view: WeddingView; settings: WeddingSettings; me: Person; names: Record<Person, string>; tab: string; action: string; home: string; back: string; mediaBase: string; csrf: string; error?: string; draft?: Record<string, string> }): string` where `tab` is a topic id or `'guests'`.

What the page shows, top to bottom:
1. Title "Our wedding", a Back link to `back`.
2. "Our wedding so far": the chosen ideas as small cards (title, photo thumbnail, palette). Hidden when empty.
3. "To talk about": the flagged ideas as a strip of titles linking to `?tab=<topic>#idea-<id>`. Hidden when empty.
4. Tabs: one per topic (with a dot when `newCount > 0`), then "Guests". Tabs are links `?tab=<id>`; they wrap on a phone.
5. For a topic tab: an "Add an idea" `<details>` form (`enctype="multipart/form-data"`, fields `title`, `note`, `link`, `photo` with `accept="image/*"`, and for the Colours topic six `<input type="color">` named `colour1`..`colour6` each with a "use" checkbox, since a colour input always has a value; only checked ones are sent as colours). Then each idea as a card with id `idea-<id>`: photo, title, note, link (`rel="noopener" target="_blank"`), palette swatches, who added it ("Added by <name>"), both reactions, three reaction buttons (current one pressed, `aria-pressed`), a "To talk about" toggle button, a "Choose" button shown only when `canChoose` (label "Chosen" when chosen, which unchooses), comments with an add-comment form, and Edit (a `<details>` with the same fields, plus "Remove the photo") and Remove buttons. Remove asks with `onclick="return confirm(...)"`.
6. For the Guests tab: counts line ("12 guests: 5 his, 4 hers, 3 both. 8 must, 3 hope, 1 maybe."), an "Add a guest" form (name, group select, side select with the two names and "Both", sureness select, note), then guests grouped by group, each with side, sureness, note, Edit and Remove.
7. A small "Topics and groups" `<details>` at the bottom: rename, add, remove (remove buttons only on empty topics/groups).
Every form posts to `action` with hidden `csrf`, `do`, `tab`, and `id` where needed. `error` shows at the top of the open form, with `draft` values refilled.
Look: warm and quiet, matching her page (cream and deep green or the site's existing palette; Cormorant Garamond via `READER_FONTS`); big tap targets (min 44px) for the iPhone.

- [ ] **Step 1: Write the failing tests**: `it('escapes everything she or he typed')` (title `<b>x</b>` appears as `&lt;b&gt;x&lt;/b&gt;`), `it('shows the choose button only after two loves')`, `it('hides the summary and the strip when empty')`, `it('marks new ideas and tabs with a dot')`, `it('shows guest counts')`, `it('offers remove only on empty topics')`, `it('keeps the typed values after an error')`.
- [ ] **Step 2: Run**: `npx vitest run tests/notes-wedding-views.test.ts`. Expected: FAIL, module missing.
- [ ] **Step 3: Implement `weddingPage`.**
- [ ] **Step 4: Run**: same command. Expected: PASS.
- [ ] **Step 5: Commit**: `git commit -m "feat: the wedding planner page"`

### Task 4: Routes for showing the page, the door and his link

**Files:**
- Modify: `worker/index.ts`, `worker/views.ts`
- Test: `tests/notes-wedding-routes.test.ts`

**Interfaces:**
- Consumes: Tasks 1–3.
- Produces in `worker/index.ts`: `WEDDING_KEY: Record<Person, string> = { reader: 'wedding_reader', admin: 'wedding_admin' }`, `WEDDING_SETTINGS_KEY = 'wedding_settings'`, `loadWedding(kv): Promise<{ logs: Record<Person, WeddingLog>; settings: WeddingSettings }>` (throws on corrupt data), `weddingPaths(cfg, me) => { home, action, back }` (reader: `/wedding`, `/wedding/save`, back `cfg.base`; admin: `/admin/wedding`, `/admin/wedding/save`, back `/admin`), `renderWedding(kv, cfg, me, session, { tab, error?, draft? }, status?)`, `showWedding(request, kv, cfg, now, url, me)`.
- `readerPage` gains `wedding?: { href: string; unread: boolean }`, rendered as a third link in the bottom section beside the reading room, same style as `.reading-link`, with a ring-free icon (two small interlinked hearts or a flower, inline SVG like `BOOK_ICON`), text "Our wedding", `class="unread"` when unread.
- Names: from the list settings (`readerName`, `adminName`) when readable, else "Her" and "Him".

Behaviour:
- `GET /wedding` (reader) and `GET /admin/wedding` (admin) show the page; without a session, the matching login page.
- Showing the page renders with the stored `seen`, then stores `markSeen(log, now)` in the viewer's own log only.
- The door's `unread` is `mergeWedding(...).newCount > 0` for the reader; if the wedding data can't be read, the door still shows without a dot. The door shows always, also when empty, so she can start.
- The admin page's link line gains "Our wedding" (with the same dot rule for him).
- Corrupt wedding data: a plain error page with a Back link and status 500; the rest of her page is unaffected.

- [ ] **Step 1: Write the failing tests**: `it('shows the door on her page, with a dot when he added something new')`, `it('shows the page to her and to him, and asks for a password otherwise')`, `it('marks seen in the viewer's own log only')`, `it('keeps her page working when the wedding data is broken')`. Setup like `tests/notes-crossword.test.ts` (memory KV, logins).
- [ ] **Step 2: Run**: `npx vitest run tests/notes-wedding-routes.test.ts`. Expected: FAIL (404 on `/wedding`).
- [ ] **Step 3: Implement** the keys, loaders, routes in the router switch, the door and the admin link.
- [ ] **Step 4: Run**: same, then `npx vitest run`. Expected: PASS, whole suite green.
- [ ] **Step 5: Commit**: `git commit -m "feat: the door to our wedding, and showing the page"`

### Task 5: Saving ideas, reactions, comments, flags and choices

**Files:**
- Modify: `worker/index.ts`
- Test: `tests/notes-wedding-routes.test.ts`

**Interfaces:**
- Consumes: Tasks 1–4.
- Produces: `weddingAction(request, env, cfg, now, me)` on `POST /wedding/save` and `POST /admin/wedding/save`, switching on field `do`:
  - `add-idea` (refuse past `ideasPerPerson`), `edit-idea`, `remove` (idea or guest id; either person may remove anything, like the list)
  - `react` with `value` in `love|maybe|no|clear`
  - `comment` (refuse past `commentsPerIdea`), `uncomment` (own comments only)
  - `flag` and `choose` with `on` `1|0`; `choose` with `on=1` returns 400 unless `canChoose`
- Each action: session check (redirect to login), `verifyCsrf` (403 with `errorPage(EXPIRED)`), load (corrupt data: 500 before any write), act on the merged view to find the target (404 when missing), write only `WEDDING_KEY[me]`, then redirect to `home?tab=<tab>#idea-<id>`. Errors re-render with status 400, the error and the draft.
- Photos are Task 6; in this task `add-idea` and `edit-idea` ignore the `photo` field.

- [ ] **Step 1: Write the failing tests**: `it('adds an idea and shows it to both')`, `it('reader save leaves the admin log byte-identical')` (snapshot `kv.data.get('wedding_admin')` before and after each reader action), `it('needs two loves before choosing')`, `it('refuses without the token and when not logged in')`, `it('refuses a link that is not a web address and keeps the typed title')`, `it('either can remove an idea, and its comments go with it')`.
- [ ] **Step 2: Run**: `npx vitest run tests/notes-wedding-routes.test.ts`. Expected: FAIL (404 on save).
- [ ] **Step 3: Implement `weddingAction`** for these `do` values.
- [ ] **Step 4: Run**: same, then `npx vitest run`. Expected: PASS.
- [ ] **Step 5: Commit**: `git commit -m "feat: saving wedding ideas, reactions and choices"`

### Task 6: Photos

**Files:**
- Modify: `worker/index.ts`, `worker/wedding.ts`
- Test: `tests/notes-wedding-routes.test.ts`

**Interfaces:**
- Consumes: `checkFile`, `storeUpload`, `retireOrphans`, `keysInUse`, `showMedia`.
- Produces: `weddingKeys(logs: Record<Person, WeddingLog>): string[]` in `worker/wedding.ts` (every `photo.key` in ideas and ideaEdits of both logs, including removed-but-not-yet-merged ones; keys of ideas listed in `gone` are left out).

Behaviour:
- `add-idea` and `edit-idea` accept an optional `photo` file: `checkFile('photo', file)` first; on failure re-render 400 with the error and draft, and store nothing. On success `storeUpload` and set `photo`.
- `edit-idea` without a new file keeps the current photo; with `remove-photo=1` drops it.
- After an edit that replaced or removed a photo, and after `remove`, call `retireOrphans(env, [oldKeys], await keysInUse(...), now)`.
- `keysInUse` includes `weddingKeys` (via `tryLoad`, so unreadable wedding data never retires anything).
- `showMedia` serves a key in `weddingKeys` to either session, with the normal cache.

- [ ] **Step 1: Write the failing tests**: `it('stores a photo with an idea and serves it to both')`, `it('refuses a too-big or wrong-type photo, keeps the typed title, stores nothing')` (check R2 is empty and KV log unchanged), `it('replacing a photo retires the old one')`, `it('does not serve a photo to someone not logged in')`.
- [ ] **Step 2: Run**: `npx vitest run tests/notes-wedding-routes.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run**: same, then `npx vitest run`. Expected: PASS.
- [ ] **Step 5: Commit**: `git commit -m "feat: photos on wedding ideas"`

### Task 7: Guests, topics and groups

**Files:**
- Modify: `worker/index.ts`
- Test: `tests/notes-wedding-routes.test.ts`

**Interfaces:**
- Consumes: Tasks 1–5.
- Produces more `do` values in `weddingAction`:
  - `add-guest` (refuse past `guestsPerPerson`), `edit-guest`; removal uses `remove`.
  - `topic-add`, `topic-rename`, `topic-remove`, `group-add`, `group-rename`, `group-remove`: write `WEDDING_SETTINGS_KEY`. New ids are a slug of the name plus a short random suffix (`/^[a-z0-9-]{1,40}$/`). Remove is refused (400, "Move or remove its ideas first." / "Move or remove its guests first.") while the merged view has anything in it; at least one topic and one group must stay; refuse past `topics` / `groups` limits.

- [ ] **Step 1: Write the failing tests**: `it('adds and edits a guest and counts them')`, `it('adds, renames and removes a topic, but not one with ideas')`, `it('will not remove the last topic or group')`, `it('refuses an unknown group on a guest')`.
- [ ] **Step 2: Run**: `npx vitest run tests/notes-wedding-routes.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run**: same, then `npx vitest run` and `npx tsc --noEmit -p .` (only the 8 known errors in tests remain).
- [ ] **Step 5: Commit**: `git commit -m "feat: the wedding guest list, topics and groups"`

### Task 8: See it working, then ship

- [ ] **Step 1:** Run the worker locally (`npx wrangler dev` with local KV) and drive it with Playwright at an iPhone viewport (390×844, touch): add an idea with a photo and a palette, react from both logins, choose, flag, add guests, rename a topic. Screenshot the page for the summary and a topic. Close every browser context; stop the dev server.
- [ ] **Step 2:** Fix anything that looks wrong on the phone (tap targets, wrapping tabs, photo sizes), with a test where it's behaviour.
- [ ] **Step 3:** Ask him before pushing and deploying. Then: back up KV, `git push`, `npx astro build && npx wrangler deploy`, check the site returns 200 and `/wedding` asks for a password when logged out.
