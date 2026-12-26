import { mount } from 'svelte';
import {
  StartScreen,
  type StartChoice,
  type UiLocale,
} from '@yawelo-idle/ui/start';
import '@yawelo-idle/ui/theme.css';

/**
 * The unfinished game at /play/game/ (#127), on DEV alone: the first-launch
 * screen, opened in the browser's language when it is Indonesian.
 */
const target = document.getElementById('app');
if (target === null) {
  throw new Error('play/game/index.html has no #app element to mount into');
}

const opening: UiLocale = navigator.language.startsWith('id') ? 'id' : 'en';

// The page speaks the language the screen speaks, from the moment it opens
// (#127 AC3), so a screen reader reads it in that language.
export default mount(StartScreen, {
  target,
  props: {
    locale: opening,
    onlocale: (spoken: UiLocale) => {
      document.documentElement.lang = spoken;
    },
    onstart: (_choice: StartChoice) => {
      // The game behind this screen comes in #127's later slices; the page
      // already speaks the language chosen.
    },
  },
});
