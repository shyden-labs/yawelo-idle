import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * The game's design tokens (#125; spec §7): each text and mark against the
 * ground it sits on, for both courses, on screen and in print. WCAG 2.2 AA
 * asks 4.5:1 of text and 3:1 of marks and edges. The rendered page is judged
 * in tests/web/shell.spec.ts.
 */
const SRC = new URL('../src/', import.meta.url);
const COURSES = new URL('../../content/courses/', import.meta.url);
const CSS = readFileSync(new URL('theme.css', SRC), 'utf8');

/** The declarations of the block opened by `selector` after `from`. */
function block(selector: string, from = 0): ReadonlyMap<string, string> {
  const open = CSS.indexOf(`${selector} {`, from);
  if (open < 0) throw new Error(`theme.css has no ${selector}`);
  const body = CSS.slice(CSS.indexOf('{', open) + 1, CSS.indexOf('}', open));
  return new Map(
    [...body.matchAll(/(--[a-z0-9-]+):\s*([^;]+);/g)].map(
      ([, name = '', value = '']) => [name, value] as const,
    ),
  );
}

const ID_EN = ":root[data-course='id-en']";
const print = (): number => {
  const at = CSS.indexOf('@media print');
  if (at < 0) throw new Error('theme.css has no print block');
  return at;
};

type Theme = 'en-id' | 'id-en' | 'print';
const tokens = (theme: Theme): ReadonlyMap<string, string> =>
  new Map([
    ...block(':root'),
    ...(theme === 'id-en' ? block(ID_EN) : []),
    ...(theme === 'print' ? block(ID_EN, print()) : []),
  ]);

