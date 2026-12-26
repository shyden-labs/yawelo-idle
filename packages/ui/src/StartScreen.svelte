<script lang="ts">
  import type { StartChoice } from './start';
  import type { UiLocale } from './i18n/catalogue';

  interface Props {
    locale: UiLocale;
    onstart: (choice: StartChoice) => void;
  }
  const props: Props = $props();
  const unwritten = (): never => {
    throw new Error(
      `StartScreen: not written yet (${Object.keys(props).join()})`,
    );
  };
  unwritten();
</script>
