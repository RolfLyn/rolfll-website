# The wall calendar: design

A calendar hanging on the reading room's wall. Tapped, it opens as a month-by-month calendar she flips through, showing where the two of them are each day: together in Singapore, together in Denmark, apart, travel days and highlights. He keeps it up to date in admin.

The repo is public. Stretches, labels and notes live only in KV.

## Why

He made their travel plan as a picture and sends a new one every time plans change. He wants it to live in the room as something he controls, and that she can look at any time to see when they are together next and the months ahead.

## Approaches

- **Plan as data, drawn by the Worker (chosen).** Stretches and travel days in KV, rendered server-side like the shelf and the desk. Counts and "today" are worked out, nothing is redrawn by hand.
- **Upload a picture of the calendar.** Fast, but it is exactly the remaking he wants to stop. Rejected.
- **A hand-made page in the keepsake box.** Looks like anything he wants, but every change means editing HTML. Rejected.

## Her side

- **On the wall.** Above the shelf: a small hanging calendar (a nail, a paper calendar page) showing the current month's name and one line:
  - "Together now" while today is inside a together stretch (or a travel day between two together stretches);
  - otherwise "Together again in N days" (N = days until the next together stretch starts; "tomorrow" for 1);
  - nothing extra when no together stretch is ahead.
  - A dot while the plan has changed since she last opened the calendar.
  - Not shown when the plan has no stretches.
- **Opening it** (`<base>/reading-room/calendar`, reader login): full page, "Back to the reading room" at the top, a header with "N days together" (all together days in the plan, including travel days that start or end a together stretch) and the plan's overall date ranges.
  - Opens on the current month (or the plan's first month if the plan starts later, or its last month if it has ended). `?m=YYYY-MM` picks a month; ‹ and › flip one month, and swiping left or right does the same with JavaScript. Flipping goes from the plan's first month to its last.
  - A month grid in the look of his picture: week numbers, Monday first, a cell per day coloured coral (together in Singapore), blue (together in Denmark), pale grey (apart); highlight days get a gold outline; travel days are split corner to corner between the colour before and after, with a small plane. Today is ringed.
  - Under the grid, that month's notes in date order: travel days with their note, and highlights with their label and date range ("9–15 Holiday").
  - A legend at the bottom.
  - Opening the calendar records that she has seen the current plan (background POST, also done on load without JavaScript by the page itself), which clears the dot.

## Admin

In the reading room admin, a "Wall calendar" section:
- **Stretches:** type (together in Singapore, together in Denmark, highlight), start date, end date, and for a highlight a label (up to 80 characters). Stretches may not overlap each other, except highlights, which may overlap anything.
- **Travel days:** a date and a note (up to 80 characters).
- **List** of both in date order with Edit and Delete; validation errors keep what was typed.
- **Preview** of the calendar at `<base>/admin/reading-room/calendar`, recording nothing.

## Storage

- `calendar`: `{ stretches: [{ id, kind: 'sg' | 'dk' | 'highlight', start: 'YYYY-MM-DD', end: 'YYYY-MM-DD', label? }], travel: [{ id, date: 'YYYY-MM-DD', note }], updated }`.
- `calendar_seen`: the `updated` value she last saw.
- Deploy backups also cover the two keys.

## Days and time

- "Today" is her day: the notes site's existing 4am day in her time zone (`noteDay`).
- A travel day's colours come from the day before and the day after it (apart if neither is together). A travel day counts as together when the day before or after is together.

## Safety and edge cases

- Existing sessions and CSRF on every POST; text escaped; unknown ids 404; dates must be real dates and end on or after start.
- Unreadable calendar data: the calendar is left off the wall and the room still works; admin says it could not be read and refuses to save over it.
- `?m=` outside the plan's months or malformed: shows the nearest month in the plan.

## First contents

His current plan, entered as data after deploy (in KV only).

## Left to the builder

The exact look of the hanging calendar and the month grid (matching his picture's colours: coral `#e07a5f`-ish, blue `#3d7ea6`-ish, pale grey, gold outline), swipe handling, admin layout, and the tests (model: colours per day, counts, next-together; views; routes; then a phone-size browser check).
