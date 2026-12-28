import type { Crossword, Progress } from './crossword';
import { escapeHtml } from './html';
import { OPENING_SCRIPT, timerMarkup } from './opening';
import { GIFT_ICON, READER_FONTS, shell } from './views';

const BASE_STYLE = `
:root { --paper: #f6efe3; --ink: #3a2e28; --muted: #8c7b6c; --accent: #b0645a; --line: #e4d8c4; --word: #f7e3c4; --here: #e9ab8f; --shade: #cfdccb; }
* { box-sizing: border-box; }
body { margin: 0; background: var(--paper); color: var(--ink); font-family: 'Cormorant Garamond', Georgia, serif; }
a { color: var(--muted); font-style: italic; text-decoration: none; }
`;

const SHUT_STYLE = `${BASE_STYLE}
main { max-width: 34rem; min-height: 100vh; min-height: 100svh; margin: 0 auto; padding: 2rem 1.25rem; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; }
main > svg { width: 7.5rem; height: 7.5rem; }
h1 { font-weight: 500; font-style: italic; font-size: clamp(1.9rem, 7vw, 2.6rem); line-height: 1.15; margin: 1.5rem 0 0.75rem; }
p { margin: 0 0 1.25rem; font-size: 1.25rem; }
.time-left { display: block; font-size: clamp(1.7rem, 7.5vw, 2.6rem); font-weight: 500; color: var(--accent); font-variant-numeric: lining-nums tabular-nums; }
.note { color: var(--muted); font-style: italic; }
`;

/** The present while it is shut. It says nothing about what is inside, not even in the source. */
export function shutPage(c: Crossword, left: number, back: string): string {
  return shell('For you', SHUT_STYLE, `${GIFT_ICON}
<h1>${escapeHtml(c.shut.title)}</h1>
<p>${escapeHtml(c.shut.line)}</p>
<p>${timerMarkup(left)}</p>
${c.shut.note ? `<p class="note">${escapeHtml(c.shut.note)}</p>` : ''}
<p><a href="${escapeHtml(back)}">Back</a></p>
${OPENING_SCRIPT}`, READER_FONTS);
}

