<script lang="ts">
  // Stub (#1415, red first): not yet written.
  import type { UiLocale } from './i18n/catalogue';
  import type { SettingsStore } from './settings-store';

  interface Props {
    locale: UiLocale;
    settings: SettingsStore;
  }

  const { locale }: Props = $props();
</script>

<span hidden data-locale={locale}></span>
