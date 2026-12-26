import { describe, expect, it } from 'vitest';
import { rawText } from '../guards/raw-text';

/** The parser behind the catalogue-text guard (#127 AC2), case by case. */

const lines = (found: ReturnType<typeof rawText>): string[] =>
  found.map(({ line, text }) => `${String(line)}: ${text}`);

describe('rawText', () => {
  it('finds a text node', () => {
    expect(lines(rawText('<p>\n  Hello there\n</p>'))).toEqual([
      '2: Hello there',
    ]);
  });

  it('ignores whitespace between tags', () => {
    expect(rawText('<div>\n  <p>{t(locale, key)}</p>\n</div>\n')).toEqual([]);
  });

  it('finds a string literal in a tag', () => {
    expect(lines(rawText("<p>{'Hi'}</p>"))).toEqual(['1: Hi']);
  });

  it('finds a template literal with no expressions in a tag', () => {
    expect(lines(rawText('<p>{`Hi`}</p>'))).toEqual(['1: Hi']);
  });

  it('passes a tag that reads the catalogue', () => {
    expect(rawText("<p>{t('en', 'game.name')}</p>")).toEqual([]);
  });

  it.each(['alt', 'title', 'placeholder', 'aria-label', 'label'])(
    'finds a static %s',
    (name) => {
      expect(lines(rawText(`<input ${name}="Your name" />`))).toEqual([
        '1: Your name',
      ]);
    },
  );

  it.each([
    'aria-description',
    'aria-roledescription',
    'aria-valuetext',
    'aria-placeholder',
  ])('finds a static %s', (name) => {
    expect(lines(rawText(`<div ${name}="Some words"></div>`))).toEqual([
      '1: Some words',
    ]);
  });

  it.each([
    ['aria-hidden', 'true'],
    ['aria-labelledby', 'save-damaged'],
    ['aria-describedby', 'hint'],
    ['aria-live', 'polite'],
  ])('passes a static %s, a token rather than text', (name, value) => {
    expect(rawText(`<div ${name}="${value}"></div>`)).toEqual([]);
  });

  it('passes an attribute read from the catalogue', () => {
    expect(rawText("<img alt={t(locale, 'game.name')} src={src} />")).toEqual(
      [],
    );
  });

  it('passes a static attribute no one reads, such as a class', () => {
    expect(rawText('<p class="Big words">{x}</p>')).toEqual([]);
  });

  it('finds text inside {#if} and {#each} blocks and components', () => {
    const source =
      '{#if a}<b>One</b>{:else}<Thing>Two</Thing>{/if}\n{#each xs as x (x)}<i>Three</i>{/each}';
    expect(lines(rawText(source))).toEqual(['1: One', '1: Two', '2: Three']);
  });

  it('passes text in script and style', () => {
    const source =
      "<script>const s = 'Hello';</script>\n<p>{s}</p>\n<style>p::after { content: 'x'; }</style>";
    expect(rawText(source)).toEqual([]);
  });

  it('finds a <title> in svelte:head', () => {
    expect(
      lines(rawText('<svelte:head><title>Yawelo</title></svelte:head>')),
    ).toEqual(['1: Yawelo']);
  });
});
