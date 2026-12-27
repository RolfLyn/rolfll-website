import { escapeHtml } from './html';
import { shell } from './views';
import {
  addDays, dayLook, daysTogether, monthNotes, nextTogether, planMonths, togetherRuns, TEXT_MAX,
  type Plan, type Place, type Stretch, type TravelDay,
} from './calendar';

// The wall calendar: the little calendar hanging in the room, the calendar she flips through, and his admin section.

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const monthName = (m: string) => MONTHS[Number(m.slice(5, 7)) - 1];
const monthTitle = (m: string) => `${monthName(m)} ${m.slice(0, 4)}`;

function wallLine(plan: Plan, today: string): string {
  const next = nextTogether(plan, today);
  if (!next) return '';
  if ('now' in next) return 'Together now';
  return next.inDays === 1 ? 'Together again tomorrow' : `Together again in ${next.inDays} days`;
}

/** Styles for the calendar on the wall; added to the room's own style. */
export const WALL_STYLE = `
.wall { display: flex; justify-content: center; margin: 0.4rem 0 1.6rem; }
.wall-cal { position: relative; display: block; width: 8.5rem; padding-top: 0.9rem; color: #3a2e28; text-align: center; text-decoration: none; -webkit-tap-highlight-color: transparent; }
.wall-cal .nail { position: absolute; left: 50%; top: 0; width: 0.5rem; height: 0.5rem; transform: translateX(-50%); border-radius: 50%; background: radial-gradient(circle at 35% 35%, #d9d2c5, #6d655b); box-shadow: 0 1px 2px rgba(0, 0, 0, 0.6); }
.wall-cal .string { position: absolute; left: 50%; top: 0.3rem; width: 3.4rem; height: 1rem; transform: translateX(-50%); border: 1px solid rgba(230, 211, 179, 0.5); border-bottom: 0; border-radius: 50% 50% 0 0 / 100% 100% 0 0; }
.wall-cal .sheet-page { display: block; border-radius: 3px; background: #fbf8f1; box-shadow: 0 6px 14px rgba(0, 0, 0, 0.45); overflow: hidden; transform: rotate(-1.5deg); }
.wall-cal .band { display: block; padding: 0.25rem 0; background: #e07a5f; color: #fff; font-size: 0.95rem; letter-spacing: 0.04em; }
.wall-cal .dots { display: grid; grid-template-columns: repeat(7, 1fr); gap: 2px; padding: 0.45rem 0.5rem 0.2rem; }
.wall-cal .dots i { display: block; aspect-ratio: 1; border-radius: 1px; background: #e6e1d8; }
.wall-cal .dots i.s { background: #e07a5f; } .wall-cal .dots i.d { background: #3d7ea6; }
.wall-cal .line { display: block; padding: 0.15rem 0.3rem 0.45rem; font-size: 0.9rem; font-style: italic; }
.wall-cal.new .band::after { content: ''; display: inline-block; width: 0.4rem; height: 0.4rem; margin-left: 0.4rem; border-radius: 50%; background: #fff3c4; box-shadow: 0 0 6px #fff3c4; vertical-align: middle; }
.wall-cal:focus-visible { outline: 2px solid #f0d29a; outline-offset: 4px; }
`;

export function calendarWallItem({ plan, today, href, isNew }: { plan: Plan; today: string; href: string; isNew: boolean }): string {
  if (!plan.stretches.length) return '';
  const month = today.slice(0, 7);
  const first = `${month}-01`;
  const dots: string[] = [];
  for (let d = first; d.startsWith(month); d = addDays(d, 1)) {
    const place = dayLook(plan, d).place;
    dots.push(`<i${place === 'sg' ? ' class="s"' : place === 'dk' ? ' class="d"' : ''}></i>`);
  }
  const line = wallLine(plan, today);
  return `<div class="wall"><a class="wall-cal${isNew ? ' new' : ''}" href="${escapeHtml(href)}"><span class="nail"></span><span class="string"></span><span class="sheet-page"><span class="band">${monthName(month)}</span><span class="dots">${dots.join('')}</span>${line ? `<span class="line">${line}</span>` : ''}</span></a></div>`;
}

