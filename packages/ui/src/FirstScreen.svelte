<script lang="ts">
  // The first screen (#130, spec §4.1 step 1): one phrase on a card. Each
  // tap sends the listen action, plays the phrase-tap sound and shows the
  // phrase's translation for REVEAL_MS, restarted at each tap. There is no
  // Listen button and no spoken audio (spec §4.1 as amended, #287).
  import { onDestroy } from 'svelte';
  import type { PlatformAudio } from '@yawelo-idle/platform';
  import { REVEAL_MS } from './first-screen';
  import type { FirstPhrase } from './play-course';

  interface Props {
    phrase: FirstPhrase;
    /** The language the phrase is in (BCP 47), for its `lang`. */
    lang: string;
    audio: Pick<PlatformAudio, 'playSfx'>;
    /** Told each tap: the parent sends the listen action. */
    ontap: () => void;
  }

  const { phrase, lang, audio, ontap }: Props = $props();

  let revealed = $state(false);
  let hide: ReturnType<typeof setTimeout> | undefined;

  function tapped(): void {
    ontap();
    audio.playSfx('phrase-tap');
    revealed = true;
    clearTimeout(hide);
    hide = setTimeout(() => {
      revealed = false;
    }, REVEAL_MS);
  }

  onDestroy(() => {
    clearTimeout(hide);
  });
</script>

<section class="first">
  <button type="button" class="card" {lang} onclick={tapped}>
    {phrase.target}
  </button>
  <p class="meaning" aria-live="polite">
    {#if revealed}{phrase.translation}{/if}
  </p>
</section>

<style>
  .first {
    display: grid;
    justify-items: center;
    align-content: center;
    gap: 1rem;
    min-block-size: 60dvb;
    padding: 1rem;
  }

  .card {
    max-inline-size: 100%;
    padding: 1.5rem 2rem;
    font-size: clamp(1.75rem, 6vw, 3rem);
    overflow-wrap: anywhere;
    /* MUTATION for the red run, removed next commit */
    touch-action: auto;
    outline: none !important;
    margin-block-start: 120dvb;
  }

  .meaning {
    min-block-size: 1.5em;
    margin: 0;
    font-size: 1.25rem;
    color: var(--ink-muted);
  }
</style>
