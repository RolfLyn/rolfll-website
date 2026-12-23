import { escapeHtml } from './html';

// Something that stays shut until a set moment. The page only ever learns how long is left, never what is inside.

export interface Opening {
  title: string;
  /** Shown while shut, also without JavaScript: when it opens, in words. */
  line: string;
  /** Milliseconds until it opens, by the server's clock; 0 or less once open. */
  left: number;
}

/** "1 day 20 h 11 min 05 s", dropping leading parts that are zero. The script below does the same. */
export function timeLeft(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const parts: string[] = [];
  if (d) parts.push(`${d} ${d === 1 ? 'day' : 'days'}`);
  if (d || h) parts.push(`${h} h`);
  if (d || h || m) parts.push(`${m} min`);
  parts.push(`${String(s % 60).padStart(2, '0')} s`);
  return parts.join(' ');
}

export const timerMarkup = (left: number): string => `<span class="time-left" data-left="${Math.ceil(left)}">${timeLeft(left)}</span>`;

// Counts from the server's number, so a phone clock that is off changes nothing, and the page never reloads
// before the server agrees it is open. Time asleep counts too, because it compares two readings of the clock.
export const OPENING_SCRIPT = `<script>
(function () {
  var el = document.querySelector('.time-left');
  if (!el) return;
  var left = Number(el.getAttribute('data-left'));
  var start = Date.now();
  var done = false;
  function tick() {
    var ms = left - (Date.now() - start);
    var s = Math.max(0, Math.ceil(ms / 1000));
    var d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60), r = s % 60;
    var parts = [];
    if (d) parts.push(d + (d === 1 ? ' day' : ' days'));
    if (d || h) parts.push(h + ' h');
    if (d || h || m) parts.push(m + ' min');
    parts.push((r < 10 ? '0' : '') + r + ' s');
    el.textContent = parts.join(' ');
    if (ms < -1500 && !done && document.visibilityState === 'visible') { done = true; location.reload(); }
  }
  tick();
  setInterval(tick, 1000);
  document.addEventListener('visibilitychange', tick);
})();
</script>`;

/** The card on her front page. */
export function openingCard(o: Opening & { href: string }, icon: string): string {
  const shut = o.left > 0;
  return `<a class="event-link opening-link${shut ? '' : ' waiting'}" href="${escapeHtml(o.href)}">${icon}<span><span class="event-title">${escapeHtml(o.title)}</span><span class="event-hint">${shut ? `Opens in ${timerMarkup(o.left)}` : 'It is time. Open it'}</span></span></a>
`;
}
