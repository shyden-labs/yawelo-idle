import { expect, test, type Page } from '@playwright/test';
import { build } from 'esbuild';

/**
 * The audio engine in every desktop browser (#290 AC2, AC3, AC4, AC6), over
 * the browser's real Web Audio API (tests/engines/audio-engine-page.ts) and
 * real files from the page server: the CC0 test tones, a file that is not
 * audio, and one that is not there. Driven by a real click or key press;
 * the page is hidden by bringing another tab to the front.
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

test('nothing sounds before the first click; then music, a voice cap, failures logged once, and a hidden page', async ({
  page,
  context,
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

  // AC3: another tab in front hides the page; music pauses; back, it resumes.
  const other = await context.newPage();
  await other.bringToFront();
  await expect
    .poll(() => page.evaluate(() => document.visibilityState))
    .toBe('hidden');
  await expect.poll(async () => (await seen(page)).state).toBe('suspended');
  await ask(page, 'playSfx', 'beep-3');
  await page.bringToFront();
  await expect
    .poll(() => page.evaluate(() => document.visibilityState))
    .toBe('visible');
  await expect.poll(async () => (await seen(page)).state).toBe('running');
  expect((await seen(page)).effects).toBe(4);
  await other.close();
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
