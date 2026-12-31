<script lang="ts">
  // The unfolding screen (#130 AC2, AC3; spec §4.1, DN7, DN8): Understanding
  // always, Insight once Upgrades unfold, and each tab only once its flag is
  // on, with the story beat that tells it. At most 3 currencies show on a
  // layer: this screen shows 2.
  import { UNFOLD_FLAGS, type UnfoldFlag, type View } from '@yawelo-idle/core';
  import type { CoursePack } from '@yawelo-idle/content';
  import ShownNum from './ShownNum.svelte';
  import type { Notation } from './format-num';
  import { t, type UiLocale } from './i18n/catalogue';
  import { beatOf } from './unfold-beats';

  interface Props {
    view: View;
    pack: CoursePack;
    locale: UiLocale;
    notation: Notation;
  }

  const { view, pack, locale, notation }: Props = $props();

  type TabFlag = Exclude<UnfoldFlag, 'listen'>;

  // Listen is the first screen itself, so it brings no tab.
  const tabs = $derived(
    UNFOLD_FLAGS.filter(
      (flag): flag is TabFlag => flag !== 'listen' && view.unfold[flag],
    ).map((flag) => ({ flag, beat: beatOf(pack, flag) })),
  );
</script>

<div class="unfolding">
  <dl class="currencies">
    <div data-currency="understanding">
      <dt>{t(locale, 'play.understanding')}</dt>
      <dd><ShownNum value={view.understanding} {notation} {locale} /></dd>
    </div>
    {#if view.unfold.upgrades}
      <div data-currency="insight">
        <dt>{t(locale, 'play.insight')}</dt>
        <dd><ShownNum value={view.insight} {notation} {locale} /></dd>
      </div>
    {/if}
  </dl>
  {#each tabs as { flag, beat } (flag)}
    <section data-unfold={flag}>
      <h2>{t(locale, `tab.${flag}`)}</h2>
      <p data-beat={beat.id} lang={pack.sourceLang}>{beat.text}</p>
    </section>
  {/each}
</div>

<style>
  .unfolding {
    display: grid;
    gap: 1rem;
    padding: 1rem;
  }

  .currencies {
    display: flex;
    flex-wrap: wrap;
    gap: 1rem;
    margin: 0;
  }

  .currencies dd {
    margin: 0;
    font-size: 1.25rem;
  }

  h2 {
    margin: 0;
    font-size: 1.25rem;
  }

  p {
    margin: 0.25rem 0 0;
    color: var(--ink-muted);
  }
</style>
