import { mount } from 'svelte';
import { webPlatform, type PlatformStorage } from '@yawelo-idle/platform';
import {
  createSettingsStore,
  Game,
  keepChoice,
  readChoice,
  type StartChoice,
  type UiLocale,
} from '@yawelo-idle/ui/start';
import '@yawelo-idle/ui/theme.css';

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

const { storage } = webPlatform();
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
  },
});
