import { escapeHtml } from './html';
import { READER_FONTS, shell } from './views';
import { WEDDING_LIMITS, type Person, type Reaction, type ViewIdea, type ViewGuest, type WeddingSettings, type WeddingView } from './wedding';

// The wedding planner page: the same page for both of them, built from the merged view.
// Plain forms only, so it works on her iPhone with nothing to load.

export const WEDDING_STYLE = `
:root { --paper: #f6efe3; --ink: #3a2e28; --muted: #8c7b6c; --accent: #b0645a; --line: #e4d8c4; --sage: #7d8f6a; --card: #fffaf2; }
* { box-sizing: border-box; }
body { margin: 0; min-height: 100vh; background: var(--paper); color: var(--ink); font-family: 'Cormorant Garamond', Georgia, serif; font-size: 1.15rem; }
main { max-width: 44rem; margin: 0 auto; padding: 1.2rem 1rem calc(3rem + env(safe-area-inset-bottom, 0px)); }
a { color: var(--accent); }
.top a { color: var(--muted); font-style: italic; text-decoration: none; }
h1 { margin: 0.8rem 0 1.2rem; font-weight: 500; font-size: 2.3rem; text-align: center; }
h2 { font-weight: 500; font-size: 1.5rem; margin: 1.6rem 0 0.7rem; }
.error { margin: 0 0 0.8rem; padding: 0.6rem 0.8rem; border-radius: 0.5rem; background: #f6dcd6; color: #7a2f26; }
.so-far { padding: 1rem; border-radius: 0.8rem; background: linear-gradient(#fbf3e6, #f1e5d1); box-shadow: inset 0 0 0 1px var(--line); }
.so-far h2 { margin-top: 0; text-align: center; font-style: italic; }
.so-far ul { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(9rem, 1fr)); gap: 0.7rem; }
.so-far li { background: var(--card); border-radius: 0.5rem; padding: 0.5rem; box-shadow: 0 1px 4px rgba(58, 46, 40, 0.12); }
.so-far li img { display: block; width: 100%; aspect-ratio: 4 / 3; object-fit: cover; border-radius: 0.3rem; margin-bottom: 0.3rem; }
.so-far small { display: block; color: var(--muted); font-style: italic; }
.talk { margin: 1rem 0 0; padding: 0.7rem 0.9rem; border-left: 3px solid var(--accent); background: var(--card); border-radius: 0 0.5rem 0.5rem 0; }
.talk b { font-weight: 600; margin-right: 0.4rem; }
.talk a { margin-right: 0.8rem; white-space: nowrap; }
.tabs { display: flex; flex-wrap: wrap; gap: 0.4rem; margin: 1.4rem 0 0.4rem; }
.tab { display: inline-flex; align-items: center; min-height: 44px; padding: 0.3rem 0.9rem; border-radius: 2rem; border: 1px solid var(--line); color: var(--ink); text-decoration: none; background: var(--card); }
.tab.on { background: var(--ink); color: var(--paper); border-color: var(--ink); }
.dot { display: inline-block; width: 0.45rem; height: 0.45rem; margin-left: 0.4rem; border-radius: 50%; background: var(--accent); }
details summary { cursor: pointer; list-style: none; min-height: 44px; display: flex; align-items: center; color: var(--accent); font-style: italic; }
details summary::-webkit-details-marker { display: none; }
.add { margin: 0.8rem 0; padding: 0.2rem 0.9rem; border: 1px dashed var(--line); border-radius: 0.6rem; }
form.fields { display: grid; gap: 0.6rem; padding-bottom: 0.9rem; }
label { display: grid; gap: 0.2rem; color: var(--muted); font-style: italic; font-size: 1rem; }
input[type=text], input[type=url], textarea, select { font: inherit; font-size: 1.1rem; color: var(--ink); padding: 0.55rem 0.7rem; border: 1px solid var(--line); border-radius: 0.5rem; background: #fffdf8; width: 100%; }
textarea { min-height: 4.5rem; }
.swatches { display: flex; flex-wrap: wrap; gap: 0.5rem; }
.swatches label { display: flex; align-items: center; gap: 0.25rem; font-style: normal; }
input[type=color] { width: 44px; height: 44px; padding: 0; border: 1px solid var(--line); border-radius: 0.4rem; background: none; }
button { font: inherit; font-size: 1.05rem; min-height: 44px; padding: 0.3rem 0.9rem; border-radius: 2rem; border: 1px solid var(--line); background: var(--card); color: var(--ink); cursor: pointer; }
button.main { background: var(--accent); border-color: var(--accent); color: #fff; justify-self: start; }
button[aria-pressed=true] { background: var(--sage); border-color: var(--sage); color: #fff; }
button.chosen { background: var(--accent); border-color: var(--accent); color: #fff; }
.link-button { border: 0; background: none; color: var(--muted); font-style: italic; padding: 0.3rem 0.4rem; }
.idea { margin: 0 0 1rem; padding: 0.9rem; border-radius: 0.7rem; background: var(--card); box-shadow: 0 1px 5px rgba(58, 46, 40, 0.12); scroll-margin-top: 1rem; }
.idea.new { box-shadow: 0 0 0 2px var(--accent); }
.idea img { display: block; width: 100%; max-height: 26rem; object-fit: cover; border-radius: 0.4rem; margin-bottom: 0.6rem; }
.idea h3 { margin: 0; font-weight: 600; font-size: 1.35rem; overflow-wrap: anywhere; }
.idea .note { margin: 0.3rem 0; white-space: pre-line; overflow-wrap: anywhere; }
.idea .link { overflow-wrap: anywhere; }
.by { color: var(--muted); font-style: italic; font-size: 0.95rem; margin: 0.2rem 0 0.5rem; }
.palette { display: flex; gap: 0.3rem; margin: 0.4rem 0; }
.palette i { width: 2.2rem; height: 2.2rem; border-radius: 50%; box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.12); }
.row { display: flex; flex-wrap: wrap; gap: 0.4rem; align-items: center; margin: 0.5rem 0 0; }
.row form { display: contents; }
.reacted { color: var(--muted); font-size: 0.95rem; font-style: italic; }
.comments { list-style: none; margin: 0.6rem 0 0; padding: 0; }
.comments li { padding: 0.35rem 0; border-top: 1px solid var(--line); white-space: pre-line; overflow-wrap: anywhere; }
.comments b { font-weight: 600; margin-right: 0.3rem; }
.comment-form { display: flex; gap: 0.4rem; margin-top: 0.4rem; }
.comment-form input { flex: 1; }
.counts { color: var(--muted); font-style: italic; }
.guests { list-style: none; margin: 0; padding: 0; }
.guests li { padding: 0.6rem 0; border-top: 1px solid var(--line); }
.guests .name { font-weight: 600; }
.guests .meta { color: var(--muted); font-style: italic; font-size: 0.95rem; }
.guests li.new .name::after { content: ''; display: inline-block; width: 0.45rem; height: 0.45rem; margin-left: 0.4rem; border-radius: 50%; background: var(--accent); vertical-align: middle; }
.empty { color: var(--muted); font-style: italic; text-align: center; margin: 1.5rem 0; }
.settings { margin-top: 2.5rem; border-top: 1px solid var(--line); padding-top: 0.5rem; }
.settings ul { list-style: none; padding: 0; margin: 0 0 0.8rem; }
.settings li { display: flex; gap: 0.4rem; align-items: center; margin: 0.3rem 0; }
.settings li form { display: flex; gap: 0.4rem; flex: 1; }
.settings li form.remove { flex: 0; }
:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
`;