const PAGE_STYLE = `
:root { --sg: #e07a5f; --dk: #3d7ea6; --apart: #efede8; --hl: #c9a227; --ink: #2b2b2b; --soft: #8b877f; }
body { margin: 0; background: #faf9f6; color: var(--ink); font-family: -apple-system, 'Segoe UI', system-ui, sans-serif; }
main { max-width: 34rem; margin: 0 auto; padding: 1.2rem 1rem calc(2rem + env(safe-area-inset-bottom, 0px)); }
.top a { color: var(--soft); font-size: 0.95rem; }
header { display: flex; justify-content: space-between; align-items: baseline; gap: 1rem; margin: 1rem 0 0.2rem; }
header h1 { margin: 0; font-size: 1.5rem; font-weight: 700; }
header .count { font-weight: 700; white-space: nowrap; }
.ranges { margin: 0 0 1.2rem; color: var(--soft); font-size: 0.85rem; }
.flip { display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.6rem; }
.flip h2 { margin: 0; font-size: 1.25rem; }
.flip a, .flip span { display: inline-flex; align-items: center; justify-content: center; width: 2.6rem; height: 2.6rem; border-radius: 50%; color: var(--ink); font-size: 1.6rem; text-decoration: none; }
.flip a { background: #f0eee9; }
.grid { display: grid; grid-template-columns: 1.4rem repeat(7, 1fr); gap: 4px; }
.grid .h, .grid .wk { color: var(--soft); font-size: 0.7rem; text-align: center; align-self: center; }
.day { position: relative; aspect-ratio: 1; border-radius: 3px; background: var(--apart); font-size: 0.8rem; overflow: hidden; }
.day b { position: absolute; left: 0.3rem; top: 0.2rem; font-weight: 600; }
.day.sg { background: var(--sg); color: #fff; } .day.dk { background: var(--dk); color: #fff; }
.day.travel { background: linear-gradient(135deg, var(--from) 50%, var(--to) 50%); }
.day.travel b { color: #2b2b2b; text-shadow: 0 0 3px rgba(255, 255, 255, 0.8); }
.day.travel .plane { position: absolute; right: 0.25rem; bottom: 0.1rem; font-size: 0.75rem; color: #2b2b2b; }
.day.hl { box-shadow: inset 0 0 0 3px var(--hl); }
.day.today::after { content: ''; position: absolute; inset: 2px; border: 2px solid #2b2b2b; border-radius: 50%; }
.empty { aspect-ratio: 1; }
.notes { margin: 1.2rem 0 0; padding: 0; list-style: none; font-size: 0.95rem; }
.notes li { display: grid; grid-template-columns: 3.4rem 1fr; padding: 0.2rem 0; }
.notes b { font-weight: 600; }
.legend { display: flex; flex-wrap: wrap; gap: 0.6rem 1rem; margin: 1.6rem 0 0; font-size: 0.85rem; color: #555; }
.legend span { display: inline-flex; align-items: center; gap: 0.4rem; }
.legend i { display: inline-block; width: 1rem; height: 1rem; border-radius: 2px; }
.top a:focus-visible, .flip a:focus-visible { outline: 2px solid var(--dk); outline-offset: 2px; }
`;

function isoWeek(date: string): number {
  const [y, m, d] = date.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d));
  const day = (t.getUTCDay() + 6) % 7;
  t.setUTCDate(t.getUTCDate() - day + 3);
  // t is now the Thursday of the week, and that Thursday's year owns the week.
  return Math.floor((t.getTime() - Date.UTC(t.getUTCFullYear(), 0, 1)) / 86_400_000 / 7) + 1;
}

const colour = (p: Place) => `var(--${p})`;

function ranges(plan: Plan): string {
  const short = (d: string) => `${Number(d.slice(8))} ${monthName(d.slice(0, 7)).slice(0, 3)}`;
  return togetherRuns(plan).map(({ start, end }) => {
    if (start === end) return short(start);
    return start.slice(0, 7) === end.slice(0, 7) ? `${Number(start.slice(8))}–${short(end)}` : `${short(start)}–${short(end)}`;
  }).join(' · ');
}

