import { describe, expect, it } from 'vitest';
import { missingFromDev } from './live-pages';

const page = (head: string, main: string): string =>
  `<html><head>${head}</head><body><p class="dev-strip">x</p><main class="stage">${main}</main></body></html>`;
const STYLE = '<link rel="stylesheet" href="/_astro/holding.abc.css">';
const LIVE = page(
  STYLE,
  '<h1>Yawelo Idle</h1><p>Coming soon</p><video poster="https://media.example/p.jpg"><source src="https://media.example/v.mp4"></video><p><a class="roadmap-link" href="/roadmap">Follow the progress</a></p>',
);

describe('a dev page against its live page (#1173 AC3)', () => {
  it('finds nothing missing when dev shows the same page', () => {
    expect(missingFromDev(LIVE, LIVE)).toEqual([]);
  });

  it('allows dev to add to the page', () => {
    const dev = LIVE.replace('</main>', '<p>Something new</p></main>');
    expect(missingFromDev(LIVE, dev)).toEqual([]);
  });

  it('ignores the build’s own hashed file names', () => {
    const dev = LIVE.replace(
      '/_astro/holding.abc.css',
      '/_site/holding.def.css',
    );
    expect(missingFromDev(LIVE, dev)).toEqual([]);
  });

  it('names text live shows and dev does not', () => {
    const dev = LIVE.replace('<p>Coming soon</p>', '');
    expect(missingFromDev(LIVE, dev)).toEqual(['text: Coming soon']);
  });

  it('names a link live has and dev does not', () => {
    const dev = LIVE.replace(' href="/roadmap"', '');
    expect(missingFromDev(LIVE, dev)).toEqual(['address: /roadmap']);
  });

  it('names the video when dev drops it', () => {
    const dev = LIVE.replace(/<video.*<\/video>/, '');
    expect(missingFromDev(LIVE, dev)).toEqual([
      'address: https://media.example/p.jpg',
      'address: https://media.example/v.mp4',
    ]);
  });

  it('does not count text outside the page’s main part', () => {
    const live = LIVE.replace('<main', '<nav>Bahasa Indonesia</nav><main');
    expect(missingFromDev(live, LIVE)).toEqual([]);
  });

  it('names a stylesheet live loads and dev does not, the white page Shyden saw', () => {
    const dev = LIVE.replace(STYLE, '');
    expect(missingFromDev(LIVE, dev)).toEqual(['stylesheet: holding']);
  });

  it('names a stylesheet live loads when dev loads only another one, the unstyled roadmap frame', () => {
    const live = LIVE.replace(
      STYLE,
      `${STYLE}<link rel="stylesheet" href="/_astro/VoyageMap.x1.css">`,
    );
    const dev = live.replace(STYLE, '');
    expect(missingFromDev(live, dev)).toEqual(['stylesheet: holding']);
  });

  it('matches a stylesheet by its name, whatever its hash and folder', () => {
    const dev = LIVE.replace(
      '/_astro/holding.abc.css',
      '/_site/holding.Q-9_z.css',
    );
    expect(missingFromDev(LIVE, dev)).toEqual([]);
  });

  it('matches a stylesheet whose name carries Astro 7.5’s scope hash, which differs between dev and live', () => {
    const live = LIVE.replace(
      STYLE,
      '<link rel="stylesheet" href="/_astro/VoyageMap-6db8c48b.Ym0K-rua.css">',
    );
    const dev = LIVE.replace(
      STYLE,
      '<link rel="stylesheet" href="/_site/VoyageMap-b63f4237.Ym0K-rua.css">',
    );
    expect(missingFromDev(live, dev)).toEqual([]);
  });

  it('names a stylesheet with Astro 7.5’s scope hash that dev does not load', () => {
    const live = LIVE.replace(
      STYLE,
      `${STYLE}<link rel="stylesheet" href="/_astro/VoyageMap-6db8c48b.Ym0K-rua.css">`,
    );
    expect(missingFromDev(live, LIVE)).toEqual(['stylesheet: VoyageMap']);
  });

  it('names a dev page with no main part at all', () => {
    expect(missingFromDev(LIVE, '<html><body>Hi</body></html>')).toContain(
      'text: Yawelo Idle',
    );
  });
});
