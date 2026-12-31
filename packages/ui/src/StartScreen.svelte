<script lang="ts">
  // The first-launch screen (#127 AC1; spec §6.3, D3): the player picks a
  // course and the game's language. Until the player picks a language, it
  // follows the chosen course's source language; the screen speaks the
  // language picked, so a switch shows at once.
  import { t, type UiKey, type UiLocale } from './i18n/catalogue';
  import {
    COURSES,
    sourceLocale,
    type CourseId,
    type StartChoice,
  } from './start';

  interface Props {
    /** The language the screen opens in, before any choice. */
    locale: UiLocale;
    onstart: (choice: StartChoice) => void;
    /** Told the language the screen speaks: as it opens, and at each change. */
    onlocale?: (locale: UiLocale) => void;
    /**
     * The language the player picked, here or in Settings (#127 AC1). Bound by
     * Game, which holds `undefined` until a pick (exactOptionalPropertyTypes).
     */
    picked?: UiLocale | undefined;
  }
  let {
    locale: opening,
    onstart,
    onlocale,
    picked = $bindable(),
  }: Props = $props();
  // The language the screen speaks, told as it opens and each time it
  // changes: `locale` is derived, so a choice that leaves it the same is
  // not told again.
  $effect(() => {
    onlocale?.(locale);
  });

  const courseLabels: Readonly<Record<CourseId, UiKey>> = {
    'en-id': 'start.learnIndonesian',
    'id-en': 'start.learnEnglish',
  };
  const LOCALES: readonly UiLocale[] = ['en', 'id'];

  let course = $state<CourseId | undefined>();
  let started = $state(false);

  const locale = $derived(
    picked ?? (course === undefined ? opening : sourceLocale(course)),
  );

  function start(chosen: CourseId): void {
    started = true;
    onstart({ course: chosen, locale });
  }

  // What the button does: nothing until a course is picked. The button is
  // disabled while this is undefined and once pressed, so a press always
  // starts, once.
  const press = $derived(
    course === undefined ? undefined : start.bind(undefined, course),
  );
</script>

<main lang={locale}>
  <h1>{t(locale, 'game.name')}</h1>
  <fieldset>
    <legend>{t(locale, 'start.course')}</legend>
    {#each COURSES as id (id)}
      <label>
        <input
          type="radio"
          name="course"
          value={id}
          checked={course === id}
          onchange={() => (course = id)}
        />
        {t(locale, courseLabels[id])}
      </label>
    {/each}
  </fieldset>
  <fieldset>
    <legend>{t(locale, 'start.language')}</legend>
    {#each LOCALES as id (id)}
      <label lang={id}>
        <input
          type="radio"
          name="locale"
          value={id}
          checked={locale === id}
          onchange={() => (picked = id)}
        />
        {t(id, `language.${id}`)}
      </label>
    {/each}
  </fieldset>
  <button
    type="button"
    disabled={press === undefined || started}
    onclick={press}
  >
    {t(locale, 'start.play')}
  </button>
</main>
