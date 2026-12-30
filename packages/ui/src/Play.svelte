<script lang="ts">
  // The play screen (#130 slice d; spec §4.1): the course's first phrase to
  // tap, and the unfolding screen around it. The game page fetches this
  // screen, and the course pack it plays, only after the start, so neither
  // costs the first paint anything (#123 AC4).
  import { onDestroy } from 'svelte';
  import { initialState } from '@yawelo-idle/core';
  import type { CoursePack } from '@yawelo-idle/content';
  import FirstScreen from './FirstScreen.svelte';
  import Unfolding from './Unfolding.svelte';
  import { createGameStore, type GameStore, type Sample } from './game-store';
  import { t, type UiLocale } from './i18n/catalogue';
  import type { PlayDeps } from './play';
  import { firstPhrase, playCourse, readPack } from './play-course';
  import type { SettingsStore } from './settings-store';
  import type { CourseId } from './start';

  interface Props {
    course: CourseId;
    /** The language the screen speaks. */
    locale: UiLocale;
    settings: SettingsStore;
    play: PlayDeps;
  }

  const { course, locale, settings, play }: Props = $props();

  interface Playing {
    readonly pack: CoursePack;
    readonly store: GameStore;
  }

  let playing = $state<Playing | undefined>();
  let sample = $state<Sample | undefined>();
  /** The course could not be downloaded, or the pack that came was refused (#1510). */
  let failed = $state(false);
  let stopSample: (() => void) | undefined;
  let gone = false;

  async function begin(): Promise<void> {
    let pack: CoursePack;
    try {
      pack = readPack(await play.loadPack(course));
    } catch {
      // A failed fetch or a refused pack: say so and offer Try again,
      // never leave an unhandled rejection behind (#1510).
      failed = true;
      return;
    }
    if (gone) return;
    const store = createGameStore({
      course: playCourse(pack),
      state: initialState(play.now(), play.seed()),
      now: () => play.now(),
      lifecycle: play.lifecycle,
      visible: play.visible(),
      every: play.every,
    });
    stopSample = store.subscribe((next) => {
      sample = next;
    });
    playing = { pack, store };
  }

  void begin();

  function retry(): void {
    failed = false;
    void begin();
  }

  onDestroy(() => {
    gone = true;
    stopSample?.();
    playing?.store.destroy();
  });
</script>

{#if playing && sample}
  {const { pack, store } = $derived(playing)}
  <main lang={locale}>
    <h1 class="visually-hidden">{t(locale, 'game.name')}</h1>
    <FirstScreen
      phrase={firstPhrase(pack, course)}
      lang={pack.targetLang}
      audio={play.audio}
      ontap={() => store.send({ type: 'listen' })}
    />
    <Unfolding view={sample.view} {pack} {locale} notation={$settings} />
  </main>
{:else if failed}
  <main lang={locale}>
    <div role="alert">
      <p>{t(locale, 'play.packFailed')}</p>
      <button type="button" onclick={retry}>
        {t(locale, 'play.tryAgain')}
      </button>
    </div>
  </main>
{/if}

<style>
  /* Read by screen readers, not shown: the play screen's look has no title. */
  .visually-hidden {
    position: absolute;
    width: 1px;
    height: 1px;
    margin: -1px;
    padding: 0;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
    border: 0;
  }
</style>