const SWIPE = `<script>
(function () {
  var prev = document.querySelector('.flip .prev'), next = document.querySelector('.flip .next'), x = null, y = null;
  document.addEventListener('touchstart', function (e) { x = e.touches[0].clientX; y = e.touches[0].clientY; }, { passive: true });
  document.addEventListener('touchend', function (e) {
    if (x === null) return;
    var dx = e.changedTouches[0].clientX - x, dy = e.changedTouches[0].clientY - y; x = null;
    if (Math.abs(dx) < 50 || Math.abs(dy) > Math.abs(dx)) return;
    var go = dx < 0 ? next : prev;
    if (go && go.href) location.href = go.href;
  }, { passive: true });
})();
</script>`;

const SEEN = `<script>
(function () {
  var s = document.querySelector('[data-seen]');
  if (s) try { fetch(s.getAttribute('data-seen'), { method: 'POST', credentials: 'same-origin', body: new URLSearchParams({ csrf: s.getAttribute('data-csrf'), updated: s.getAttribute('data-updated'), quiet: '1' }) }).catch(function () {}); } catch (e) {}
})();
</script>`;

export function calendarPage({ plan, today, month, back, monthHref, seenAction, csrf }: {
  plan: Plan; today: string; month: string; back: string; monthHref: (m: string) => string;
  /** Her page records the visit; a preview leaves these out. */
  seenAction?: string; csrf?: string;
}): string {
  const months = planMonths(plan);
  const at = months.indexOf(month);
  const prev = at > 0 ? months[at - 1] : null;
  const next = at >= 0 && at < months.length - 1 ? months[at + 1] : null;
  const first = `${month}-01`;
  const cells: string[] = [];
  const lead = (new Date(`${first}T00:00:00Z`).getUTCDay() + 6) % 7;
  let d = addDays(first, -lead);
  while (d.slice(0, 7) <= month) {
    cells.push(`<span class="wk">${isoWeek(addDays(d, 3))}</span>`);
    for (let i = 0; i < 7; i++, d = addDays(d, 1)) {
      if (!d.startsWith(month)) { cells.push('<span class="empty"></span>'); continue; }
      const look = dayLook(plan, d);
      const classes = ['day', look.travel ? 'travel' : look.place, ...(d === today ? ['today'] : []), ...(look.highlight ? ['hl'] : [])].join(' ');
      const style = look.travel ? ` style="--from:${colour(look.travel.from)};--to:${colour(look.travel.to)}"` : '';
      cells.push(`<div class="${classes}"${style}><b>${Number(d.slice(8))}</b>${look.travel ? '<span class="plane">&#9992;</span>' : ''}</div>`);
    }
  }
  const notes = monthNotes(plan, month).map((n) => `<li><b>${escapeHtml(n.day)}</b><span>${escapeHtml(n.text)}</span></li>`).join('');
  const recording = seenAction && csrf ? ` data-seen="${escapeHtml(seenAction)}" data-csrf="${escapeHtml(csrf)}" data-updated="${escapeHtml(plan.updated)}"` : '';
  return shell('Our calendar', PAGE_STYLE, `<div class="top"${recording}><a href="${escapeHtml(back)}">Back to the reading room</a></div>
<header><h1>Our calendar</h1><span class="count">${daysTogether(plan)} days together</span></header>
<p class="ranges">${escapeHtml(ranges(plan))}</p>
<div class="flip">${prev ? `<a class="prev" href="${escapeHtml(monthHref(prev))}" aria-label="Previous month">&#8249;</a>` : '<span></span>'}<h2>${monthTitle(month)}</h2>${next ? `<a class="next" href="${escapeHtml(monthHref(next))}" aria-label="Next month">&#8250;</a>` : '<span></span>'}</div>
<div class="grid"><span class="h">wk</span>${['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map((w) => `<span class="h">${w}</span>`).join('')}
${cells.join('')}</div>
${notes ? `<ul class="notes">${notes}</ul>` : ''}
<div class="legend"><span><i style="background:var(--sg)"></i>Together in Singapore</span><span><i style="background:var(--dk)"></i>Together in Denmark</span><span><i style="background:var(--apart)"></i>Apart</span><span><i style="box-shadow:inset 0 0 0 3px var(--hl)"></i>Highlight</span><span><i style="background:linear-gradient(135deg,var(--sg) 50%,var(--dk) 50%)"></i>Travel day</span></div>
${SWIPE}${recording ? SEEN : ''}`);
}

export type StretchDraft = { kind: string; start: string; end: string; label: string };
export type TravelDraft = { date: string; note: string };

const KIND_NAME: Record<string, string> = { sg: 'Together in Singapore', dk: 'Together in Denmark', highlight: 'Highlight' };

/** His section in the reading room admin. */
export function calendarAdmin(d: {
  base: string; csrf: string; plan: Plan;
  editingStretch?: Stretch; editingTravel?: TravelDay; stretchDraft: StretchDraft; travelDraft: TravelDraft;
}): string {
  const csrf = `<input type="hidden" name="csrf" value="${escapeHtml(d.csrf)}">`;
  const at = (path: string) => escapeHtml(`${d.base}/admin/reading-room${path}`);
  const hidden = (name: string, value: string) => `<input type="hidden" name="${name}" value="${escapeHtml(value)}">`;
  const del = (what: string, id: string) => `<form method="post" action="${at(`/calendar/${what}/delete`)}" onsubmit="return confirm('Delete this?')">${csrf}${hidden('id', id)}<button type="submit">Delete</button></form>`;
  const stretchRows = d.plan.stretches.map((s) => `<li><div class="meta"><span>${escapeHtml(s.start)} to ${escapeHtml(s.end)}</span><span class="actions"><a href="${at(`?stretch=${s.id}#calendar`)}">Edit</a>${del('stretch', s.id)}</span></div><p class="text"><strong>${KIND_NAME[s.kind]}</strong>${s.label ? ` · ${escapeHtml(s.label)}` : ''}</p></li>`).join('\n');
  const travelRows = d.plan.travel.map((t) => `<li><div class="meta"><span>${escapeHtml(t.date)}</span><span class="actions"><a href="${at(`?travel=${t.id}#calendar`)}">Edit</a>${del('travel', t.id)}</span></div><p class="text">${escapeHtml(t.note)}</p></li>`).join('\n');
  const sd = d.stretchDraft;
  const option = (k: string) => `<option value="${k}"${sd.kind === k ? ' selected' : ''}>${KIND_NAME[k]}</option>`;
  return `
<h2 id="calendar">Wall calendar</h2>
<p><a href="${at('/calendar')}">Preview the calendar</a></p>
<h3>${d.editingStretch ? 'Edit stretch' : 'Add a stretch'}</h3>
<form class="write" method="post" action="${at('/calendar/stretch/save')}">
  ${csrf}${d.editingStretch ? hidden('id', d.editingStretch.id) : ''}
  <select name="kind">${option('sg')}${option('dk')}${option('highlight')}</select>
  <label>From <input type="date" name="start" required value="${escapeHtml(sd.start)}"></label>
  <label>To <input type="date" name="end" required value="${escapeHtml(sd.end)}"></label>
  <input name="label" maxlength="${TEXT_MAX}" placeholder="Label (highlights only)" value="${escapeHtml(sd.label)}">
  <button type="submit">Save</button>
</form>
<h3>${d.editingTravel ? 'Edit travel day' : 'Add a travel day'}</h3>
<form class="write" method="post" action="${at('/calendar/travel/save')}">
  ${csrf}${d.editingTravel ? hidden('id', d.editingTravel.id) : ''}
  <input type="date" name="date" required value="${escapeHtml(d.travelDraft.date)}">
  <input name="note" maxlength="${TEXT_MAX}" required placeholder="What happens (e.g. Fly to DK together)" value="${escapeHtml(d.travelDraft.note)}">
  <button type="submit">Save</button>
</form>
<h3>Stretches</h3>
<ul>${stretchRows || '<li>No stretches yet.</li>'}</ul>
<h3>Travel days</h3>
<ul>${travelRows || '<li>No travel days yet.</li>'}</ul>`;
}
