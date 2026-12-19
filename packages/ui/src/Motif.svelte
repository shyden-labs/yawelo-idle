<script lang="ts">
  // A motif behind the words (#126 AC5): decoration, so assistive technology
  // is told nothing, and faint enough (--motif-strength) for text over it.
  import type { Attachment } from 'svelte/attachments';
  import { motifSvg } from '@yawelo-idle/motifs';

  interface Props {
    /** The generator a motif record names. */
    readonly id: string;
    /** Colour tokens, without their dashes: ground, line, accent. */
    readonly palette: readonly string[];
    /** How wide one repeat is, in pixels. */
    readonly size?: number;
  }
  const { id, palette, size = 96 }: Props = $props();

  const draw: Attachment<HTMLElement> = (node) => {
    const drawn = new DOMParser().parseFromString(
      motifSvg(id, palette, size),
      'image/svg+xml',
    );
    node.replaceChildren(document.importNode(drawn.documentElement, true));
  };
</script>

<div class="motif" aria-hidden="true" {@attach draw}></div>

<style>
  .motif {
    position: absolute;
    inset: 0;
    z-index: -1;
    opacity: var(--motif-strength);
  }
</style>
