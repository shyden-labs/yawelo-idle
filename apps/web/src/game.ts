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
document.documentElement.lang = opening;

export default mount(StartScreen, {
  target,
  props: {
    locale: opening,
    onstart: ({ locale }: StartChoice) => {
      document.documentElement.lang = locale;
    },
  },
});
