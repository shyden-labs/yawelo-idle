<script lang="ts">
  // The Settings dialog (#144): number notation (#129), motion (AC2), text
  // size (AC1), the easier-to-read font (AC3) and the break reminder (#1415 AC4), each with a visible label and a description
  // (AC5), applied at once through the settings store (AC4). Done or Escape
  // closes it; the keyboard starts on the chosen notation.
  import type { Attachment } from 'svelte/attachments';
  import { formatPercent, NOTATIONS, type Notation } from './format-num';
  import { t, type UiLocale } from './i18n/catalogue';
  import './i18n/settings-strings';
  import {
    DEFAULT_BREAK_REMINDER,
    DEFAULT_MOTION,
    DEFAULT_NOTATION,
    DEFAULT_READABLE_FONT,
    DEFAULT_TEXT_SIZE,
    MOTIONS,
    TEXT_SIZES,
    type Motion,
    type TextSize,
    type SettingsStore,
  } from './settings-store';

  interface Props {
    locale: UiLocale;
    settings: SettingsStore;
    onclose: () => void;
    /** The player picked `next` as the game's language (#127 AC1). */
    onlanguage: (next: UiLocale) => void;
  }

  const { locale, settings, onclose, onlanguage }: Props = $props();

  const LOCALES: readonly UiLocale[] = ['en', 'id'];

  let notation = $state<Notation>(DEFAULT_NOTATION);
  let breakReminder = $state(DEFAULT_BREAK_REMINDER);
  let motion = $state<Motion>(DEFAULT_MOTION);
  let textSize = $state<TextSize>(DEFAULT_TEXT_SIZE);
  let readableFont = $state(DEFAULT_READABLE_FONT);

  $effect(() => settings.subscribe((next) => (notation = next)));
  $effect(() => settings.subscribeBreakReminder((on) => (breakReminder = on)));
  $effect(() => settings.subscribeMotion((next) => (motion = next)));
  $effect(() => settings.subscribeTextSize((next) => (textSize = next)));
  $effect(() => settings.subscribeReadableFont((on) => (readableFont = on)));

  const LABELS = {
    words: 'settings.notation.words',
    short: 'settings.notation.short',
    scientific: 'settings.notation.scientific',
  } as const satisfies Record<Notation, string>;

  const focusChosen: Attachment<HTMLInputElement> = (input) => {
    if (input.checked) input.focus();
  };

  function onkeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') onclose();
  }
</script>

<div
  role="dialog"
  aria-labelledby="settings-title"
  lang={locale}
  tabindex="-1"
  {onkeydown}
>
  <h2 id="settings-title">{t(locale, 'settings.title')}</h2>

  <fieldset aria-describedby="settings-notation-help">
    <legend>{t(locale, 'settings.notation')}</legend>
    <p id="settings-notation-help">{t(locale, 'settings.notationHelp')}</p>
    {#each NOTATIONS as value (value)}
      <label>
        <input
          type="radio"
          name="notation"
          {value}
          checked={notation === value}
          onchange={() => void settings.setNotation(value)}
          {@attach focusChosen}
        />
        {t(locale, LABELS[value])}
      </label>
    {/each}
  </fieldset>

  <!-- Its own group name: the start screen's language group is "locale", and
       two radio groups of one name in one page are one group. -->
  <fieldset>
    <legend>{t(locale, 'start.language')}</legend>
    {#each LOCALES as id (id)}
      <label lang={id}>
        <input
          type="radio"
          name="settings-locale"
          value={id}
          checked={locale === id}
          onchange={() => {
            onlanguage(id);
          }}
        />
        {t(id, `language.${id}`)}
      </label>
    {/each}
  </fieldset>

  <fieldset aria-describedby="settings-motion-help">
    <legend>{t(locale, 'settings.motion')}</legend>
    <p id="settings-motion-help">{t(locale, 'settings.motionHelp')}</p>
    {#each MOTIONS as value (value)}
      <label>
        <input
          type="radio"
          name="motion"
          {value}
          checked={motion === value}
          onchange={() => void settings.setMotion(value)}
        />
        {t(locale, `settings.motion.${value}`)}
      </label>
    {/each}
  </fieldset>

  <fieldset aria-describedby="settings-text-size-help">
    <legend>{t(locale, 'settings.textSize')}</legend>
    <p id="settings-text-size-help">{t(locale, 'settings.textSizeHelp')}</p>
    {#each TEXT_SIZES as value (value)}
      <label>
        <input
          type="radio"
          name="textSize"
          {value}
          checked={textSize === value}
          onchange={() => void settings.setTextSize(value)}
        />
        {formatPercent(value, locale)}
      </label>
    {/each}
  </fieldset>

  <label>
    <input
      type="checkbox"
      checked={readableFont}
      aria-describedby="settings-font-help"
      onchange={(event) =>
        void settings.setReadableFont(event.currentTarget.checked)}
    />
    {t(locale, 'settings.readableFont')}
  </label>
  <p id="settings-font-help">{t(locale, 'settings.readableFontHelp')}</p>

  <label>
    <input
      type="checkbox"
      checked={breakReminder}
      aria-describedby="settings-break-help"
      onchange={(event) =>
        void settings.setBreakReminder(event.currentTarget.checked)}
    />
    {t(locale, 'settings.breakReminder')}
  </label>
  <p id="settings-break-help">{t(locale, 'settings.breakReminderHelp')}</p>

  <button type="button" onclick={onclose}>{t(locale, 'settings.close')}</button>
</div>