const luminance = (colour: string): number => {
  if (!/^#[0-9a-f]{6}$/.test(colour)) throw new Error(`not a hex: ${colour}`);
  const [r = 0, g = 0, b = 0] = [1, 3, 5]
    .map((at) => parseInt(colour.slice(at, at + 2), 16) / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

const contrast = (theme: Theme, one: string, other: string): number => {
  const all = tokens(theme);
  const [light = 0, dark = 0] = [one, other]
    .map((name) => luminance(all.get(name) ?? `no ${name}`))
    .sort((a, b) => b - a);
  return (light + 0.05) / (dark + 0.05);
};

const THEMES = ['en-id', 'id-en', 'print'] as const;

const TEXT = [
  ['--ink', '--bg'],
  ['--ink', '--surface'],
  ['--ink-muted', '--bg'],
  ['--ink-muted', '--surface'],
  ['--gold', '--bg'],
  ['--gold', '--surface'],
] as const;

const MARKS = [
  ['--line', '--bg'],
  ['--line', '--surface'],
] as const;

/** Each region's accent shows on its own course's ground, and on paper. */
const ACCENTS = [
  ['--jawa-accent', 'en-id'],
  ['--bali-accent', 'en-id'],
  ['--sumatra-accent', 'en-id'],
  ['--england-accent', 'id-en'],
  ['--usa-accent', 'id-en'],
  ['--australia-accent', 'id-en'],
] as const;

describe.each(ACCENTS)('%s', (accent, course) => {
  it.each([course, 'print'] as const)('shows on the ground of %s', (theme) => {
    expect(contrast(theme, accent, '--bg')).toBeGreaterThanOrEqual(3);
  });
});

describe.each(THEMES)('%s', (theme) => {
  it.each(TEXT)('%s reads on %s', (text, ground) => {
    expect(contrast(theme, text, ground)).toBeGreaterThanOrEqual(4.5);
  });

  it.each(MARKS)('%s shows on %s', (mark, ground) => {
    expect(contrast(theme, mark, ground)).toBeGreaterThanOrEqual(3);
  });
});

/** A colour token mixed into the ground by the motifs' strength. */
const behindText = (theme: Theme, token: string): string => {
  const all = tokens(theme);
  const strength = Number(all.get('--motif-strength'));
  const [over = [], under = []] = [token, '--bg'].map((name) =>
    [1, 3, 5].map((at) =>
      parseInt((all.get(name) ?? '').slice(at, at + 2), 16),
    ),
  );
  return `#${over
    .map((v, i) => Math.round(v * strength + (under[i] ?? 0) * (1 - strength)))
    .map((v) => v.toString(16).padStart(2, '0'))
    .join('')}`;
};

describe.each(THEMES)('words over a motif, %s (#126 AC5)', (theme) => {
  const painted = ['--gold', ...ACCENTS.map(([accent]) => accent)];
  it.each(
    ['--ink', '--ink-muted', '--gold'].flatMap((text) =>
      painted.map((paint) => [text, paint] as const),
    ),
  )('%s reads where the pattern is %s', (text, paint) => {
    const [light = 0, dark = 0] = [
      luminance(tokens(theme).get(text) ?? ''),
      luminance(behindText(theme, paint)),
    ].sort((a, b) => b - a);
    expect((light + 0.05) / (dark + 0.05)).toBeGreaterThanOrEqual(4.5);
  });
});

describe('the sheet', () => {
  it.each([
    ['--bg', 'en-id', '#0b1026'],
    ['--gold', 'en-id', '#f2c45a'],
    ['--bg', 'id-en', '#0e1a33'],
    ['--gold', 'id-en', '#d4af37'],
  ] as const)('%s of %s is the shade Shyden chose', (name, course, shade) => {
    expect(tokens(course).get(name)).toBe(shade);
  });

  it.each([
    ['background', 'var(--surface)'],
    ['color', 'var(--ink)'],
    ['border', '1px solid var(--line)'],
    ['accent-color', 'var(--gold)'],
  ])('controls name their own %s, never the browser’s', (property, value) => {
    const rule = /\nbutton,\ninput,\nselect,\ntextarea \{([^}]*)\}/.exec(
      CSS,
    )?.[1];
    expect(rule).toContain(`\n  ${property}: ${value};`);
  });

  it('prints dark ink on white paper', () => {
    expect(tokens('print').get('--bg')).toBe('#ffffff');
    expect(luminance(tokens('print').get('--ink') ?? '')).toBeLessThan(0.05);
  });

  it.each(['en-id', 'id-en'])('has every colour %s’s motifs name', (course) => {
    const { motifs } = JSON.parse(
      readFileSync(new URL(`${course}.json`, COURSES), 'utf8'),
    ) as { motifs: { palette: string[] }[] };
    const names = [...new Set(motifs.flatMap(({ palette }) => palette))];
    expect(names.length).toBeGreaterThan(0);
    expect(names.filter((name) => !block(':root').has(`--${name}`))).toEqual(
      [],
    );
  });

  it.each(['--space-', '--radius-', '--text-', '--motion-'])(
    'has %s tokens',
    (prefix) => {
      const found = [...block(':root').keys()].filter((name) =>
        name.startsWith(prefix),
      );
      expect(found.length).toBeGreaterThan(0);
    },
  );
});

describe('no component writes a colour by hand', () => {
  it('each colour comes from a token', () => {
    const components = readdirSync(SRC).filter((f) => f.endsWith('.svelte'));
    expect(components.length).toBeGreaterThan(0);
    const coloured = components.filter((file) =>
      /#[0-9a-f]{3,8}\b|\b(?:rgb|hsl|oklch|color)a?\(/i.test(
        /<style[\s\S]*<\/style>/.exec(
          readFileSync(new URL(file, SRC), 'utf8'),
        )?.[0] ?? '',
      ),
    );
    expect(coloured).toEqual([]);
  });

  it('and the rules under the tokens write none either', () => {
    const rules = CSS.replace(/:root[^{]*\{[^}]*\}/g, '').replace(
      /\/\*[\s\S]*?\*\//g,
      '',
    );
    expect(rules).toContain('var(--bg)');
    expect(rules).not.toMatch(/#[0-9a-f]{3,8}\b|\b(?:rgb|hsl|oklch)a?\(/i);
  });
});
