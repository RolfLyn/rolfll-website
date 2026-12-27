import { escapeHtml } from './html';
import { shell, READER_FONTS, formatStamp } from './views';
import { boxUnseen, type BoxItem, type BoxSeen, type BoxDraft, type BoxKind } from './keepsake-box';
import { KEEPSAKE_LIMITS } from './keepsakes';

// The keepsake box: its place on the sideboard, the open box, and each keepsake full screen.

/** Styles for the box on the sideboard; added to the sideboard's own style. */
export const BOX_ITEM_STYLE = `
.keep-item.box .chest { position: relative; display: block; width: 78%; margin: 0 auto; aspect-ratio: 1.45; }
.chest .lid { position: absolute; left: 0; right: 0; top: 0; height: 38%; border-radius: 6px 6px 2px 2px; background: linear-gradient(#8e6444, #6b4a30); box-shadow: inset 0 0 0 2px rgba(255, 255, 255, 0.07), 0 2px 0 #3b281a; }
.chest .body { position: absolute; left: 2%; right: 2%; top: 38%; bottom: 0; border-radius: 2px 2px 5px 5px; background: linear-gradient(#6b4a30, #4f3522); box-shadow: inset 0 0 0 2px rgba(255, 255, 255, 0.05), 0 4px 10px rgba(0, 0, 0, 0.45); }
.chest .clasp { position: absolute; left: 50%; top: 30%; width: 13%; height: 22%; transform: translateX(-50%); border-radius: 2px 2px 40% 40%; background: linear-gradient(#e9c98b, #a9844c); box-shadow: 0 1px 2px rgba(0, 0, 0, 0.5); }
`;

export function boxSideboardItem({ items, seen, href }: { items: BoxItem[]; seen: BoxSeen[]; href: string }): string {
  if (!items.length) return '';
  const isNew = boxUnseen(items, seen).length > 0;
  return `<a class="keep-item box${isNew ? ' new' : ''}" href="${escapeHtml(href)}"><span class="chest"><span class="lid"></span><span class="body"></span><span class="clasp"></span></span><span class="name">The keepsake box</span></a>`;
}

const BOX_STYLE = `
body { margin: 0; min-height: 100vh; background: radial-gradient(ellipse at 50% 0%, #4a3324, #241810 70%); color: #efe2cc; font-family: 'Cormorant Garamond', Georgia, serif; }
main { max-width: 34rem; margin: 0 auto; padding: 1.4rem 1rem calc(2rem + env(safe-area-inset-bottom, 0px)); }
.top a { color: #e6d3b3; font-style: italic; font-size: 1.1rem; }
h1 { margin: 1.2rem 0 1.4rem; font-weight: 500; font-size: 2rem; text-align: center; }
.inside { padding: 1rem; border-radius: 10px; background: linear-gradient(#5c3f2a, #3f2b1d); box-shadow: inset 0 0 0 3px rgba(233, 201, 139, 0.25), inset 0 8px 18px rgba(0, 0, 0, 0.45); }
.card { display: block; margin: 0 0 0.8rem; padding: 0.9rem 1rem; border-radius: 6px; background: #fbf5ea; color: #3a2e28; text-decoration: none; box-shadow: 0 3px 8px rgba(0, 0, 0, 0.35); animation: rise 0.4s ease-out both; }
.card:last-child { margin-bottom: 0; }
.card b { display: block; font-weight: 600; font-size: 1.25rem; }
.card small { display: block; margin-top: 0.2rem; font-size: 1.05rem; font-style: italic; color: #6f5f52; }
.card .kind { float: right; font-size: 0.95rem; color: #a08a74; }
.card.new b::after { content: ''; display: inline-block; width: 0.42rem; height: 0.42rem; margin-left: 0.45rem; border-radius: 50%; background: #d9a441; box-shadow: 0 0 6px #f2c879; vertical-align: middle; }
.card:focus-visible, .top a:focus-visible { outline: 2px solid #f0d29a; outline-offset: 3px; }
@keyframes rise { from { opacity: 0; transform: translateY(8px); } }
@media (prefers-reduced-motion: reduce) { .card { animation: none; } }
`;

