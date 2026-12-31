import { expect, test, type Page } from '@playwright/test';
import { build, type Plugin } from 'esbuild';
import tones from './audio-tones/tones.json' with { type: 'json' };

/**
 * The audio engine in every desktop browser (#290 AC2, AC4, AC6), over
 * the browser's real Web Audio API (tests/engines/audio-engine-page.ts) and
 * real files from the page server: the CC0 test tones, a file that is not
 * audio, and one that is not there. Driven by a real click or key press.
 * AC3 (a hidden page pauses music) is proven on the real-device run, not
 * here: every Playwright page acts as the foreground tab
 * (microsoft/playwright#2286), so a desktop browser cannot hide one by
 * real input (Shyden, 2026-12-27).
 */

interface Seen {
  contexts: number;
  state: string;
  loops: number;
  effects: number;
}

interface EngineGlobal {
  yaweloIdleAudio: {
    playMusic(id: string): void;
    playSfx(id: string): void;
    seen(): Seen;
  };
}

let bundle = '';

/**
 * The web platform ships only the sounds its audio manifest lists (#1538).
 * The bundle keeps the shipped code and swaps in a manifest of the test
 * tones, plus `missing` (absent from the server) and `corrupt` (not audio),
 * listed so the engine's failure paths are reached as a bad release would
 * reach them.
 */
const testManifest: Plugin = {
  name: 'test-audio-manifest',
  setup(plugin) {
    plugin.onResolve(
      { filter: /^@yawelo-idle\/content\/audio\/manifest\.json$/ },
      (args) => ({ path: args.path, namespace: 'test-audio-manifest' }),
    );
    plugin.onLoad({ filter: /.*/, namespace: 'test-audio-manifest' }, () => ({
      contents: JSON.stringify([
        ...tones,
        { id: 'missing' },
        { id: 'corrupt' },
      ]),
      loader: 'json',
    }));
  },
};

test.beforeAll(async () => {
  const result = await build({
    stdin: {
      contents:
        "export { playMusic, playSfx, seen } from './audio-engine-page';",
      resolveDir: 'tests/engines',
      loader: 'ts',
    },
    bundle: true,
    write: false,
    format: 'iife',
    globalName: 'yaweloIdleAudio',
    platform: 'browser',
    plugins: [testManifest],
    logLevel: 'error',
  });
  bundle = result.outputFiles[0]?.text ?? '';
  expect(bundle).toContain('yaweloIdleAudio');
});

const open = async (page: Page): Promise<string[]> => {
  const warnings: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'warning') warnings.push(message.text());
  });
  await page.goto('/');
  await page.addScriptTag({ content: bundle });
  return warnings;
};

const seen = (page: Page): Promise<Seen> =>
  page.evaluate(() =>
    (globalThis as unknown as EngineGlobal).yaweloIdleAudio.seen(),
  );

const ask = (page: Page, call: 'playMusic' | 'playSfx', id: string) =>
  page.evaluate(
    ([name, sound]) => {
      (globalThis as unknown as EngineGlobal).yaweloIdleAudio[name](sound);
    },
    [call, id] as const,
  );

test('nothing sounds before the first click; then music, a voice cap and failures logged once', async ({
  page,
}) => {
  const warnings = await open(page);

  // AC2: no AudioContext and no sound before the player acts.
  await ask(page, 'playMusic', 'tone-18');
  await ask(page, 'playSfx', 'beep-3');
  expect(await seen(page)).toEqual({
    contexts: 0,
    state: 'none',
    loops: 0,
    effects: 0,
  });

  // The first real click unlocks it, and the queued music starts.
  await page.mouse.click(20, 20);
  // The page's warnings ride along, so a context that stays suspended names why.
  await expect
    .poll(async () => ({ ...(await seen(page)), warnings }))
    .toEqual({
      contexts: 1,
      state: 'running',
      loops: 1,
      effects: 0,
      warnings: [],
    });

  // AC4: a missing file and a file that is not audio, each logged once and
  // never played. Before AC6, whose four voices would leave none to load them.
  for (const id of ['missing', 'missing', 'corrupt', 'corrupt'])
    await ask(page, 'playSfx', id);
  await expect
    .poll(() => warnings.filter((w) => w.startsWith('audio: ')).length)
    .toBe(2);
  expect(warnings.filter((w) => w.startsWith('audio: '))).toEqual([
    'audio: missing failed to load (HTTP 404)',
    expect.stringMatching(/^audio: corrupt failed to decode \(.+\)$/),
  ]);
  expect((await seen(page)).effects).toBe(0);

  // AC6: six effects at once play as four.
  for (let n = 0; n < 6; n += 1) await ask(page, 'playSfx', 'beep-3');
  await expect.poll(async () => (await seen(page)).effects).toBe(4);
});

test('a first key press unlocks it too', async ({ page }) => {
  const warnings = await open(page);
  await ask(page, 'playMusic', 'tone-18');
  await page.keyboard.press('Space');
  await expect
    .poll(async () => ({ ...(await seen(page)), warnings }))
    .toMatchObject({
      contexts: 1,
      state: 'running',
      loops: 1,
      warnings: [],
    });
});