const PUZZLE_STYLE = `${BASE_STYLE}
body { -webkit-text-size-adjust: 100%; }
main { max-width: 68rem; margin: 0 auto; padding: 1.25rem 0.5rem 17rem; }
.intro { max-width: 36rem; padding: 0 0.5rem; }
h1 { font-weight: 500; font-size: 2.4rem; line-height: 1.1; margin: 0.5rem 0 0.25rem; }
.by { color: var(--muted); font-style: italic; font-size: 1.15rem; margin: 0 0 0.6rem; }
.note { font-size: 1.15rem; line-height: 1.35; margin: 0 0 1rem; }
#grid { display: grid; gap: 1px; border: 2px solid var(--ink); background: var(--ink); width: 100%; max-width: 34rem; touch-action: manipulation; }
.c { position: relative; aspect-ratio: 1; min-width: 0; background: #fffaf2; display: flex; align-items: center; justify-content: center; font: 500 clamp(13px, 4.2vw, 21px) system-ui, sans-serif; cursor: pointer; user-select: none; -webkit-user-select: none; -webkit-tap-highlight-color: transparent; scroll-margin: 4rem 0 16rem; }
.c.b { background: var(--ink); cursor: default; }
.c.s { background: var(--shade); }
.c.w { background: var(--word); }
.c.s.w { background: linear-gradient(135deg, var(--shade) 50%, var(--word) 50%); }
.c.a { background: var(--here) !important; }
.c.bad { color: #b3261e; text-decoration: line-through; }
.c i { position: absolute; top: 0; left: 1px; font: 400 clamp(6.5px, 1.9vw, 10px)/1.1 system-ui, sans-serif; }
.c span { transform: translateY(0.12em); line-height: 1; }
.finished .c.s { background: var(--accent) !important; color: #fffaf2; transition: background 1.5s; }
.btns { display: flex; flex-wrap: wrap; gap: 0.5rem; margin: 0.9rem 0.5rem 0; }
button { font: inherit; touch-action: manipulation; -webkit-tap-highlight-color: transparent; cursor: pointer; color: var(--ink); }
.btns button { font-size: 1.05rem; background: none; border: 1px solid var(--muted); border-radius: 0.5rem; padding: 0.4rem 0.8rem; }
.btns button.sure { background: var(--accent); border-color: var(--accent); color: #fffaf2; }
#msg { margin: 0.8rem 0.5rem 0; font-style: italic; font-size: 1.3rem; min-height: 1.4em; color: var(--accent); white-space: pre-line; }
.finished #msg { font-size: 1.8rem; }
.clues { display: grid; grid-template-columns: 1fr 1fr; gap: 0.75rem; margin-top: 1rem; padding: 0 0.25rem; }
.clues h2 { font-weight: 500; font-style: italic; font-size: 1.3rem; margin: 0 0 0.3rem 0.3rem; }
.clues ol { list-style: none; margin: 0; padding: 0; }
.clues li { display: flex; gap: 0.4rem; padding: 0.3rem; font-size: 1.05rem; line-height: 1.2; cursor: pointer; border-radius: 0.3rem; overflow-wrap: anywhere; }
.clues li b { min-width: 1.4em; text-align: right; font-weight: 500; font-variant-numeric: lining-nums; }
.clues li.on { background: var(--word); }
.back { margin: 1.5rem 0.5rem; }
.pad { position: fixed; left: 0; right: 0; bottom: 0; background: #e9dfcd; border-top: 1px solid var(--line); padding: 0 3px calc(4px + env(safe-area-inset-bottom)); }
.now { display: flex; align-items: center; min-height: 3.4rem; max-width: 40rem; margin: 0 auto; }
.now p { flex: 1; margin: 0; font-size: 1.1rem; line-height: 1.15; cursor: pointer; }
.now button { flex: 0 0 2.75rem; height: 2.9rem; font-size: 1.7rem; line-height: 1; border: 0; background: none; }
.row { display: flex; justify-content: center; max-width: 40rem; margin: 0 auto; }
.row button { flex: 1 1 0; max-width: 10%; height: 2.9rem; padding: 3px 2.5px; border: 0; background: none; }
.row button span { display: flex; align-items: center; justify-content: center; height: 100%; border-radius: 5px; background: #fffaf2; box-shadow: 0 1px 0 #b9ab95; font: 500 1.2rem system-ui, sans-serif; }
.row button:active span { background: var(--here); }
.row button.wide { flex-grow: 1.5; max-width: 15%; }
@media (hover: hover) and (pointer: fine) { .row { display: none; } main { padding-bottom: 7rem; } .c { scroll-margin-bottom: 6rem; } }
@media (min-width: 860px) {
  .play { display: grid; grid-template-columns: 34rem 1fr; gap: 1.5rem; align-items: start; }
  .clues { margin-top: 0; }
}
@media print {
  .pad, .btns, #msg, .back { display: none; }
  body { background: #fff; } main { padding: 0; }
  #grid { max-width: 11cm; } .c { background: #fff !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .c.b { background: #000 !important; } .c.s { background: #ddd !important; }
  .clues li { font-size: 9pt; padding: 1px; background: none !important; }
}
`;