export function boxPage({ items, seen, back, itemBase }: { items: BoxItem[]; seen: BoxSeen[]; back: string; itemBase: string }): string {
  const unseen = boxUnseen(items, seen);
  const cards = items.map((i) => `<a class="card${unseen.includes(i.id) ? ' new' : ''}" href="${escapeHtml(`${itemBase}/${i.id}`)}"><span class="kind">${i.kind === 'film' ? 'Film' : 'Page'}</span><b>${escapeHtml(i.title)}</b>${i.line ? `<small>${escapeHtml(i.line)}</small>` : ''}</a>`).join('\n');
  return shell('The keepsake box', BOX_STYLE, `<main>
<div class="top"><a href="${escapeHtml(back)}">Back to the reading room</a></div>
<h1>The keepsake box</h1>
<div class="inside">
${cards || '<p>Nothing in the box yet.</p>'}
</div>
</main>`, READER_FONTS);
}

const ITEM_STYLE = `
html, body { margin: 0; height: 100%; background: #1a120c; }
body { font-family: 'Cormorant Garamond', Georgia, serif; }
main { display: flex; flex-direction: column; height: 100vh; height: 100dvh; }
.bar { flex: 0 0 44px; display: flex; align-items: center; justify-content: space-between; gap: 1rem; padding: 0 1rem; padding-top: env(safe-area-inset-top, 0px); background: #2b1d13; color: #e6d3b3; }
.bar a { color: #e6d3b3; font-style: italic; font-size: 1.1rem; white-space: nowrap; }
.bar span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 1rem; color: #b9a283; }
.bar a:focus-visible { outline: 2px solid #f0d29a; outline-offset: 3px; }
iframe { flex: 1 1 auto; width: 100%; border: 0; background: #fff; }
.film { flex: 1 1 auto; display: flex; align-items: center; justify-content: center; min-height: 0; }
video { width: 100%; max-height: 100%; background: #000; }
`;

const SEEN_SCRIPT = `<script>
(function () {
  var b = document.querySelector('[data-seen]');
  if (!b) return;
  var body = new URLSearchParams({ id: b.getAttribute('data-id'), csrf: b.getAttribute('data-csrf'), quiet: '1' });
  try { fetch(b.getAttribute('data-seen'), { method: 'POST', body: body, credentials: 'same-origin' }).catch(function () {}); } catch (e) {}
})();
</script>`;

export function boxItemPage({ item, back, pageSrc, mediaBase, seenAction, csrf }: {
  item: BoxItem; back: string; pageSrc: string; mediaBase: string;
  /** Her page records the first opening; a preview leaves these out. */
  seenAction?: string; csrf?: string;
}): string {
  const recording = seenAction && csrf
    ? ` data-seen="${escapeHtml(seenAction)}" data-id="${escapeHtml(item.id)}" data-csrf="${escapeHtml(csrf)}"`
    : '';
  const film = item.film;
  const content = item.kind === 'film' && film
    ? `<div class="film"><video controls playsinline preload="metadata"${film.poster ? ` poster="${escapeHtml(`${mediaBase}/${film.poster}`)}"` : ''} src="${escapeHtml(`${mediaBase}/${film.key}`)}"></video></div>`
    : `<iframe src="${escapeHtml(pageSrc)}" title="${escapeHtml(item.title)}"></iframe>`;
  return shell(item.title, ITEM_STYLE, `<div class="bar"${recording}><a href="${escapeHtml(back)}">Back to the box</a><span>${escapeHtml(item.title)}</span></div>
${content}${recording ? `\n${SEEN_SCRIPT}` : ''}`, READER_FONTS);
}

