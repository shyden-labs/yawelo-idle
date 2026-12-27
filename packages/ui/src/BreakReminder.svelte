<script lang="ts">
  // Stub (#1415, red first): not yet written.
  import type { UiLocale } from './i18n/catalogue';

  interface Props {
    locale: UiLocale;
    ondismiss: () => void;
  }

  const { locale, ondismiss }: Props = $props();
  void locale;
  void ondismiss;
</script>
