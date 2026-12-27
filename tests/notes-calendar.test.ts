import { describe, it, expect } from 'vitest';
import {
  parseCalendar, dayLook, isTogether, daysTogether, togetherRuns, nextTogether, planMonths, pickMonth, monthNotes,
  checkStretch, checkTravel, upsertStretch, removeStretch, upsertTravel, removeTravel, type Plan,
} from '../worker/calendar';

const id = (n: number) => `${String(n).repeat(8)}-${String(n).repeat(4)}-4${String(n).repeat(3)}-8${String(n).repeat(3)}-${String(n).repeat(12)}`;
const plan: Plan = {
  stretches: [
    { id: id(1), kind: 'sg', start: '2031-05-06', end: '2031-05-15' },
    { id: id(2), kind: 'dk', start: '2031-05-17', end: '2031-05-24' },
    { id: id(3), kind: 'highlight', start: '2031-06-09', end: '2031-06-15', label: 'Holiday' },
  ],
  travel: [
    { id: id(4), date: '2031-05-05', note: 'Arrive' },
    { id: id(5), date: '2031-05-16', note: 'Fly together' },
    { id: id(6), date: '2031-05-25', note: 'Back' },
  ],
  updated: '2031-04-27T10:00:00.000Z',
};

describe('parseCalendar', () => {
  it('is an empty plan when nothing is stored', () => {
    expect(parseCalendar(null)).toEqual({ stretches: [], travel: [], updated: '' });
  });

  it('round-trips a plan and refuses a bad one', () => {
    expect(parseCalendar(JSON.stringify(plan))).toEqual(plan);
    expect(() => parseCalendar(JSON.stringify({ stretches: [{ id: id(1), kind: 'sg', start: 'x', end: '2031-05-03' }], travel: [], updated: '' }))).toThrow();
    expect(() => parseCalendar('[]')).toThrow();
  });
});

describe('each day', () => {
  it('colours together days, travel days and apart days', () => {
    expect(dayLook(plan, '2031-05-12')).toEqual({ place: 'sg' });
    expect(dayLook(plan, '2031-05-16')).toEqual({ place: 'sg', travel: { from: 'sg', to: 'dk', note: 'Fly together' } });
    expect(dayLook(plan, '2031-05-05')).toEqual({ place: 'apart', travel: { from: 'apart', to: 'sg', note: 'Arrive' } });
    expect(dayLook(plan, '2031-05-26')).toEqual({ place: 'apart' });
    expect(dayLook(plan, '2031-06-11')).toEqual({ place: 'apart', highlight: 'Holiday' });
  });

  it('keeps a lone travel day apart', () => {
    const lone: Plan = { ...plan, travel: [...plan.travel, { id: id(7), date: '2031-07-03', note: 'Alone' }] };
    expect(dayLook(lone, '2031-07-03').travel).toEqual({ from: 'apart', to: 'apart', note: 'Alone' });
    expect(isTogether(lone, '2031-07-03')).toBe(false);
  });

  it('joins together days, travel days included, into runs', () => {
    expect(togetherRuns(plan)).toEqual([{ start: '2031-05-05', end: '2031-05-25' }]);
    const two: Plan = { ...plan, stretches: [...plan.stretches, { id: id(8), kind: 'sg', start: '2031-07-03', end: '2031-07-04' }] };
    expect(togetherRuns(two)).toEqual([{ start: '2031-05-05', end: '2031-05-25' }, { start: '2031-07-03', end: '2031-07-04' }]);
    expect(togetherRuns({ stretches: [], travel: [], updated: '' })).toEqual([]);
  });

  it('counts together days including the travel days around them', () => {
    expect(daysTogether(plan)).toBe(21);
  });
});

describe('next time together', () => {
  it('counts down, says now, and goes quiet when nothing is ahead', () => {
    expect(nextTogether(plan, '2031-05-03')).toEqual({ inDays: 2 });
    expect(nextTogether(plan, '2031-05-04')).toEqual({ inDays: 1 });
    expect(nextTogether(plan, '2031-05-12')).toEqual({ now: true });
    expect(nextTogether(plan, '2031-05-16')).toEqual({ now: true });
    expect(nextTogether(plan, '2031-06-01')).toBeNull();
  });
});

