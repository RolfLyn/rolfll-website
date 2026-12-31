# The wedding planner: design

## Intent

A shared place on the private notes page where the two of them plan their wedding together. Right now they are past dreaming but not ready for money: an engagement is close, and they want to gather ideas, react to each other's, and start a rough guest list. It must grow into a real planner (venues with prices, RSVPs, a budget, deadlines) without a rebuild, because that step is coming soon.

It should feel like theirs and like the rest of her page: warm, personal, easy from her iPhone. Not like admin software.

## Where it lives

A third door in the bottom section of her page, next to the reading room and after dark: **"Our wedding"** (working name, easy to change). It is its own page, `/<notes path>/wedding`, behind her normal login. He uses the very same page from his admin login; the page knows who is looking and labels everything with who added it. There is no separate admin version of the planner. His admin page gets a link to it.

## Stage 1: what gets built now

### Ideas
- Ideas sit under **topics**. Starting topics: Venue, Feel of the day, Colours, Flowers, Food and drink, Music, What we wear, The children, Everything else. Either of them can add, rename or remove a topic (a topic with ideas in it can't be removed until it is empty).
- An idea has: a title, an optional note, an optional photo, an optional link. Photos come straight from the iPhone photo picker (screenshots from Instagram or Pinterest are the main case). Who added it and when is shown.
- **Colours** ideas can also carry up to six colour swatches (picked with the phone's colour picker), shown as a little palette.
- **Reactions:** each of them can mark any idea Love, Maybe, or Not for us. Both reactions show on the idea.
- **Comments** on an idea, like "Our list".
- **To talk about:** either of them can flag an idea for their next call. A strip at the top of the page shows everything flagged; unflagging is one tap.
- **Chosen:** when both have marked an idea Love, it can be marked Chosen. Chosen ideas collect in an "Our wedding so far" summary at the top: the day, building up.
- A dot on the door (and on each topic) shows what the other person added since you last looked, like the reading room.

### Guest list
- A guest has: a name, a group (Family, Friends, Work, Other, editable), whose side (his, hers, both), an optional note, and Must / Hope / Maybe for how sure they are.
- Counts at the top: total, and by side and sureness. No RSVPs, addresses or plus-ones yet.
- The children belong in it naturally: they can be added as guests, and the starting topic "The children" is for ideas about a role for each of them on the day.

## Stage 2: designed for now, built later

A switch in his admin, **"Start the real planning"**, turns on the practical fields. Until then none of this shows, and no field exists in the data for it. When it is on:
- Venue ideas gain price, capacity, contact and dates they have free.
- Guests gain RSVP, plus-one, address, dietary needs.
- A budget appears: lines with an estimate and an actual, by topic.
- A wedding date can be set, and a checklist with due dates counts toward it.

Stage 1 must store things so that these can be added as optional fields on the same records, with nothing to migrate.

## Goals
- Both can add and react from their phones in seconds.
- Nothing either of them does can undo or overwrite the other's work, even when both edit at the same time.
- It grows into real planning without starting over.

## Non-goals (for now)
- Anything about the ring or the proposal.
- Anything guests see: no public RSVP site, no invitations.
- Money: no prices or budget until stage 2.

## Anti-goals
- Feeling like a spreadsheet or a to-do app at stage 1.
- Anything that emphasises the distance or the time difference.
- Losing an idea or a photo.

## Constraints
- The repo is public: no names, ideas, guests or photos in it, ever. All content lives in KV and R2.
- Same stack as the rest: the Cloudflare Worker, KV for data, R2 for photos (private, served through the worker like the album), vitest tests, server-rendered pages with small scripts.
- She uses only an iPhone (Safari); it must work fully there. iPhone photos may be HEIC: the photo picker usually hands Safari a JPEG, but uploads must accept what the album accepts and be checked the same way.
- Two people editing: follow the "Our list" pattern. Each person writes only their own log (ideas they added, their edits, reactions, comments, deletions, flags, last seen), and the page merges both logs. Topics and groups are shared settings with one key, like the list's settings.
- Photos removed from the planner are retired the same way as other media, and the planner's keys count as "in use" so nothing is cleaned up by mistake.
- Copy: plain, warm, no em dashes.
- Back up before any live data change; included in the existing backup script's sweep of all keys.

## Approaches considered
1. **Built into the site like the reading room (chosen).** Same login and look, private photos, per-person logs so two people can't clash, grows into stage 2 by adding fields. Most building; delivered in stages.
2. **One single page saving everything as one file.** Quicker and allows drag-around boards, but two people editing at once can wipe out each other's changes, which gets riskier as planning becomes real.
3. **Link to an existing wedding app.** Least building, mature, but leaves her page, needs other accounts, and doesn't feel like theirs.

He picked 1.

## Calls made by the designer (not decided by him)
- The door name "Our wedding", the starting topics and guest groups.
- One page for both of them, rather than an admin version for him.
- Reactions as Love / Maybe / Not for us, and Chosen needing both Loves.
- Guest sureness as Must / Hope / Maybe.
- Stage 2 behind a switch only he flips.

## Left to the builder
- Page layout within the site's existing look, and how topics are navigated on a phone (tabs or a list of topics).
- Limits (lengths, counts per person), following the list's limits.
- Exact KV key names.
