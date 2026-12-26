<script lang="ts">
  import type { Num } from '@yawelo-idle/core';
  import type { Notation } from './format-num';
  import type { UiLocale } from './i18n/catalogue';

  /**
   * A number as every screen shows it (#129 AC3, AC5): in the player's
   * notation, with the words form for screen readers.
   */
  let {
    value,
    notation,
    locale,
  }: { value: Num; notation: Notation; locale: UiLocale } = $props();

  throw new Error(
    `ShownNum: not built yet (#129) ${String(value)} ${notation} ${locale}`,
  );
</script>