/** His section in the reading room admin: add a page or a film, and the list with up, down, edit and delete. */
export function boxAdmin(d: {
  base: string; csrf: string; items: BoxItem[]; seen: BoxSeen[];
  /** Dates of notes that have a film, newest first. */
  filmNotes: string[];
  draft: BoxDraft; editing?: BoxItem;
}): string {
  const csrf = `<input type="hidden" name="csrf" value="${escapeHtml(d.csrf)}">`;
  const at = (path: string) => escapeHtml(`${d.base}/admin/reading-room${path}`);
  const hidden = (name: string, value: string) => `<input type="hidden" name="${name}" value="${escapeHtml(value)}">`;
  const rows = d.items.map((i, n) => {
    const when = d.seen.find((s) => s.id === i.id)?.at;
    return `<li>
  <div class="meta">
    <span>${i.kind === 'film' ? 'Film' : 'Page'} · ${when ? `Opened ${escapeHtml(formatStamp(when))}` : 'Not opened yet'}</span>
    <span class="actions">
      <a href="${at(`/box/${i.id}`)}">Preview</a>
      <a href="${at(`?box=${i.id}#box`)}">Edit</a>
      ${n > 0 ? `<form method="post" action="${at('/box/move')}">${csrf}${hidden('id', i.id)}${hidden('by', '-1')}<button type="submit">Up</button></form>` : ''}
      ${n < d.items.length - 1 ? `<form method="post" action="${at('/box/move')}">${csrf}${hidden('id', i.id)}${hidden('by', '1')}<button type="submit">Down</button></form>` : ''}
      <form method="post" action="${at('/box/delete')}" onsubmit="return confirm('Delete this keepsake?')">${csrf}${hidden('id', i.id)}<button type="submit">Delete</button></form>
    </span>
  </div>
  <p class="text"><strong>${escapeHtml(i.title)}</strong>${i.line ? ` · ${escapeHtml(i.line)}` : ''}</p>
</li>`;
  }).join('\n');
  const e = d.editing;
  const kind = e?.kind ?? d.draft.kind;
  const checked = (k: BoxKind) => (kind === k ? ' checked' : '');
  const options = d.filmNotes.map((date) => `<option value="${escapeHtml(date)}"${d.draft.noteDate === date ? ' selected' : ''}>${escapeHtml(date)}</option>`).join('');
  return `
<h2 id="box">${e ? 'Edit keepsake' : 'Add to the keepsake box'}</h2>
<p><a href="${at('/box')}">Preview the box</a></p>
<form class="write" method="post" enctype="multipart/form-data" action="${at('/box/save')}">
  ${csrf}
  ${e ? hidden('id', e.id) + hidden('kind', e.kind) : `<p><label><input type="radio" name="kind" value="page"${checked('page')}> A page</label> <label><input type="radio" name="kind" value="film"${checked('film')}> A film</label></p>`}
  <input name="title" maxlength="${KEEPSAKE_LIMITS.title}" required placeholder="Title" value="${escapeHtml(d.draft.title)}">
  <input name="line" maxlength="${KEEPSAKE_LIMITS.line}" placeholder="A line from you (optional)" value="${escapeHtml(d.draft.line)}">
  ${kind === 'page' || !e ? `<label class="file">Page (HTML)<input type="file" name="file" accept=".html,.htm,text/html"></label>
  <p class="hint">A whole page, shown as it is. Up to 5 MB.${e ? ' Leave empty to keep the current page.' : ''}</p>` : ''}
  ${kind === 'film' || !e ? `<label>Film from a note <select name="noteDate"><option value="">None</option>${options}</select></label>
  <label class="file">Or upload a film<input type="file" name="film" accept="video/mp4,video/quicktime,.mp4,.mov"></label>
  <label class="file">Still before it plays (optional)<input type="file" name="poster" accept="image/*"></label>
  <p class="hint">MP4 or MOV, up to 50 MB. Bigger films: put them in a daily note and pick that note here.${e ? ' Leave everything empty to keep the current film.' : ''}</p>` : ''}
  <button type="submit">Save</button>
</form>
<h2>The keepsake box</h2>
<ul>${rows || '<li>Nothing in the box yet.</li>'}</ul>`;
}
