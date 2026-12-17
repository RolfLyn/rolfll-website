import { daysBetween } from './dates';

/** The day they start living together. */
export const TOGETHER_FROM = '2027-07-01';
/** How many days after that the welcome stays on the page. */
const WELCOME_DAYS = 6;

export type Countdown = { state: 'counting'; sleeps: number } | { state: 'here' };

/** Where the countdown stands on her day `today`; null once the welcome week is over. */
export function countdown(today: string): Countdown | null {
  const sleeps = daysBetween(today, TOGETHER_FROM);
  if (sleeps > 0) return { state: 'counting', sleeps };
  return -sleeps <= WELCOME_DAYS ? { state: 'here' } : null;
}

export function countdownMarkup(c: Countdown): string {
  if (c.state === 'here') return '<p class="countdown here"><span class="countdown-number">Welcome home</span></p>';
  return `<p class="countdown"><span class="countdown-number">${c.sleeps}</span>
<span class="countdown-line">${c.sleeps === 1 ? 'sleep' : 'sleeps'} until we live together</span></p>`;
}

export const COUNTDOWN_STYLE = `
.countdown { text-align: center; margin: 0 0 2.75rem; animation: rise 1.8s ease-out both; }
.countdown-number { display: block; font-size: clamp(4.5rem, 22vw, 7.5rem); line-height: 1; font-weight: 500; color: var(--accent); font-variant-numeric: lining-nums; }
.countdown.here .countdown-number { font-size: clamp(2.6rem, 11vw, 4rem); font-style: italic; }
.countdown-line { display: block; margin-top: 0.4rem; font-size: 1.25rem; font-style: italic; color: var(--muted); }
@media (prefers-reduced-motion: reduce) { .countdown { animation: none; } }
`;
