import { mount } from 'svelte';
import { wallMs } from '@yawelo-idle/core';
import {
  webPlatform,
  type DesktopBridge,
  type Platform,
  type PlatformStorage,
} from '@yawelo-idle/platform';
import { intervalEvery } from '@yawelo-idle/ui/game-store';
import {
  createSettingsStore,
  Game,
  keepChoice,
  readChoice,
  type CourseId,
  type StartChoice,
  type UiLocale,
} from '@yawelo-idle/ui/start';
import '@yawelo-idle/ui/theme.css';
import {
  pageToken,
  startVisitCounter,
} from '@yawelo-idle/platform/visit-counter';

/**
 * The unfinished game at /play/game/ (#127), on DEV alone: the first-launch
 * screen, opened in the language the player chose at an earlier launch, else
 * in the browser's language when it is Indonesian, with the break reminder
 * over it (#1415), as the stored settings say.
 */
const target = document.getElementById('app');
if (target === null) {
  throw new Error('play/game/index.html has no #app element to mount into');
}

// Cloudflare's cookieless visit counter, while the visitor counts (#1567).
startVisitCounter(document, localStorage, pageToken(document));

/** The choice kept at an earlier launch; none when storage cannot say. */
async function earlierChoice(
  storage: PlatformStorage,
): Promise<StartChoice | undefined> {
  try {
    return await readChoice(storage);
  } catch {
    return undefined;
  }
}

declare global {
  interface Window {
    /** The desktop shell's bridge, set by its preload alone (#257). */
    readonly yaweloDesktop?: DesktopBridge;
  }
}

/**
 * The platform the game runs on: the desktop shell's, over the bridge its
 * preload gave, or else the browser's. The shell's renderer is fetched only
 * inside the shell, so the browser's first paint pays nothing for it.
 */
async function choosePlatform(): Promise<Platform> {
  const base = webPlatform();
  const bridge = window.yaweloDesktop;
  if (bridge === undefined) return base;
  const { createElectronPlatform } =
    await import('@yawelo-idle/platform/electron');
  return createElectronPlatform(bridge, base);
}

const { storage, lifecycle, audio } = await choosePlatform();

/**
 * Each course's pack, fetched only when the player starts it, so neither
 * costs the first paint anything (#123 AC4).
 */
const PACKS: Record<CourseId, () => Promise<{ default: unknown }>> = {
  'en-id': () => import('@yawelo-idle/content/courses/en-id.json'),
  'id-en': () => import('@yawelo-idle/content/courses/id-en.json'),
};
const earlier = await earlierChoice(storage);
const opening: UiLocale =
  earlier?.locale ?? (navigator.language.startsWith('id') ? 'id' : 'en');
const settings = createSettingsStore(storage);
await settings.load().catch(() => {
  // A browser that refuses storage keeps the defaults: the reminder on.
});

// The page speaks the language the screen speaks, from the moment it opens
// (#127 AC3), so a screen reader reads it in that language.
/** Keeps the player's choice, at the start and after each change in Settings. */
function keep(choice: StartChoice): void {
  keepChoice(storage, choice).catch(() => {
    // A browser that refuses storage still plays; the next launch
    // asks again, and nothing else is lost.
  });
}

export default mount(Game, {
  target,
  props: {
    locale: opening,
    kept: earlier,
    settings,
    onlocale: (spoken: UiLocale) => {
      document.documentElement.lang = spoken;
    },
    onstart: keep,
    onchange: keep,
    play: {
      loadPack: async (course: CourseId) => (await PACKS[course]()).default,
      audio,
      lifecycle,
      now: () => wallMs(Date.now()),
      seed: () => Math.floor(Math.random() * 2 ** 32),
      visible: () => document.visibilityState === 'visible',
      every: intervalEvery,
    },
  },
});
