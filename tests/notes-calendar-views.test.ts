import { describe, it, expect } from 'vitest';
import { calendarWallItem, calendarPage } from '../worker/calendar-views';
import type { Plan } from '../worker/calendar';

const id = (n: number) => `${String(n).repeat(8)}-${String(n).repeat(4)}-4${String(n).repeat(3)}-8${String(n).repeat(3)}-${String(n).repeat(12)}`;
const plan: Plan = {
  stretches: [
    { id: id(1), kind: 'sg', start: '2031-05-06', end: '2031-05-15' },
    { id: id(2), kind: 'dk', start: '2031-05-17', end: '2031-05-24' },
    { id: id(3), kind: 'highlight', start: '2031-06-09', end: '2031-06-15', label: 'Holiday <b>' },
  ],
  travel: [
    { id: id(4), date: '2031-05-05', note: 'Arrive' },
    { id: id(5), date: '2031-05-16', note: 'Fly together' },
    { id: id(6), date: '2031-05-25', note: 'Back' },
  ],
  updated: '2031-04-27T10:00:00.000Z',
};
const HREF = '/for-you/reading-room/calendar';

describe('the calendar on the wall', () => {
  it('counts down to the next time together', () => {
    const html = calendarWallItem({ plan, today: '2031-05-03', href: HREF, isNew: false });
    expect(html).toContain(`href="${HREF}"`);
    expect(html).toContain('May');
    expect(html).toContain('Together again in 2 days');
    expect(html).not.toMatch(/class="[^"]*wall-cal[^"]*new/);
  });

  it('says tomorrow and now', () => {
    expect(calendarWallItem({ plan, today: '2031-05-04', href: HREF, isNew: false })).toContain('Together again tomorrow');
    expect(calendarWallItem({ plan, today: '2031-05-12', href: HREF, isNew: true })).toContain('Together now');
  });

  it('has a dot after a change and is absent with no plan', () => {
    expect(calendarWallItem({ plan, today: '2031-05-12', href: HREF, isNew: true })).toMatch(/class="wall-cal new"/);
    expect(calendarWallItem({ plan: { stretches: [], travel: [], updated: '' }, today: '2031-05-12', href: HREF, isNew: true })).toBe('');
  });
});

describe('the open calendar', () => {
  const page = (month: string, today = '2031-05-12') => calendarPage({ plan, today, month, back: '/for-you/reading-room', monthHref: (m) => `${HREF}?m=${m}` });

  it('flips only within the plan', () => {
    const jan = page('2031-05');
    expect(jan).toContain(`href="${HREF}?m=2031-06"`);
    expect(jan).not.toContain(`href="${HREF}?m=2031-04"`);
    expect(page('2031-06')).toContain(`href="${HREF}?m=2031-05"`);
    expect(jan).toContain('May 2031');
  });

  it('colours days, splits travel days and rings today', () => {
    const jan = page('2031-05');
    expect(jan).toMatch(/class="day sg today"[^>]*><b>12</);
    expect(jan).toMatch(/class="day dk"[^>]*><b>22</);
    expect(jan).toMatch(/class="day apart"[^>]*><b>30</);
    expect(jan).toMatch(/class="day travel" style="--from:var\(--sg\);--to:var\(--dk\)"[^>]*><b>16</);
  });

  it('numbers weeks the ISO way', () => {
    const jan = page('2031-05');
    expect(jan).toMatch(/<span class="wk">18<\/span><span class="empty">/);
    expect(jan).toMatch(/<span class="wk">19<\/span><div class="day travel"[^>]*><b>5</);
    expect(jan).toMatch(/<span class="wk">22<\/span><div[^>]*><b>26</);
  });

  it('outlines highlights and lists notes, escaped', () => {
    const feb = page('2031-06');
    expect(feb).toMatch(/class="day apart hl"[^>]*><b>11</);
    expect(feb).toContain('9–15');
    expect(feb).toContain('Holiday &lt;b&gt;');
    expect(feb).not.toContain('Holiday <b>');
  });

  it('shows the count, the legend and the way back', () => {
    const jan = page('2031-05');
    expect(jan).toContain('21 days together');
    expect(jan).toContain('5–25 May');
    expect(jan).not.toContain('6–15 May');
    for (const word of ['Together in Singapore', 'Together in Denmark', 'Apart', 'Travel day', 'Back to the reading room']) expect(jan).toContain(word);
  });

  it('names no one in its heading', () => {
    expect(page('2031-05')).toContain('<h1>Our calendar</h1>');
  });

  it('records the visit only on her page', () => {
    expect(page('2031-05')).not.toContain('data-seen');
    const hers = calendarPage({ plan, today: '2031-05-12', month: '2031-05', back: '/b', monthHref: (m) => m, seenAction: '/for-you/reading-room/calendar/seen', csrf: 'tok' });
    expect(hers).toContain('data-seen="/for-you/reading-room/calendar/seen"');
    expect(hers).toContain(`data-updated="${plan.updated}"`);
  });
});
