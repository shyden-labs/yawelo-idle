<script lang="ts">
  // The game page's screens (#1415): the first-launch screen, with the
  // break watch over it, speaking the language the screen speaks, and the
  // Settings button over every screen (#144), whose dialog is fetched only
  // when first opened, so it costs the first paint nothing (#123 AC4).
  // After the start, the play screen takes the start screen's place,
  // fetched then for the same reason (#130 slice d).
  import type { Component } from 'svelte';
  import type { Attachment } from 'svelte/attachments';
  import BreakWatch from './BreakWatch.svelte';
  import LoadFailed from './LoadFailed.svelte';
  import { loadPlay, loadSettings } from './screens';
  import StartScreen from './StartScreen.svelte';
  import { t, type UiLocale } from './i18n/catalogue';
  import type { SettingsStore } from './settings-store';
  import { markMotion } from './motion-mark';
  import { markText } from './text-mark';
  import type { PlayDeps } from './play';
  import type { CourseId, StartChoice } from './start';

  interface Props {
    /** The language the game opens in, before any choice. */
    locale: UiLocale;
    /** The choice an earlier launch kept, if any: a change in Settings keeps its course. */
    kept?: StartChoice | undefined;
    settings: SettingsStore;
    onstart: (choice: StartChoice) => void;
    /** Told the language the screen speaks: as it opens, and at each change. */
    onlocale?: (locale: UiLocale) => void;
    /** After the start, the choice changed (a new language) and is to be kept. */
    onchange?: (choice: StartChoice) => void;
    /** What the play screen runs on, after the start. */
    play: PlayDeps;
  }

  interface PlayProps {
    course: CourseId;
    locale: UiLocale;
    settings: SettingsStore;
    play: PlayDeps;
  }

  interface DialogProps {
    locale: UiLocale;
    settings: SettingsStore;
    onclose: () => void;
    onlanguage: (next: UiLocale) => void;
  }

  const {
    locale: opening,
    kept,
    settings,
    onstart,
    onlocale,
    onchange,
    play,
  }: Props = $props();

  let picked = $state<UiLocale | undefined>();
  let chosen: StartChoice | undefined;

  // StartScreen tells the language it speaks as it opens, so the watch
  // starts then, in that language, and follows each change.
  let spoken = $state<UiLocale | undefined>();
  let SettingsDialog = $state<Component<DialogProps> | undefined>();
  let Play = $state<Component<PlayProps> | undefined>();
  let playing = $state<CourseId | undefined>();
  // Set while the play screen's code could not download: Try again.
  let retryPlay = $state<(() => void) | undefined>();
  let settingsOpen = $state(false);
  // Set while the Settings dialog's code could not download (#1536).
  let settingsFailed = $state(false);
  // Counts the dialog's closes: each one gives the keyboard back to the
  // button (WAI-ARIA dialog pattern), never the first render.
  let closes = $state(0);

  function told(next: UiLocale): void {
    spoken = next;
    onlocale?.(next);
  }

  function started(choice: StartChoice): void {
    chosen = choice;
    onstart(choice);
    void openPlay(choice.course);
  }

  async function openPlay(course: CourseId): Promise<void> {
    retryPlay = undefined;
    try {
      Play ??= (await loadPlay()).default;
    } catch {
      // No connection when the play screen's code downloads: say so and
      // offer Try again (#1510).
      retryPlay = () => void openPlay(course);
      return;
    }
    playing = course;
  }

  function relanguage(next: UiLocale): void {
    picked = next;
    // Before this launch's start, the change keeps an earlier launch's course.
    const base = chosen ?? kept;
    if (base === undefined) return;
    chosen = { ...base, locale: next };
    onchange?.(chosen);
  }

  async function openSettings(): Promise<void> {
    settingsFailed = false;
    try {
      SettingsDialog ??= (await loadSettings()).default;
    } catch {
      // No connection when the dialog's code downloads: say so in the game
      // bar and offer Try again, never a silent press (#1536).
      settingsFailed = true;
      return;
    }
    settingsOpen = true;
  }

  function closeSettings(): void {
    settingsOpen = false;
    closes += 1;
  }

  // The page follows the player's motion setting (#144 AC2) while the game
  // is open; theme.css reads the mark.
  $effect(() => markMotion(settings, document.documentElement));
  // And its text size and font (#144 AC1, AC3).
  $effect(() => markText(settings, document.documentElement));

  const takeFocusBack: Attachment<HTMLButtonElement> = (button) => {
    if (closes > 0) button.focus();
  };
</script>

<!-- The Settings button's bar comes first, so the button sits in the top
     corner of every screen, never over its heading. -->
{#if spoken !== undefined}
  <div class="game-bar">
    <button
      type="button"
      {@attach takeFocusBack}
      onclick={() => void openSettings()}
    >
      {t(spoken, 'settings.open')}
    </button>
    {#if settingsFailed}
      <div role="alert" class="settings-failed">
        <p>{t(spoken, 'settings.openFailed')}</p>
        <button type="button" onclick={() => void openSettings()}>
          {t(spoken, 'play.tryAgain')}
        </button>
      </div>
    {/if}
  </div>
{/if}
{#if Play && playing !== undefined && spoken !== undefined}
  <Play course={playing} locale={spoken} {settings} {play} />
{:else if retryPlay !== undefined && spoken !== undefined}
  <LoadFailed locale={spoken} onretry={retryPlay} />
{:else}
  <StartScreen locale={opening} onstart={started} onlocale={told} bind:picked />
{/if}
{#if spoken !== undefined}
  <BreakWatch locale={spoken} {settings} />
  {#if settingsOpen && SettingsDialog}
    <SettingsDialog
      locale={spoken}
      {settings}
      onclose={closeSettings}
      onlanguage={relanguage}
    />
  {/if}
{/if}

<style>
  .game-bar {
    display: flex;
    justify-content: flex-end;
    flex-wrap: wrap;
    gap: var(--space-2);
    padding: var(--space-2) var(--space-3) 0;
  }

  .settings-failed {
    display: flex;
    flex-basis: 100%;
    flex-wrap: wrap;
    gap: var(--space-2);
    align-items: center;
    justify-content: flex-end;
  }

  .settings-failed p {
    margin: 0;
  }
</style>
