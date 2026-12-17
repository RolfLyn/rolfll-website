import { describe, it, expect } from 'vitest';
import { countdown, countdownMarkup, TOGETHER_FROM } from '../worker/countdown';
import { readerPage } from '../worker/views';

describe('countdown', () => {
  it('lives together from 1 July 2027', () => {
    expect(TOGETHER_FROM).toBe('2027-07-01');
  });
  it('counts sleeps before the day', () => {
    expect(countdown('2026-12-17')).toEqual({ state: 'counting', sleeps: 196 });
    expect(countdown('2027-06-30')).toEqual({ state: 'counting', sleeps: 1 });
  });
  it('says welcome home on the day and the six days after, then steps aside', () => {
    expect(countdown('2027-07-01')).toEqual({ state: 'here' });
    expect(countdown('2027-07-07')).toEqual({ state: 'here' });
    expect(countdown('2027-07-08')).toBeNull();
  });
});

describe('countdown markup', () => {
  it('shows the number and the line', () => {
    const html = countdownMarkup({ state: 'counting', sleeps: 196 });
    expect(html).toContain('<span class="countdown-number">196</span>');
    expect(html).toContain('sleeps until we live together');
  });
  it('says one sleep', () => {
    expect(countdownMarkup({ state: 'counting', sleeps: 1 })).toContain('1</span>\n<span class="countdown-line">sleep until we live together');
  });
  it('says welcome home on the day', () => {
    expect(countdownMarkup({ state: 'here' })).toContain('Welcome home');
  });
});

describe('front page', () => {
  const base = { current: null, archive: [], mediaBase: '/m' };
  it('puts the countdown first, above the sky', () => {
    const sky = { state: 'growing' as const, place: 'Singapore', date: '2027-01-10', stars: [], sleeps: 24 };
    const html = readerPage({ ...base, sky, countdown: { state: 'counting', sleeps: 196 } });
    expect(html).toContain('countdown-number');
    expect(html.indexOf('class="countdown')).toBeLessThan(html.indexOf('class="sky'));
  });
  it('leaves it out when there is none', () => {
    expect(readerPage({ ...base, countdown: null })).not.toContain('class="countdown');
  });
});