const REACTION_LABEL: Record<Reaction, string> = { love: 'Love', maybe: 'Maybe', no: 'Not for us' };
const SURE_LABEL = { must: 'Must', hope: 'Hope', maybe: 'Maybe' };

export interface WeddingPageData {
  view: WeddingView;
  settings: WeddingSettings;
  me: Person;
  names: Record<Person, string>;
  /** A topic id, or 'guests'. */
  tab: string;
  action: string;
  home: string;
  back: string;
  mediaBase: string;
  csrf: string;
  error?: string;
  /** What was typed when a form came back with an error; `form` names which form, `id` which thing. */
  draft?: Record<string, string>;
}

export function weddingPage(d: WeddingPageData): string {
  const e = escapeHtml;
  const hid = (name: string, value: string) => `<input type="hidden" name="${name}" value="${e(value)}">`;
  const tab = d.tab === 'guests' || d.view.topics.some((t) => t.id === d.tab) ? d.tab : d.view.topics[0].id;
  const open = (form: string, id = '') => d.draft?.form === form && (d.draft.id ?? '') === id;
  const err = (form: string, id = '') => (d.error && open(form, id) ? `<p class="error" role="alert">${e(d.error)}</p>` : '');
  const val = (form: string, id: string, name: string, fallback: string) => (open(form, id) ? d.draft?.[name] ?? '' : fallback);
  const form = (fields: string, extra = '', cls = '') =>
    `<form method="post" action="${e(d.action)}"${extra}${cls ? ` class="${cls}"` : ''}>${hid('csrf', d.csrf)}${hid('tab', tab)}${fields}</form>`;
  const sideName = (side: string) => (side === 'his' ? d.names.admin : side === 'hers' ? d.names.reader : 'Both');
  const topicLink = (i: ViewIdea) => `${d.home}?tab=${encodeURIComponent(i.topic)}#idea-${i.id}`;
  const ideaTopic = (i: ViewIdea) => d.view.topics.find((t) => t.ideas.some((x) => x.id === i.id))?.id ?? tab;

  function ideaFields(formName: string, id: string, current?: ViewIdea): string {
    const topic = current ? ideaTopic(current) : tab;
    const v = (name: string, now: string) => e(val(formName, id, name, now));
    const colours = current?.colours ?? [];
    const swatches = topic === 'colours' || colours.length
      ? `<div class="swatches">${Array.from({ length: WEDDING_LIMITS.colours }, (_, n) => {
        const c = val(formName, id, `colour${n + 1}`, colours[n] ?? '#d8c3a5') || '#d8c3a5';
        const used = open(formName, id) ? d.draft?.[`use${n + 1}`] === '1' : n < colours.length;
        return `<label><input type="checkbox" name="use${n + 1}" value="1"${used ? ' checked' : ''} aria-label="Use colour ${n + 1}"><input type="color" name="colour${n + 1}" value="${e(c)}"></label>`;
      }).join('')}</div>`
      : '';
    const topics = d.view.topics.map((t) => `<option value="${e(t.id)}"${t.id === val(formName, id, 'topic', topic) ? ' selected' : ''}>${e(t.name)}</option>`).join('');
    return `${err(formName, id)}
<label>Title<input type="text" name="title" maxlength="${WEDDING_LIMITS.title}" required value="${v('title', current?.title ?? '')}"></label>
<label>A note<textarea name="note" maxlength="${WEDDING_LIMITS.note}">${v('note', current?.note ?? '')}</textarea></label>
<label>A link<input type="url" name="link" maxlength="${WEDDING_LIMITS.link}" placeholder="https://" value="${v('link', current?.link ?? '')}"></label>
<label>${current?.photo ? 'A new photo' : 'A photo'}<input type="file" name="photo" accept="image/*"></label>
${current?.photo ? '<label class="swatches"><span><input type="checkbox" name="remove-photo" value="1"> Remove the photo</span></label>' : ''}
${swatches ? `<label>Colours (tick the ones to use)</label>${swatches}` : ''}
<label>Topic<select name="topic">${topics}</select></label>`;
  }

  function ideaCard(i: ViewIdea): string {
    const reactions = (['reader', 'admin'] as Person[]).filter((p) => i.reactions[p])
      .map((p) => `${e(p === d.me ? 'You' : d.names[p])}: ${REACTION_LABEL[i.reactions[p]!]}`).join(' · ');
    const mine = i.reactions[d.me];
    const buttons = (Object.keys(REACTION_LABEL) as Reaction[]).map((r) =>
      `<button type="submit" name="value" value="${mine === r ? 'clear' : r}" aria-pressed="${mine === r}">${REACTION_LABEL[r]}</button>`).join('');
    const comments = i.comments.map((c) => `<li><b>${e(c.author === d.me ? 'You' : d.names[c.author])}</b>${e(c.text)}${c.author === d.me
      ? form(`${hid('do', 'uncomment')}${hid('id', c.id)}<button type="submit" class="link-button" aria-label="Remove your comment">remove</button>`, '', 'inline')
      : ''}</li>`).join('');
    return `<article class="idea${i.isNew ? ' new' : ''}" id="idea-${i.id}">
${i.photo ? `<img src="${e(`${d.mediaBase}/${i.photo.key}`)}" alt="" loading="lazy">` : ''}
<h3>${e(i.title)}</h3>
<p class="by">Added by ${e(i.author === d.me ? 'you' : d.names[i.author])}</p>
${i.colours.length ? `<div class="palette">${i.colours.map((c) => `<i style="background:${e(c)}" title="${e(c)}"></i>`).join('')}</div>` : ''}
${i.note ? `<p class="note">${e(i.note)}</p>` : ''}
${i.link ? `<p class="link"><a href="${e(i.link)}" rel="noopener" target="_blank">${e(i.link.replace(/^https?:\/\//, '').slice(0, 60))}</a></p>` : ''}
${reactions ? `<p class="reacted">${reactions}</p>` : ''}
<div class="row">${form(`${hid('do', 'react')}${hid('id', i.id)}${buttons}`)}</div>
<div class="row">
${form(`${hid('do', 'flag')}${hid('id', i.id)}${hid('on', i.flagged ? '0' : '1')}<button type="submit" aria-pressed="${i.flagged}">To talk about</button>`)}
${i.canChoose ? form(`${hid('do', 'choose')}${hid('id', i.id)}${hid('on', i.chosen ? '0' : '1')}<button type="submit" class="${i.chosen ? 'chosen' : ''}">${i.chosen ? 'Chosen' : 'Choose this'}</button>`) : ''}
</div>
${comments ? `<ul class="comments">${comments}</ul>` : ''}
${err('comment', i.id)}${form(`${hid('do', 'comment')}${hid('id', i.id)}<input type="text" name="text" maxlength="${WEDDING_LIMITS.comment}" placeholder="Say something" aria-label="A comment" value="${e(val('comment', i.id, 'text', ''))}"><button type="submit">Send</button>`, '', 'comment-form')}
<details${open('edit-idea', i.id) ? ' open' : ''}><summary>Edit</summary>
${form(`${hid('do', 'edit-idea')}${hid('id', i.id)}${ideaFields('edit-idea', i.id, i)}<button type="submit" class="main">Save</button>`, ' enctype="multipart/form-data"', 'fields')}
${form(`${hid('do', 'remove')}${hid('id', i.id)}<button type="submit" onclick="return confirm('Remove this idea for both of you?')">Remove this idea</button>`, '', 'fields')}
</details>
</article>`;
  }

  function guestFields(formName: string, id: string, g?: ViewGuest): string {
    const v = (name: string, now: string) => val(formName, id, name, now);
    const opts = (name: string, list: [string, string][], now: string) =>
      list.map(([value, label]) => `<option value="${e(value)}"${value === v(name, now) ? ' selected' : ''}>${e(label)}</option>`).join('');
    return `${err(formName, id)}
<label>Name<input type="text" name="name" maxlength="${WEDDING_LIMITS.name}" required value="${e(v('name', g?.name ?? ''))}"></label>
<label>Group<select name="group">${opts('group', d.settings.groups.map((x) => [x.id, x.name]), g?.group ?? d.settings.groups[0].id)}</select></label>
<label>Whose side<select name="side">${opts('side', [['his', d.names.admin], ['hers', d.names.reader], ['both', 'Both']], g?.side ?? 'both')}</select></label>
<label>How sure<select name="sure">${opts('sure', [['must', 'Must'], ['hope', 'Hope'], ['maybe', 'Maybe']], g?.sure ?? 'must')}</select></label>
<label>A note<input type="text" name="note" maxlength="${WEDDING_LIMITS.note}" value="${e(v('note', g?.note ?? ''))}"></label>`;
  }

  const guestItem = (g: ViewGuest) => `<li${g.isNew ? ' class="new"' : ''} id="guest-${g.id}"><span class="name">${e(g.name)}</span>
<div class="meta">${e(sideName(g.side))} · ${SURE_LABEL[g.sure]}${g.note ? ` · ${e(g.note)}` : ''}</div>
<details${open('edit-guest', g.id) ? ' open' : ''}><summary>Edit</summary>
${form(`${hid('do', 'edit-guest')}${hid('id', g.id)}${guestFields('edit-guest', g.id, g)}<button type="submit" class="main">Save</button>`, '', 'fields')}
${form(`${hid('do', 'remove')}${hid('id', g.id)}<button type="submit" onclick="return confirm('Remove this guest?')">Remove</button>`, '', 'fields')}
</details></li>`;

  function guestsTab(): string {
    const c = d.view.counts;
    const groups = d.settings.groups.map((grp) => {
      const list = d.view.guests.filter((g) => g.group === grp.id);
      return list.length ? `<h2>${e(grp.name)}</h2><ul class="guests">${list.map(guestItem).join('')}</ul>` : '';
    }).join('');
    // A guest whose group was removed (say by a stale read) stays reachable, so it can be moved or removed.
    const unknown = d.view.guests.filter((g) => !d.settings.groups.some((grp) => grp.id === g.group));
    return `<p class="counts">${c.total} ${c.total === 1 ? 'guest' : 'guests'}: ${c.his} his, ${c.hers} hers, ${c.both} both. ${c.must} must, ${c.hope} hope, ${c.maybe} maybe.</p>
<details class="add"${open('add-guest') ? ' open' : ''}><summary>Add a guest</summary>
${form(`${hid('do', 'add-guest')}${guestFields('add-guest', '')}<button type="submit" class="main">Add</button>`, '', 'fields')}
</details>
${groups}${unknown.length ? `<h2>Not in a group</h2><ul class="guests">${unknown.map(guestItem).join('')}</ul>` : ''}
${d.view.guests.length ? '' : '<p class="empty">No one on the list yet.</p>'}`;
  }

  function topicTab(): string {
    const t = d.view.topics.find((x) => x.id === tab)!;
    return `<details class="add"${open('add-idea') ? ' open' : ''}><summary>Add an idea</summary>
${form(`${hid('do', 'add-idea')}${ideaFields('add-idea', '')}<button type="submit" class="main">Add</button>`, ' enctype="multipart/form-data"', 'fields')}
</details>
${t.ideas.length ? t.ideas.map(ideaCard).join('\n') : '<p class="empty">Nothing here yet.</p>'}`;
  }

  function settingsBlock(): string {
    const list = (kind: 'topic' | 'group', items: { id: string; name: string }[], empty: (id: string) => boolean) => `<ul>${items.map((x) => `<li>
${form(`${hid('do', `${kind}-rename`)}${hid('id', x.id)}<input type="text" name="name" maxlength="${WEDDING_LIMITS.name}" value="${e(x.name)}" aria-label="Name"><button type="submit">Rename</button>`)}
${empty(x.id) && items.length > 1 ? form(`${hid('do', `${kind}-remove`)}${hid('id', x.id)}<button type="submit">Remove</button>`, '', 'remove') : ''}
</li>`).join('')}</ul>
${form(`${hid('do', `${kind}-add`)}<input type="text" name="name" maxlength="${WEDDING_LIMITS.name}" placeholder="A new ${kind}" aria-label="A new ${kind}"><button type="submit">Add</button>`, '', 'comment-form')}`;
    const settingsOpen = Boolean(d.draft?.form?.startsWith('topic-') || d.draft?.form?.startsWith('group-'));
    return `<details class="settings"${settingsOpen ? ' open' : ''}><summary>Topics and groups</summary>
${settingsOpen && d.error ? `<p class="error" role="alert">${e(d.error)}</p>` : ''}
<h2>Topics</h2>${list('topic', d.view.topics, (id) => !d.view.topics.find((t) => t.id === id)!.ideas.length)}
<h2>Guest groups</h2>${list('group', d.settings.groups, (id) => !d.view.guests.some((g) => g.group === id))}
</details>`;
  }

  const soFar = d.view.chosen.length
    ? `<section class="so-far"><h2>Our wedding so far</h2><ul>${d.view.chosen.map((i) => `<li><a href="${e(topicLink(i))}">${i.photo ? `<img src="${e(`${d.mediaBase}/${i.photo.key}`)}" alt="" loading="lazy">` : ''}</a>
<b>${e(i.title)}</b><small>${e(d.view.topics.find((t) => t.ideas.some((x) => x.id === i.id))?.name ?? '')}</small>
${i.colours.length ? `<div class="palette">${i.colours.map((c) => `<i style="background:${e(c)}"></i>`).join('')}</div>` : ''}</li>`).join('')}</ul></section>`
    : '';
  const talk = d.view.talk.length
    ? `<p class="talk"><b>To talk about:</b>${d.view.talk.map((i) => `<a href="${e(topicLink(i))}">${e(i.title)}</a>`).join('')}</p>`
    : '';
  const guestsNew = d.view.guests.some((g) => g.isNew);
  const tabs = `<nav class="tabs" aria-label="Topics">${d.view.topics.map((t) =>
    `<a class="tab${t.id === tab ? ' on' : ''}" href="${e(`${d.home}?tab=${encodeURIComponent(t.id)}`)}"${t.id === tab ? ' aria-current="page"' : ''}>${e(t.name)}${t.newCount ? '<i class="dot" aria-label="new"></i>' : ''}</a>`).join('')}
<a class="tab${tab === 'guests' ? ' on' : ''}" href="${e(`${d.home}?tab=guests`)}"${tab === 'guests' ? ' aria-current="page"' : ''}>Guests${guestsNew ? '<i class="dot" aria-label="new"></i>' : ''}</a></nav>`;
  // Forms that show their own error; anything else (a reaction, a flag, choosing) shows it at the top.
  const ownError = (f = '') => ['add-idea', 'edit-idea', 'comment', 'add-guest', 'edit-guest'].includes(f) || f.startsWith('topic-') || f.startsWith('group-');
  const looseError = d.error && !ownError(d.draft?.form) ? `<p class="error" role="alert">${e(d.error)}</p>` : '';

  return shell('Our wedding', WEDDING_STYLE, `
<p class="top"><a href="${e(d.back)}">Back</a></p>
<h1>Our wedding</h1>
${looseError}${soFar}${talk}${tabs}
${tab === 'guests' ? guestsTab() : topicTab()}
${settingsBlock()}`, READER_FONTS);
}
