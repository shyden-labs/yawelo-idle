<script lang="ts">
  // The break reminder (#1415 AC3; Komdigi AD01): after an hour in front
  // (./break-clock.ts) the player is told, without blame, that a break might
  // feel good. One button carries on; the keyboard starts on it.
  import type { Attachment } from 'svelte/attachments';
  import { t, type UiLocale } from './i18n/catalogue';

  interface Props {
    locale: UiLocale;
    ondismiss: () => void;
  }

  const { locale, ondismiss }: Props = $props();

  const focus: Attachment<HTMLButtonElement> = (button) => {
    button.focus();
  };
</script>

<div role="alertdialog" aria-labelledby="break-message" lang={locale}>
  <p id="break-message">{t(locale, 'break.message')}</p>
  <button type="button" onclick={ondismiss} {@attach focus}>
    {t(locale, 'break.keepPlaying')}
  </button>
</div>
