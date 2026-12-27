# Keepsake box Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A keepsake box on the reading room's sideboard that holds whole HTML pages (shown as they are, sandboxed) and films, each opening full screen.

**Architecture:** A new model `worker/keepsake-box.ts` (parse, upsert, move, remove, seen) and views `worker/keepsake-box-views.ts` (sideboard item, box page, item page, admin section), wired into `worker/index.ts` next to the existing keepsake code. Pages live in R2 as `text/html` and are served with a `Content-Security-Policy: sandbox allow-scripts` header into an iframe; films reuse a note's film keys or an upload.

**Tech Stack:** Cloudflare Worker (TypeScript), KV `NOTES`, R2 `MEDIA`, Vitest with `memoryKV`/`memoryR2` from `tests/notes-helpers.ts`, linkedom for view tests.

**Spec:** `docs/superpowers/specs/2026-12-27-keepsake-box-design.md`

## Global Constraints

- The repo is public: no titles, lines, page contents or film names in code, tests or docs. Tests use made-up values.
- Limits: title up to 120 characters, line up to 200, page file `.html` up to 5 MB, film up to 100 MB (MP4 or MOV), still image as photos (10 MB).
- KV keys: `keepsake_box`, `keepsake_box_seen`.
- Routes (reader login): `GET /reading-room/box`, `GET /reading-room/box/<id>`, `GET /reading-room/box/<id>/page`, `POST /reading-room/box/seen`. Admin: `POST /admin/reading-room/box/save`, `/box/delete`, `/box/move`; previews at `GET /admin/reading-room/box` and `/admin/reading-room/box/<id>` (and `/page`).
- Page responses: `Content-Type: text/html; charset=utf-8`, `Content-Security-Policy: sandbox allow-scripts`, `Cache-Control: no-store`, `X-Robots-Tag: noindex, nofollow`, `Referrer-Policy: no-referrer`, `X-Content-Type-Options: nosniff`.
- Existing sessions and CSRF on every POST; text escaped; unknown ids 404.
- Copy: "The keepsake box" on the sideboard, "Back to the reading room" on the box page, "Back to the box" on an item page.

## Review Focus

- A film shared with a note: deleting the note's film or the box item must not retire the file while the other still points to it (test in Task 3).
- A page fetched without a reader session, or with an admin session for a non-preview path, returns 404, never the HTML (test in Task 3).
- The page response must carry the sandbox CSP even on Range or HEAD-like requests, since the iframe is the only thing protecting her session (test in Task 3).
- Corrupt `keepsake_box` JSON: the reading room still renders without the box, and admin refuses to save over it (test in Task 4).
- A page uploaded with `application/octet-stream` and an `.html` name (Windows browsers) is accepted; `.htm` too; anything else is refused (test in Task 1).

---

### Task 1: The model

**Files:**
- Create: `worker/keepsake-box.ts`
- Modify: `worker/media.ts` (add `page` and `film` kinds)
- Test: `tests/notes-keepsake-box.test.ts`, `tests/notes-media.test.ts`

**Interfaces:**
- Produces:
  - `interface BoxItem { id: string; kind: 'page' | 'film'; title: string; line: string; created: string; page?: Attachment; film?: Film }` (`Film` from `worker/notes.ts`).
  - `interface BoxSeen { id: string; at: string }`
  - `parseBox(raw: string | null): BoxItem[]` (throws on invalid or repeated ids; a `page` item needs `page`, a `film` item needs `film`)
  - `parseBoxSeen(raw: string | null): BoxSeen[]` (drops bad rows)
  - `upsertBoxItem(items, item): BoxItem[]` (new goes last, edited keeps its place), `removeBoxItem(items, id)`, `moveBoxItem(items, id, by: -1 | 1)`
  - `boxKeys(items): string[]` (page keys, film keys and posters)
  - `boxUnseen(items, seen): string[]`, `markSeen(seen, id, at): BoxSeen[]` (first time only)
  - `parseBoxForm(get): { draft: { title: string; line: string; kind: 'page' | 'film'; noteDate: string }; error?: string }` with `BOX_INVALID` = `A keepsake needs a title of up to 120 characters, and a line of up to 200.`
  - In `media.ts`: `MediaKind` gains `'page' | 'film'`; `MAX_BYTES.page = 5 MB`, `MAX_BYTES.film = 100 MB`; types `text/html` → `html` (extensions `html`, `htm`), `video/mp4` → `mp4`, `video/quicktime` → `mov`; errors `Page must be an HTML file.` and `Film must be MP4 or MOV.`

