# Countdown to living together, and archiving the gift

## Why

From a fixed date next summer they live together. The reader's front page should say how many sleeps are left,
as the first thing she sees. Older banners that are done (the gift, our future home) are archived, not deleted,
so the front page stays uncluttered.

## Approaches

- **A big quiet number** (picked): one large number and a short line, at the very top of the front page. Calm,
  clear, fits the paper look.
- A picture that fills up (a house whose windows light): more magical, more work, and competes with the star sky.
- The number plus a progress line: a small step up, but needs a start date that means nothing to her.

## Design

- `worker/countdown.ts`: the date lives in code as `TOGETHER_FROM`. `countdown(today)` returns
  `{ state: 'counting', sleeps }` before the day, `{ state: 'here' }` on the day and the six days after, and
  `null` from then on.
- "Today" is the reader's note day (`noteDay`), the same day the notes and the star sky use.
- Copy: "196" over "sleeps until we live together" ("1 sleep until we live together"). On the day and the week
  after: "Welcome home". No em dashes, nothing about distance or time zones.
- Placement: the first thing in the front page, above the star sky. Also in the admin preview.
- Style: the number in the accent colour, large (clamp), italic caption in the muted colour, centred, with the
  page's existing rise animation (off for reduced motion).

## Archiving the gift

- A KV flag `gift_archived` (`"1"` when archived, absent otherwise). While archived the gift is treated as not
  showing: no banner, her gift pages and photos 404, her saves 404. Everything stays stored; the admin preview
  still works.
- Admin's gift page gets one button: "Archive the gift" or, while archived, "Show the gift again", with a line
  saying it is archived.

## Archiving our future home

- Already possible: the banner switch in admin (`home.on = false`). Pictures, scores and rounds stay.

## Calls made by the builder

- The week of "Welcome home" and the copy are Claude's calls; easy to change.