describe('months', () => {
  it('lists the plan months and picks the one to open', () => {
    expect(planMonths(plan)).toEqual(['2031-05', '2031-06']);
    expect(pickMonth(plan, '2031-04-27', null)).toBe('2031-05');
    expect(pickMonth(plan, '2031-06-06', null)).toBe('2031-06');
    expect(pickMonth(plan, '2031-07-12', null)).toBe('2031-06');
    expect(pickMonth(plan, '2031-05-07', '2031-06')).toBe('2031-06');
    expect(pickMonth(plan, '2031-05-07', 'nonsense')).toBe('2031-05');
    expect(pickMonth(plan, '2031-05-07', '2035-01')).toBe('2031-06');
    expect(pickMonth(plan, '2031-05-07', '2020-01')).toBe('2031-05');
  });

  it('keeps an empty plan on a sane month', () => {
    expect(pickMonth({ stretches: [], travel: [], updated: '' }, '2031-05-12', '9999-12')).toBe('2031-05');
  });

  it('lists a month notes in date order', () => {
    expect(monthNotes(plan, '2031-05')).toEqual([{ day: '5', text: 'Arrive' }, { day: '16', text: 'Fly together' }, { day: '25', text: 'Back' }]);
    expect(monthNotes(plan, '2031-06')).toEqual([{ day: '9–15', text: 'Holiday' }]);
  });
});

describe('changing the plan', () => {
  it('refuses bad dates, overlaps and a highlight without a label', () => {
    expect(checkStretch(plan, { kind: 'sg', start: '2031-07-07', end: '2031-07-03', label: '' }).error).toBe('Dates must be real dates, and the end on or after the start.');
    expect(checkStretch(plan, { kind: 'sg', start: '2031-06-33', end: '2031-07-03', label: '' }).error).toBe('Dates must be real dates, and the end on or after the start.');
    expect(checkStretch(plan, { kind: 'sg', start: '2031-05-22', end: '2031-05-27', label: '' }).error).toBe('That overlaps another together stretch.');
    expect(checkStretch(plan, { kind: 'highlight', start: '2031-05-22', end: '2031-05-27', label: '' }).error).toBe('A highlight needs a label of up to 80 characters.');
    expect(checkTravel(plan, { date: '2031-06-01', note: '' }).error).toBe('A travel day needs a date and a note of up to 80 characters.');
  });

  it('refuses dates outside this century', () => {
    expect(checkStretch(plan, { kind: 'sg', start: '9999-01-01', end: '9999-01-02', label: '' }).error).toBe('Dates must be real dates, and the end on or after the start.');
    expect(checkTravel(plan, { date: '2207-01-01', note: 'Typo' }).error).toBe('A travel day needs a date and a note of up to 80 characters.');
  });

  it('allows a highlight over anything and an edit of a stretch over itself', () => {
    expect(checkStretch(plan, { kind: 'highlight', start: '2031-05-12', end: '2031-05-18', label: 'Party' }).stretch).toMatchObject({ kind: 'highlight', label: 'Party' });
    expect(checkStretch(plan, { id: id(1), kind: 'sg', start: '2031-05-06', end: '2031-05-14', label: '' }).stretch).toMatchObject({ id: id(1), end: '2031-05-14' });
  });

  it('keeps both lists in date order', () => {
    const early = checkStretch(plan, { kind: 'dk', start: '2031-04-01', end: '2031-04-02', label: '' }).stretch!;
    expect(upsertStretch(plan, early).stretches[0].id).toBe(early.id);
    expect(removeStretch(plan, id(1)).stretches.map((s) => s.id)).toEqual([id(2), id(3)]);
    const t = checkTravel(plan, { date: '2031-05-12', note: 'Hop' }).travel!;
    expect(upsertTravel(plan, t).travel.map((x) => x.date)).toEqual(['2031-05-05', '2031-05-12', '2031-05-16', '2031-05-25']);
    expect(removeTravel(plan, id(4)).travel).toHaveLength(2);
  });
});
