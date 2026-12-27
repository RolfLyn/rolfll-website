import { escapeHtml } from './html';
import { shell, READER_FONTS } from './views';
import { boxUnseen, type BoxItem, type BoxSeen } from './keepsake-box';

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
body { display: flex; flex-direction: column; height: 100dvh; font-family: 'Cormorant Garamond', Georgia, serif; }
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
