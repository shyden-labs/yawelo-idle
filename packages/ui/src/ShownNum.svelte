<script lang="ts">
  import type { Num } from '@yawelo-idle/core';
  import { formatNum, type Notation } from './format-num';
  import type { UiLocale } from './i18n/catalogue';

  /**
   * A number as every screen shows it (#129 AC3, AC5): in the player's
   * notation, with the words form for screen readers. When the two differ,
   * the shown text is hidden from screen readers and the words form is
   * visually hidden, so each reader gets one.
   */
  let {
    value,
    notation,
    locale,
  }: { value: Num; notation: Notation; locale: UiLocale } = $props();

  const shown = $derived(formatNum(value, notation, locale));
</script>

{#if shown.text === shown.label}
  <span>{shown.text}</span>
{:else}
  <span>
    <span aria-hidden="true">{shown.text}</span><span class="visually-hidden">
      {shown.label}
    </span>
  </span>
{/if}

<style>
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
