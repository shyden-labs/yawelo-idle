<script lang="ts">
  // The break watch (#1415; Komdigi AD01): it counts play time only while
  // the game is in front (./break-clock.ts), shows the break reminder after
  // an hour of it, starts the hour again when the player carries on, and
  // shows nothing while the reminder is switched off in Settings.
  import BreakReminder from './BreakReminder.svelte';
  import {
    breakDue,
    dismissed,
    hidden,
    shown,
    startClock,
    type BreakClock,
  } from './break-clock';
  import type { UiLocale } from './i18n/catalogue';
  import { DEFAULT_BREAK_REMINDER, type SettingsStore } from './settings-store';

  interface Props {
    locale: UiLocale;
    settings: SettingsStore;
  }

  const { locale, settings }: Props = $props();

  /** How often the clock is read: the reminder shows within a second of its hour. */
  const TICK_MS = 1000;

  const inFront = (): boolean => document.visibilityState === 'visible';

  let clock: BreakClock = startClock(Date.now(), inFront());
  let due = $state(false);
  let enabled = $state(DEFAULT_BREAK_REMINDER);

  $effect(() =>
    settings.subscribeBreakReminder((on) => {
      enabled = on;
    }),
  );

  $effect(() => {
    const onVisibility = (): void => {
      const at = Date.now();
      clock = inFront() ? shown(clock, at) : hidden(clock, at);
    };
    document.addEventListener('visibilitychange', onVisibility);
    const timer = setInterval(() => {
      due = breakDue(clock, Date.now());
    }, TICK_MS);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  });

  function carryOn(): void {
    clock = dismissed(clock, Date.now());
    due = false;
  }
</script>

{#if enabled && due}
  <BreakReminder {locale} ondismiss={carryOn} />
{/if}