// Her letters are kept twice: on her phone (localStorage) straight away, and on the server a moment later,
// so they are still there if the phone's storage is wiped or she opens the page another way. The newer copy wins.
const PUZZLE_SCRIPT = `<script>
(function () {
  var P = JSON.parse(document.getElementById('puzzle').textContent);
  var G = P.grid, R = G.length, C = G[0].length, key = P.store;
  var $ = function (id) { return document.getElementById(id); };
  var cells = [], state = [], cr = 0, cc = 0, dir = 'A';
  var finished = false;
  function open(r, c) { return r >= 0 && r < R && c >= 0 && c < C && G[r][c] !== '#'; }
  function each(f) { for (var r = 0; r < R; r++) for (var c = 0; c < C; c++) if (open(r, c)) f(r, c); }
  for (var r = 0; r < R; r++) { state.push([]); for (var c = 0; c < C; c++) state[r].push(''); }
  var keep = P.keep, local = null, localAt = 0;
  try {
    local = JSON.parse(localStorage.getItem(key) || 'null');
    // Older pages kept just the letters, with no time.
    if (local && !Array.isArray(local)) { localAt = Number(local.at) || 0; local = local.state; }
  } catch (e) { local = null; }
  var server = keep && keep.saved, serverAt = server ? Date.parse(server.at) || 0 : 0;
  var fromServer = server && (!local || serverAt >= localAt);
  each(function (r, c) {
    var l = fromServer ? server.rows[r].charAt(c) : ((local || [])[r] || [])[c];
    if (/^[A-Z]$/.test(l || '')) state[r][c] = l;
  });
  function rows() {
    var out = [];
    for (var r = 0; r < R; r++) { var line = ''; for (var c = 0; c < C; c++) line += open(r, c) ? (state[r][c] || '.') : '#'; out.push(line); }
    return out.join('|');
  }
  var timer = null, sent = server ? server.rows.join('|') : null;
  function body() { return 'csrf=' + encodeURIComponent(keep.csrf) + '&quiet=1&letters=' + encodeURIComponent(rows()); }
  function push(leaving) {
    clearTimeout(timer); timer = null;
    if (!keep || rows() === sent) return;
    var b = body(), now = rows();
    if (leaving && navigator.sendBeacon) {
      if (navigator.sendBeacon(keep.action, new Blob([b], { type: 'application/x-www-form-urlencoded' }))) sent = now;
      return;
    }
    try {
      fetch(keep.action, { method: 'POST', body: b, credentials: 'same-origin', keepalive: true,
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' } })
        .then(function (res) { if (res.ok) sent = now; }, function () {});
    } catch (e) {}
  }
  function save() {
    if (key) try { localStorage.setItem(key, JSON.stringify({ at: Date.now(), state: state })); } catch (e) {}
    if (keep) { clearTimeout(timer); timer = setTimeout(push, 800); }
  }
  if (keep) {
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') push(true); });
    window.addEventListener('pagehide', function () { push(true); });
    // Letters only this phone had go up to the server too.
    if (!fromServer && local) push();
  }

  var grid = $('grid');
  grid.style.gridTemplateColumns = 'repeat(' + C + ', minmax(0, 1fr))';
  var number = {}, shade = {};
  P.across.concat(P.down).forEach(function (k) { number[k.row + ',' + k.col] = k.n; });
  P.shaded.forEach(function (s) { shade[s[0] + ',' + s[1]] = true; });
  for (r = 0; r < R; r++) {
    cells.push([]);
    for (c = 0; c < C; c++) (function (r, c) {
      var d = document.createElement('div');
      d.className = 'c' + (open(r, c) ? '' : ' b') + (shade[r + ',' + c] ? ' s' : '');
      if (number[r + ',' + c]) { var i = document.createElement('i'); i.textContent = number[r + ',' + c]; d.appendChild(i); }
      var t = document.createElement('span'); t.textContent = state[r][c]; d.appendChild(t); d.letter = t;
      if (open(r, c)) d.onclick = function () {
        if (cr === r && cc === c) dir = dir === 'A' ? 'D' : 'A'; else { cr = r; cc = c; }
        paint();
      };
      cells[r].push(d); grid.appendChild(d);
    })(r, c);
  }

  function fix() {
    if (dir === 'A' && !open(cr, cc - 1) && !open(cr, cc + 1)) dir = 'D';
    else if (dir === 'D' && !open(cr - 1, cc) && !open(cr + 1, cc)) dir = 'A';
  }
  function words() { return dir === 'A' ? P.across : P.down; }
  function word() {
    return words().find(function (k) {
      return dir === 'A' ? k.row === cr && cc >= k.col && cc < k.col + k.length : k.col === cc && cr >= k.row && cr < k.row + k.length;
    });
  }
  var lit = [], litClue = null;
  function paint() {
    fix();
    lit.forEach(function (d) { d.classList.remove('w', 'a'); });
    lit = [];
    var k = word();
    for (var i = 0; i < k.length; i++) { var d = dir === 'A' ? cells[k.row][k.col + i] : cells[k.row + i][k.col]; d.classList.add('w'); lit.push(d); }
    cells[cr][cc].classList.add('a');
    cells[cr][cc].scrollIntoView({ block: 'nearest' });
    $('now').textContent = k.n + (dir === 'A' ? ' across. ' : ' down. ') + k.clue;
    if (litClue) litClue.classList.remove('on');
    litClue = $(dir + k.n); litClue.classList.add('on');
  }
  function clues(id, list) {
    list.forEach(function (k) {
      var li = document.createElement('li'), b = document.createElement('b'), s = document.createElement('span');
      li.id = id + k.n; b.textContent = k.n; s.textContent = k.clue; li.appendChild(b); li.appendChild(s);
      li.onclick = function () { dir = id; cr = k.row; cc = k.col; paint(); };
      $(id).appendChild(li);
    });
  }
  clues('A', P.across); clues('D', P.down);

  function say(t) { $('msg').textContent = t; }
  function set(r, c, v) { state[r][c] = v; cells[r][c].letter.textContent = v; cells[r][c].classList.remove('bad'); }
  function look() {
    var empty = 0, wrong = 0;
    each(function (r, c) { if (!state[r][c]) empty++; else if (state[r][c] !== G[r][c]) wrong++; });
    var was = finished;
    finished = !empty && !wrong;
    document.body.classList.toggle('finished', finished);
    if (finished) { say(P.done); if (!was) $('msg').scrollIntoView({ block: 'center', behavior: 'smooth' }); }
    else if (!empty) say('So close. Something is not quite right yet.');
    else if (was) say('');
    return { wrong: wrong };
  }
  function step(n) {
    var r = cr + (dir === 'D' ? n : 0), c = cc + (dir === 'A' ? n : 0);
    if (open(r, c)) { cr = r; cc = c; return true; }
    return false;
  }
  function letter(l) { set(cr, cc, l); save(); step(1); paint(); look(); }
  function erase() { if (!state[cr][cc]) step(-1); set(cr, cc, ''); save(); paint(); look(); }
  function jump(n) {
    var list = words(), i = list.indexOf(word()) + n;
    if (i < 0 || i >= list.length) { dir = dir === 'A' ? 'D' : 'A'; list = words(); i = n > 0 ? 0 : list.length - 1; }
    cr = list[i].row; cc = list[i].col; paint();
  }
  function arrow(d, dr, dc) {
    if (dir !== d) { var was = dir; dir = d; fix(); if (dir !== was) { paint(); return; } }
    for (var r = cr + dr, c = cc + dc; r >= 0 && r < R && c >= 0 && c < C; r += dr, c += dc) if (open(r, c)) { cr = r; cc = c; break; }
    paint();
  }

  ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM<'].forEach(function (line) {
    var row = document.createElement('div'); row.className = 'row';
    line.split('').forEach(function (l) {
      var b = document.createElement('button'), s = document.createElement('span');
      b.type = 'button'; s.textContent = l === '<' ? '\\u232b\\ufe0e' : l; b.appendChild(s);
      if (l === '<') { b.className = 'wide'; b.setAttribute('aria-label', 'Delete'); }
      b.onclick = function () { if (l === '<') erase(); else letter(l); };
      row.appendChild(b);
    });
    $('pad').appendChild(row);
  });
  $('prev').onclick = function () { jump(-1); };
  $('next').onclick = function () { jump(1); };
  $('now').onclick = function () { dir = dir === 'A' ? 'D' : 'A'; paint(); };

  document.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    var k = e.key;
    if ((k === 'Enter' || k === ' ' || k === 'Tab') && /^(BUTTON|A)$/.test(document.activeElement.tagName)) return;
    if (/^[a-zA-Z]$/.test(k)) letter(k.toUpperCase());
    else if (k === 'Backspace') erase();
    else if (k === 'ArrowLeft') arrow('A', 0, -1);
    else if (k === 'ArrowRight') arrow('A', 0, 1);
    else if (k === 'ArrowUp') arrow('D', -1, 0);
    else if (k === 'ArrowDown') arrow('D', 1, 0);
    else if (k === 'Tab') jump(e.shiftKey ? -1 : 1);
    else if (k === ' ') { dir = dir === 'A' ? 'D' : 'A'; paint(); }
    else return;
    e.preventDefault();
  });

  // Two of the buttons can't be undone, so they ask for a second tap.
  function twice(id, sure, act) {
    var b = $(id), label = b.textContent, timer;
    function reset() { clearTimeout(timer); b.textContent = label; b.className = ''; }
    b.onclick = function () {
      if (b.className) { reset(); act(); return; }
      b.textContent = sure; b.className = 'sure'; timer = setTimeout(reset, 4000);
    };
  }
  $('check').onclick = function () {
    each(function (r, c) { cells[r][c].classList.toggle('bad', Boolean(state[r][c]) && state[r][c] !== G[r][c]); });
    var n = look().wrong;
    if (!finished) say(n ? n + (n === 1 ? ' square' : ' squares') + ' to look at again.' : 'Everything so far is right.');
  };
  twice('reveal', 'Show every answer?', function () { each(function (r, c) { set(r, c, G[r][c]); }); save(); look(); });
  twice('clear', 'Start over?', function () { each(function (r, c) { set(r, c, ''); }); save(); look(); say(''); });
  $('print').onclick = function () { window.print(); };

  while (!open(cr, cc)) { if (++cc === C) { cc = 0; cr++; } }
  paint();
  window.scrollTo(0, 0);
  finished = true;
  each(function (r, c) { if (state[r][c] !== G[r][c]) finished = false; });
  look();
})();
</script>`;