- [ ] **Step 1: Write failing tests** in `tests/notes-keepsake-box.test.ts`: `parseBox(null)` is `[]`; a valid page item and film item round-trip; a page item without `page` throws; repeated id throws; `upsertBoxItem` appends new and keeps place on edit; `moveBoxItem` swaps and ignores out-of-range; `boxKeys` lists page key, film key and poster; `boxUnseen` lists unseen ids; `markSeen` keeps the first time; `parseBoxForm` rejects an empty or 121-character title and a 201-character line with `BOX_INVALID`. In `tests/notes-media.test.ts`: `checkFile('page', {name:'a.html', type:'application/octet-stream', size: 10})` is ok with `text/html`; `.htm` ok; `a.pdf` fails with `Page must be an HTML file.`; 6 MB page fails; `checkFile('film', {name:'a.mov', type:'', size:10})` gives `video/quicktime`.
- [ ] **Step 2: Run** `npx vitest run tests/notes-keepsake-box.test.ts tests/notes-media.test.ts`, expect failures for missing module and kinds.
- [ ] **Step 3: Implement** `worker/keepsake-box.ts` following `worker/keepsakes.ts` (same `UUID`, `isTime`, `readList` shape, `oneLine`), and the media kinds. Keep the size error label per kind (`Page`, `Film`).
- [ ] **Step 4: Run** the same command, expect PASS, then `npx vitest run` for the whole suite.
- [ ] **Step 5: Commit** `feat: the keepsake box model`.

### Task 2: Her views

**Files:**
- Create: `worker/keepsake-box-views.ts`
- Modify: `worker/keepsake-views.ts` (sideboard gets the box item), `worker/reading-room-views.ts` (pass `box` through)
- Test: `tests/notes-keepsake-box-views.test.ts`

**Interfaces:**
- Consumes: `BoxItem`, `BoxSeen`, `boxUnseen` from Task 1.
- Produces:
  - `boxSideboardItem({ items, seen, href }): string` (empty string when no items; class `new` while any unseen)
  - `boxPage({ items, seen, back, itemBase, preview }): string` (cards oldest first, each linking to `${itemBase}/${id}`, title and line escaped, `new` on unseen)
  - `boxItemPage({ item, back, pageSrc, mediaBase, seenAction?, csrf? }): string` (page: bar with "Back to the box" and `<iframe src=pageSrc title=item.title>` filling the rest; film: `<video controls playsinline preload="metadata" src poster>`; when `seenAction` and `csrf` are given, a small script POSTs `{ id, csrf, quiet: '1' }` to it on load)
  - `sideboard(...)` gains optional `box?: { items: BoxItem[]; seen: BoxSeen[]; href: string }`, and renders when songs, album or box has anything.

- [ ] **Step 1: Write failing tests**: sideboard shows "The keepsake box" linking to the box page and has `new` while an item is unseen, no `new` once seen, nothing when the box is empty; box page lists cards in stored order with escaped titles (`<b>` shown as text) and "Back to the reading room"; a page item renders an iframe whose `src` is the given `pageSrc` and no `allow-same-origin` anywhere; a film item renders a `video` with `playsinline` and the poster; with no `seenAction`, no script posts anything (preview).
- [ ] **Step 2: Run** `npx vitest run tests/notes-keepsake-box-views.test.ts`, expect FAIL.
- [ ] **Step 3: Implement.** The box looks like a small walnut box with a brass clasp in keeping with `KEEPSAKE_STYLE`; the item page is full screen (`100dvh`), bar 44px, iframe borderless and full width. No page JavaScript beyond the seen POST.
- [ ] **Step 4: Run** the file and the full suite, expect PASS (existing sideboard tests unchanged).
- [ ] **Step 5: Commit** `feat: the keepsake box on the sideboard and its pages`.

### Task 3: Her routes and serving

**Files:**
- Modify: `worker/index.ts` (loaders, routes, `showMedia`, `keysInUse`, `keepsakesWaiting`)
- Test: `tests/notes-keepsake-box-routes.test.ts`

**Interfaces:**
- Consumes: Tasks 1 and 2.
- Produces: `loadBox(kv): Promise<BoxItem[]>`, `loadBoxSeen(kv)`, routes listed in Global Constraints; `keysInUse` includes `boxKeys`; `keepsakesWaiting` true while `boxUnseen` is non-empty.

