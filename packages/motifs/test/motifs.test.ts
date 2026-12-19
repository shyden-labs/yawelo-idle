import { describe, expect, it } from 'vitest';
import enId from '../../content/courses/en-id.json' with { type: 'json' };
import idEn from '../../content/courses/id-en.json' with { type: 'json' };
import { MOTIF_IDS, motifSvg } from '../src/index';

/**
 * The motif generator (#126; spec §7): each course's patterns as SVG text,
 * the same text for the same inputs, painted in the game's colour tokens
 * alone. How they look in a browser is judged in tests/web/motifs.spec.ts.
 */
const PALETTE = ['bg', 'gold', 'jawa-accent'] as const;
const DRAWN = [
  'kawung',
  'parang',
  'mega-mendung',
  'truntum',
  'songket',
  'tartan',
  'knotwork',
  'quilt-block',
] as const;

const RECORDS = [...enId.motifs, ...idEn.motifs];

describe.each(DRAWN)('%s', (id) => {
  const draw = (): string => motifSvg(id, PALETTE, 96);

  it('is the picture kept beside this test', async () => {
    await expect(draw()).toMatchFileSnapshot(`golden/${id}.svg`);
  });

  it('is the same text every time', () => {
    const first = draw();
    motifSvg(id, ['surface', 'ink', 'line'], 40);
    expect(draw()).toBe(first);
  });

  it('holds shapes alone: no script, style, handler or outside address', () => {
    const svg = draw().replace('xmlns="http://www.w3.org/2000/svg"', '');
    const names = new Set(
      [...svg.matchAll(/<([^\s/>]+)/g)].map(([, name]) => name),
    );
    expect(
      [...names].filter(
        (name) =>
          !['svg', 'defs', 'pattern', 'path', 'rect', 'g'].includes(name ?? ''),
      ),
    ).toEqual([]);
    expect(svg).not.toMatch(/\son|\shref|\sstyle|:\/\/|@import/i);
  });

  it('paints in all three of its palette’s tokens and nothing else', () => {
    const paints = [...draw().matchAll(/ (?:fill|stroke)="([^"]*)"/g)]
      .map(([, paint]) => paint)
      .filter((paint) => paint !== 'none' && !paint?.startsWith('url(#'));
    expect(new Set(paints)).toEqual(
      new Set(['var(--bg)', 'var(--gold)', 'var(--jawa-accent)']),
    );
  });

  it('is decoration: hidden from assistive technology', () => {
    expect(draw()).toMatch(/^<svg [^>]*aria-hidden="true"/);
  });

  it('repeats at the size asked for', () => {
    expect(motifSvg(id, PALETTE, 40)).toContain(' width="40" height="40" ');
  });

  it('shares no pattern name with another size or palette on the page', () => {
    const name = (svg: string): string | undefined =>
      /<pattern id="([^"]+)"/.exec(svg)?.[1];
    const names = [
      draw(),
      motifSvg(id, PALETTE, 40),
      motifSvg(id, ['bg', 'gold', 'bali-accent'], 96),
    ].map(name);
    expect(names).not.toContain(undefined);
    expect(new Set(names).size).toBe(3);
  });
});

describe('the courses and the generator agree', () => {
  it.each(RECORDS.map(({ id, generator }) => [id, generator] as const))(
    'draws %s',
    (_, generator) => {
      expect(MOTIF_IDS).toContain(generator);
    },
  );

  it('draws nothing that no record names', () => {
    expect([...MOTIF_IDS].sort()).toEqual(
      [...new Set(RECORDS.map(({ generator }) => generator))].sort(),
    );
  });

  it.each(RECORDS.map((record) => [record.id, record] as const))(
    'draws %s from its own record',
    (_, { generator, palette }) => {
      expect(motifSvg(generator, palette, 96)).toContain(
        `var(--${palette[2] ?? ''})`,
      );
    },
  );
});

describe('what it refuses', () => {
  it('a motif it cannot draw', () => {
    expect(() => motifSvg('dot-painting', PALETTE, 96)).toThrow(
      'no motif named dot-painting',
    );
  });

  it('a name every object has', () => {
    expect(() => motifSvg('constructor', PALETTE, 96)).toThrow(
      'no motif named constructor',
    );
  });

  it.each([
    ['too few colours', ['bg', 'gold']],
    ['too many colours', ['bg', 'gold', 'line', 'ink']],
    ['a raw colour', ['bg', 'gold', '#b5651d']],
    ['markup', ['bg', 'gold', 'x)"/><script>']],
  ])('%s', (_, palette) => {
    expect(() => motifSvg('kawung', palette, 96)).toThrow(
      'a motif’s palette is three colour tokens: ground, line and accent',
    );
  });

  it.each([0, -1, Number.NaN, Number.POSITIVE_INFINITY])(
    'a size of %s',
    (size) => {
      expect(() => motifSvg('kawung', PALETTE, size)).toThrow(
        'a motif’s size is a length above 0',
      );
    },
  );
});

describe('cost', () => {
  it('draws all eight, 25 times over, in under 250 ms of CPU', () => {
    const before = process.cpuUsage();
    for (let round = 0; round < 25; round += 1)
      for (const { generator, palette } of RECORDS)
        motifSvg(generator, palette, 96 + round);
    const { user, system } = process.cpuUsage(before);
    expect((user + system) / 1000).toBeLessThan(250);
  });
});
