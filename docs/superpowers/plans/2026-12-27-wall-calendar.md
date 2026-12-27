# Wall calendar Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A calendar on the reading room wall that opens as a month-by-month calendar of where they are each day, kept up to date by him in admin.

**Architecture:** A pure model `worker/calendar.ts` (parse, validate, day colours, counts, next-together, months) and views `worker/calendar-views.ts` (wall item, calendar page, admin section), wired into `worker/index.ts` like the keepsake box.

**Tech Stack:** Cloudflare Worker (TypeScript), KV `NOTES`, Vitest with `memoryKV`/`memoryR2`.

**Spec:** `docs/superpowers/specs/2031-04-27-wall-calendar-design.md`

## Global Constraints

- The repo is public: tests use made-up plans; no real dates, labels or notes from the chat in code or tests beyond generic examples.
- KV keys: `calendar` (`{ stretches, travel, updated }`), `calendar_seen` (the `updated` string she last saw).
- Kinds: `'sg'` together in Singapore, `'dk'` together in Denmark, `'highlight'` (needs a label). Labels and travel notes up to 80 characters. Dates `YYYY-MM-DD`, real, end ≥ start.
- sg/dk stretches may not overlap each other; highlights may overlap anything.
- "Today" is `noteDay(now, cfg)` (her 4am day).
- Routes: `GET /reading-room/calendar` (reader), `POST /reading-room/calendar/seen`, `GET /admin/reading-room/calendar` (preview), `POST /admin/reading-room/calendar/stretch/save|delete`, `POST /admin/reading-room/calendar/travel/save|delete`.
- Copy: "Together now", "Together again in N days", "Together again tomorrow", "N days together", "Back to the reading room", legend "Together in Singapore", "Together in Denmark", "Apart", "Travel day".
- Colours: coral `#e07a5f`, blue `#3d7ea6`, apart `#efede8`, highlight outline `#c9a227`.

## Review Focus

- A plan entirely in the past or future: the calendar opens on the nearest plan month, the wall line is correct (no "in -3 days") (test in Task 1).
- A travel day with no stretch on either side: coloured apart, not counted as together (test in Task 1).
- Overlapping sg/dk stretches are refused in admin with the typed values kept (test in Task 3).
- `?m=` malformed or out of range shows the nearest plan month, never a 500 (test in Task 2).
- Corrupt `calendar` JSON: room renders without the calendar; admin refuses to save (test in Task 3).

---

### Task 1: The model

**Files:** Create `worker/calendar.ts`; Test `tests/notes-calendar.test.ts`

**Interfaces — Produces:**
- `type StretchKind = 'sg' | 'dk' | 'highlight'`; `interface Stretch { id: string; kind: StretchKind; start: string; end: string; label?: string }`; `interface TravelDay { id: string; date: string; note: string }`; `interface Plan { stretches: Stretch[]; travel: TravelDay[]; updated: string }`
- `parseCalendar(raw: string | null): Plan` (empty plan `{ stretches: [], travel: [], updated: '' }` for null; throws on invalid)
- `type DayLook = { place: 'sg' | 'dk' | 'apart'; travel?: { from: 'sg'|'dk'|'apart'; to: 'sg'|'dk'|'apart'; note: string }; highlight?: string }`
- `dayLook(plan: Plan, date: string): DayLook`
- `isTogether(plan, date): boolean` (sg/dk, or travel day with a together day before or after)
- `daysTogether(plan): number`
- `nextTogether(plan, today): { now: true } | { inDays: number } | null`
- `planMonths(plan): string[]` (`YYYY-MM`, first to last month touched by any stretch or travel day)
- `pickMonth(plan, today, asked: string | null): string`
- `monthNotes(plan, month): { day: string; text: string }[]` (travel notes `"14"`, highlights `"9–15"` or `"30–2"` across months, in date order)
- `checkStretch(plan, draft: { id?: string; kind: string; start: string; end: string; label: string }): { stretch?: Stretch; error?: string }` and `checkTravel(plan, draft: { id?: string; date: string; note: string }): { travel?: TravelDay; error?: string }` with errors `Dates must be real dates, and the end on or after the start.`, `That overlaps another together stretch.`, `A highlight needs a label of up to 80 characters.`, `A travel day needs a date and a note of up to 80 characters.`
- `upsertStretch`, `removeStretch`, `upsertTravel`, `removeTravel` (keep date order; return a new plan with `updated` set by the caller)

