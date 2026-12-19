<script lang="ts">
  interface Props {
    readonly id: string;
    readonly palette: readonly string[];
    readonly size?: number;
  }
  const { id, palette, size = 96 }: Props = $props();
</script>

<span>{id} {palette.join()} {size}</span>
