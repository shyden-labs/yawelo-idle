<script lang="ts">
  // A motif behind the words (#126 AC5): decoration, so assistive technology
  // is told nothing, and faint enough (--motif-strength) for text over it.
  // The generator is fetched after the first paint (#123 AC4's budget): the
  // words never wait for their decoration.
  import type { Attachment } from 'svelte/attachments';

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
    const svg = import('@yawelo-idle/motifs').then(({ motifSvg }) =>
      motifSvg(id, palette, size),
    );
    let current = true;
    void svg.then((text) => {
      if (!current) return;
      const drawn = new DOMParser().parseFromString(text, 'image/svg+xml');
      node.replaceChildren(document.importNode(drawn.documentElement, true));
    });
    // A newer drawing, or none once the motif is gone, replaces this one.
    return () => {
      current = false;
    };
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
