<script lang="ts">
  // What the player sees when something the game needs cannot download
  // (#1510): the game's name as the page heading, the reason read aloud,
  // and Try again.
  import { t, type UiLocale } from './i18n/catalogue';

  interface Props {
    locale: UiLocale;
    onretry: () => void;
  }

  let { locale, onretry }: Props = $props();
</script>

<main lang={locale}>
  <h1>{t(locale, 'game.name')}</h1>
  <div role="alert">
    <p>{t(locale, 'play.packFailed')}</p>
    <button type="button" onclick={onretry}>
      {t(locale, 'play.tryAgain')}
    </button>
  </div>
</main>
