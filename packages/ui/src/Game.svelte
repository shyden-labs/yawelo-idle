<script lang="ts">
  // The game page's screens (#1415): the first-launch screen, with the
  // break watch over it, speaking the language the screen speaks.
  import BreakWatch from './BreakWatch.svelte';
  import StartScreen from './StartScreen.svelte';
  import type { UiLocale } from './i18n/catalogue';
  import type { SettingsStore } from './settings-store';
  import type { StartChoice } from './start';

  interface Props {
    /** The language the game opens in, before any choice. */
    locale: UiLocale;
    settings: SettingsStore;
    onstart: (choice: StartChoice) => void;
    /** Told the language the screen speaks: as it opens, and at each change. */
    onlocale?: (locale: UiLocale) => void;
  }

  const { locale: opening, settings, onstart, onlocale }: Props = $props();

  // StartScreen tells the language it speaks as it opens, so the watch
  // starts then, in that language, and follows each change.
  let spoken = $state<UiLocale | undefined>();

  function told(next: UiLocale): void {
    spoken = next;
    onlocale?.(next);
  }
</script>

<StartScreen locale={opening} {onstart} onlocale={told} />
{#if spoken !== undefined}
  <BreakWatch locale={spoken} {settings} />
{/if}