- [ ] **Step 1: Write failing tests** (seed KV and R2 directly, as `notes-keepsake-routes.test.ts` does): the box page needs the reader login (no cookie gives the login page); a page item's `/page` returns the stored HTML with exactly the headers in Global Constraints; the same `/page` without a session is 404; with a `Range` header it still carries the sandbox CSP; an unknown id is 404 for both item and `/page`; a film item's file is served through the normal media route to the reader; `POST /reading-room/box/seen` with a bad CSRF is 403 and with a good one records the first time only and returns 204 when `quiet=1`; the notes page's reading room link has its dot while an item is unseen and not after; a note whose film is also in the box: saving that note without its film leaves the key out of `trash`.
- [ ] **Step 2: Run** `npx vitest run tests/notes-keepsake-box-routes.test.ts`, expect FAIL.
- [ ] **Step 3: Implement.** Serve pages with a dedicated `servePage(bucket, key)` in `media.ts` that reads the whole object and sets the headers (no Range support needed; ignore the header). In `showMedia`, accept box film and poster keys like songs. Box data that cannot be read: `tryLoad` returns null and the sideboard leaves the box out.
- [ ] **Step 4: Run** the file and the full suite, expect PASS.
- [ ] **Step 5: Commit** `feat: open the keepsake box and its pages`.

### Task 4: Admin

**Files:**
- Modify: `worker/keepsake-box-views.ts` (admin section), `worker/reading-room-views.ts` (include it in the reading room admin), `worker/index.ts` (`boxAction`, admin previews)
- Test: `tests/notes-keepsake-box-routes.test.ts` (admin `describe`), `tests/notes-keepsake-box-views.test.ts`

**Interfaces:**
- Consumes: Tasks 1–3, `storeUpload`, `checkFile`, `retireOrphans`, `keysInUse`.
- Produces: `boxAdmin({ items, seen, notesWithFilms: { date: string }[], action, csrf, editing?, draft?, previewBase }): string`; `boxAction(request, env, cfg, now, 'save' | 'delete' | 'move')`.

- [ ] **Step 1: Write failing tests**: saving a page with title, line and an `.html` file stores it in R2 as `text/html` and appends an item; saving a film by picking a note date copies that note's `video` (key, type, poster) into the item without writing to R2; a film can also be uploaded with an optional still; a new page without a file, or a film with neither note nor file, re-renders with the typed values and the right error at 400; editing replaces the page and sends the old key to `trash`; delete removes the item and its seen row and trashes a page key, but not a film key a note still uses; move up and down reorders; with corrupt `keepsake_box` the admin shows "The keepsake box could not be read." and a save is refused; the admin list shows "Opened 3 Jan, 23:10" or "Not opened yet"; the admin preview pages render without the seen script.
- [ ] **Step 2: Run** the two test files, expect FAIL.
- [ ] **Step 3: Implement** following `keepsakeAction` (load everything first, validate, upload, write KV, then `retireOrphans(env, boxKeys(old), await keysInUse(kv, notes), now)`). The note picker lists only notes with a `video`, newest first, by date.
- [ ] **Step 4: Run** both files and the full suite (`npm test`), expect PASS.
- [ ] **Step 5: Commit** `feat: manage the keepsake box in admin`.

### Task 5: Check on an iPhone-sized WebKit, document, deploy

**Files:**
- Modify: `README.md` (one bullet after the writing desk bullet)

- [ ] **Step 1:** `npx wrangler dev` with local KV seeded with one page that runs a script (writes text into its body) and one film; in Playwright WebKit at 390×844: the box shows on the sideboard with its dot, opens, the page's script runs inside the frame, `document.cookie` inside the frame is empty, "Back to the box" and "Back to the reading room" work, the film plays inline, the dot clears after opening each item, reduced motion still works, and the box page works with JavaScript off.
- [ ] **Step 2:** Add the README bullet: what the box is, its routes, KV keys, that pages are sandboxed, that films may be shared with notes, and "Deploy backups also cover the two keys."
- [ ] **Step 3:** `npm test`, expect all PASS. Commit `docs: the keepsake box`.
- [ ] **Step 4:** Back up KV keys `notes`, `records`, `album`, `plans`, `trash` to `../rolfll-notes-backup/` with today's date, then deploy (push to master, as usual), and check the live reading room loads.