/** Where her letters are saved, and what was saved last; left out for his early look. */
export interface Keep { action: string; csrf: string; saved: Progress | null }

export function crosswordPage(c: Crossword, back: string, preview = false, keep?: Keep): string {
  const data = JSON.stringify({
    grid: c.grid, shaded: c.shaded, across: c.across, down: c.down, done: c.done,
    store: preview ? '' : `crossword-${c.id}`,
    keep: preview || !keep ? null : keep,
  }).replace(/</g, '\\u003c');
  return shell(c.title, PUZZLE_STYLE, `
<div class="intro"><h1>${escapeHtml(c.title)}</h1>
${c.by ? `<p class="by">${escapeHtml(c.by)}</p>` : ''}
${c.note ? `<p class="note">${escapeHtml(c.note)}</p>` : ''}</div>
<div class="play"><div>
<div id="grid" role="group" aria-label="Crossword"></div>
<p id="msg" role="status"></p>
<div class="btns"><button type="button" id="check">Check</button><button type="button" id="reveal">Reveal all</button><button type="button" id="clear">Clear</button><button type="button" id="print">Print</button></div>
</div>
<div class="clues"><div><h2>Across</h2><ol id="A"></ol></div><div><h2>Down</h2><ol id="D"></ol></div></div></div>
<p class="back"><a href="${escapeHtml(back)}">Back</a></p>
<div class="pad" id="pad"><div class="now"><button type="button" id="prev" aria-label="Previous clue">&#8249;</button><p id="now"></p><button type="button" id="next" aria-label="Next clue">&#8250;</button></div></div>
<script type="application/json" id="puzzle">${data}</script>
${PUZZLE_SCRIPT}`, READER_FONTS);
}
