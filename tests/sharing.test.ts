import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { parseHTML } from 'linkedom';

const load = (file: string) => parseHTML(readFileSync(file, 'utf-8')).document;
const meta = (doc: Document, name: string) =>
  doc.querySelector(`meta[property="${name}"], meta[name="${name}"]`)?.getAttribute('content');

describe('link previews', () => {
  it.each([
    ['dist/index.html', 'https://rolfll.com/'],
    ['dist/works/index.html', 'https://rolfll.com/works/'],
    ['dist/resume/index.html', 'https://rolfll.com/resume/'],
    ['dist/contact/index.html', 'https://rolfll.com/contact/'],
  ])('%s carries a title, text, image and its own address', (file, url) => {
    const doc = load(file);
    expect(meta(doc, 'og:title')).toBe(doc.querySelector('title')?.textContent);
    expect(meta(doc, 'og:description')).toBe(meta(doc, 'description'));
    expect(meta(doc, 'og:image')).toBe('https://rolfll.com/og.png');
    expect(meta(doc, 'twitter:card')).toBe('summary_large_image');
    expect(meta(doc, 'og:url')).toBe(url);
    expect(doc.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(url);
    expect(existsSync('dist/og.png')).toBe(true);
  });

  it('the home title leads with the name', () => {
    expect(load('dist/index.html').querySelector('title')?.textContent).toMatch(/^Rolf Lyneborg Lund/);
  });

  it('the 404 page stays out of search and claims no address', () => {
    const doc = load('dist/404.html');
    expect(meta(doc, 'robots')).toBe('noindex');
    expect(doc.querySelector('link[rel="canonical"]')).toBeNull();
  });
});

describe('text contrast', () => {
  const css = readFileSync('src/styles/global.css', 'utf-8');
  const hex = (name: string) => css.match(new RegExp(`--${name}: (#[0-9a-f]{6})`))![1];
  const light = (h: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255)
      .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  it.each(['text', 'heading', 'muted', 'dim', 'faint', 'accent'])('--%s reaches 4.5:1 on both backgrounds', (name) => {
    for (const bg of ['bg', 'panel']) {
      expect((light(hex(name)) + 0.05) / (light(hex(bg)) + 0.05)).toBeGreaterThanOrEqual(4.5);
    }
  });
});
