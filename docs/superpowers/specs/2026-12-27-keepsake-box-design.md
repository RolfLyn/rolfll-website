# The keepsake box: design

A small box on the reading room's sideboard, next to the album, holding things he made for her that don't fit the shelf, the record player, the album or the writing desk: whole web pages he made (with their own scripts, pictures and animation), and films. Each opens full screen with a way back to the room.

The repo is public. Titles, lines, pages and films live only in KV and R2.

## Why

Some of the most important things he has given her are self-contained HTML pages and a film. Turned into Markdown they lose what makes them special, and today they only live in a chat or in one day's note.

## Approaches

- **Show each page as it is, in a sandboxed frame (chosen).** The page is stored in R2 and served by the Worker behind her login, with a `Content-Security-Policy: sandbox allow-scripts` header so its scripts run without access to the site's cookies or session. Nothing about the page has to change.
- **Rebuild each page as a native view.** Fits the room's code, but every page needs rewriting by hand and loses its own design. Rejected.
- **Host the pages on a separate subdomain.** Strong isolation, but new hosting, login and deploys for very little gain over the sandbox header. Rejected.

## Her side

- **The box.** On the sideboard next to the album: a small wooden box. A dot on it, and on the reading room link under today's note, while any item has never been opened. The box always shows once it holds anything; with nothing in it, it is not shown.
- **Opening the box** (`<base>/reading-room/box`, reader login): the lid opens to the items, oldest first, each a card with its title and his line. "Back to the reading room" at the top.
- **A page** (`<base>/reading-room/box/<id>`): full screen, a slim bar at the top with "Back to the box", and the page filling the rest in a frame. The frame's source is `<base>/reading-room/box/<id>/page`, served from R2 as `text/html` with the sandbox header, `no-store` and the usual page headers. Scripts run; the page cannot reach the site.
- **A film** (`<base>/reading-room/box/<id>`): full screen, the same bar, the film with its still before it plays, playing inline on iPhone (`playsinline`). Range requests as for other media.
- Opening an item the first time records it as seen (background POST), which clears its dot.

## Admin

In the reading room admin, a "Keepsake box" section:
- **Add a page:** title (up to 120 characters), an optional line (up to 200), and an `.html` file (up to 5 MB).
- **Add a film:** title, line, and either a daily note that already has a film (pick it from a list of notes with films; the box points to the same files, nothing is copied) or an uploaded film and optional still.
- **List** in order with Up and Down, Edit (title, line, replace the file) and Delete, plus when she first opened each item.
- **Preview** of the box and of each item, which records nothing.

## Storage

- `keepsake_box`: `[{ id, kind: 'page' | 'film', title, line, created, page?: { key, type }, film?: { key, type, poster? } }]`.
- `keepsake_box_seen`: `[{ id, at }]`.
- Files are in R2 and count as in use for the media clean-up. A film shared with a note stays as long as either still points to it. A replaced or deleted page goes to the 24-hour trash; a deleted film goes there only if no note uses it.
- Deploy backups also cover the two keys.

## Safety and edge cases

- Existing sessions and CSRF on every POST; text escaped; unknown ids 404; page files only served to the reader session or the admin.
- The sandbox header means pages run in an opaque origin: no cookies, no storage shared with the site, no same-origin requests. Pages may load web fonts and their own inline data.
- Unreadable box data: the box is left off the sideboard and the room still works; admin says it could not be read and refuses to save over it.

## The first contents (entered as data, not in the repo)

His love letter (rebuilt from its PDF as a page with its charts), two pages he made earlier, and the Christmas film already in a daily note.

## Left to the builder

The box's look (in keeping with the walnut room and the sideboard), card layout, exact admin layout, and the test list (model, views and routes test-first, then WebKit at iPhone size: box, dot, a page running its script inside the sandbox, the film playing inline, back links, preview, no JavaScript).