- [ ] **Step 1: Write failing tests**, with a made-up plan (sg 2031-05-06..15, dk 2031-05-17..24, highlight 2031-06-09..15 "Holiday", travel 2031-05-05 "Arrive", 2031-05-16 "Fly together", 2031-05-25 "Back"): `dayLook('2031-05-16')` is travel sg→dk with its note; `'2031-05-05'` travel apart→sg; `'2031-05-26'` apart; `'2031-06-11'` apart with highlight "Holiday"; a travel day with no stretches either side is apart→apart and not together; `daysTogether` = 10 + 8 + 3 travel = 21; `nextTogether` on 2031-05-03 → `{ inDays: 2 }` (travel 3rd starts it), on 2031-05-12 → `{ now: true }`, on 2031-06-01 → null; `planMonths` → `['2031-05','2031-06']`; `pickMonth` with today 2031-04-27 → `'2031-05'`, today 2031-07-12 → `'2031-06'`, asked `'2031-06'` → `'2031-06'`, asked `'nonsense'` or `'2030-01'` → nearest; `monthNotes('2031-06')` → `[{ day: '6–12', text: 'Holiday' }]`; `checkStretch` refuses end before start, `2031-06-33`, an sg overlapping the dk stretch, a highlight without label, and accepts a highlight overlapping sg; `parseCalendar(null)` empty; invalid JSON shape throws.
- [ ] **Step 2: Run** `npx vitest run tests/notes-calendar.test.ts`, expect FAIL (module missing).
- [ ] **Step 3: Implement** with plain `YYYY-MM-DD` string arithmetic via `Date.UTC` (no time zones inside the model).
- [ ] **Step 4: Run** the file and the full suite, expect PASS.
- [ ] **Step 5: Commit** `feat: the wall calendar model`.

### Task 2: Her views and routes

**Files:** Create `worker/calendar-views.ts`; Modify `worker/reading-room-views.ts` (wall item above the shelves), `worker/index.ts`; Test `tests/notes-calendar-views.test.ts`, `tests/notes-calendar-routes.test.ts`

**Interfaces:**
- Consumes Task 1.
- Produces: `calendarWallItem({ plan, today, href, isNew }): string` (empty when no stretches); `calendarPage({ plan, today, month, back, monthHref: (m: string) => string, seenAction?, csrf? }): string`; `readingRoomPage` gains `calendar?: { plan: Plan; today: string; href: string; isNew: boolean } | null`; index: `loadCalendar(kv)`, routes in Global Constraints, `keepsakesWaiting` true while `calendar.updated` differs from `calendar_seen` and the plan has stretches.

- [ ] **Step 1: Write failing tests.** Views: wall item shows the month name and "Together again in 2 days" / "Together again tomorrow" / "Together now"; has `new` when `isNew`; empty with no stretches. Page: shows ‹ › links to neighbouring plan months only (no ‹ on the first month), the month title, a cell per day with `class="day sg"`, `dk`, `apart`, travel days `class="day travel"` with `--from`/`--to` colours and a plane, `today` class on today, a gold outline class on highlight days, notes in order, "21 days together", legend; labels escaped. Routes: reader login needed; `?m=2031-06` opens February; `?m=bad` gives 200 and the nearest month; the room shows the wall item linking to `/for-you/reading-room/calendar`; seen POST with bad CSRF 403, good one stores `updated` and 204 with `quiet=1`; notes page link has its dot until seen; corrupt `calendar` leaves the room at 200 without the calendar.
- [ ] **Step 2: Run** both files, expect FAIL.
- [ ] **Step 3: Implement.** Hanging calendar: a nail, a cream paper page with a red top band and the month name, the line under it. Page in the style of his picture (light paper background, sans-serif, week numbers, Monday first). Swipe: a small script that follows `‹`/`›` hrefs on a horizontal swipe over 50px. The page POSTs seen on load when `seenAction` is given.
- [ ] **Step 4: Run** both files and the full suite, expect PASS.
- [ ] **Step 5: Commit** `feat: the wall calendar in the reading room`.

### Task 3: Admin

**Files:** Modify `worker/calendar-views.ts` (`calendarAdmin`), `worker/reading-room-views.ts`, `worker/index.ts` (`calendarAction`, preview); Test `tests/notes-calendar-routes.test.ts`

**Interfaces:** Produces `calendarAdmin({ base, csrf, plan, editingStretch?, editingTravel?, stretchDraft, travelDraft }): string`; `calendarAction(request, env, cfg, now, 'stretch-save' | 'stretch-delete' | 'travel-save' | 'travel-delete')`.

- [ ] **Step 1: Write failing tests:** adding sg, dk, highlight stretches and travel days stores them in date order and sets `updated` to now; an overlapping sg stretch re-renders at 400 with the typed dates and `That overlaps another together stretch.`; editing keeps the id; delete removes; the admin list shows both lists with Edit/Delete; corrupt `calendar` shows `The wall calendar could not be read.` and refuses a save (KV unchanged); the admin preview at `/for-you/admin/reading-room/calendar` renders without a seen action; the admin room preview's wall item links to the admin preview.
- [ ] **Step 2: Run**, expect FAIL.
- [ ] **Step 3: Implement** following `boxAction` (load first, validate, write, redirect to `#calendar`).
- [ ] **Step 4: Run** the file and `npm test`, expect PASS.
- [ ] **Step 5: Commit** `feat: manage the wall calendar in admin`.

### Task 4: Phone check, docs, deploy

- [ ] **Step 1:** Local `wrangler dev` with a seeded plan; at 390×844: wall item, opening, flipping with ‹ › and swipe, today ring, travel split, notes, legend, dot clears.
- [ ] **Step 2:** README bullet after the keepsake box (routes, keys, "Deploy backups also cover the two keys."). Commit `docs: the wall calendar`.
- [ ] **Step 3:** After the user's go-ahead: back up KV, merge, `npm test`, push, then enter the real plan as data.
