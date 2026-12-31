// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import { motifSvg } from '@yawelo-idle/motifs';
import Motif from '../src/Motif.svelte';

/**
 * A motif behind the words (#126 AC5): the generator's own SVG, drawn as an
 * SVG element, and nothing for assistive technology to read. The generator
 * is fetched after the first paint, so each test waits for the drawing.
 */
const PALETTE = ['bg', 'gold', 'jawa-accent'];
let mounted: ReturnType<typeof mount> | undefined;

const view = async (props: {
  id: string;
  palette: readonly string[];
  size?: number;
}): Promise<HTMLElement> => {
  const target = document.createElement('div');
  document.body.append(target);
  mounted = mount(Motif, { target, props });
  flushSync();
  await vi.waitFor(() => {
    expect(target.querySelector('svg')).not.toBeNull();
  });
  return target;
};

afterEach(() => {
  if (mounted !== undefined) void unmount(mounted);
  mounted = undefined;
  document.body.replaceChildren();
});

describe('a motif behind the words', () => {
  it('draws what the generator returns, at the size asked for', async () => {
    const svg = (
      await view({
        id: 'kawung',
        palette: PALETTE,
        size: 40,
      })
    ).querySelector('svg');
    expect(svg).toBeInstanceOf(SVGSVGElement);
    expect(svg?.outerHTML).toBe(
      document.importNode(
        new DOMParser().parseFromString(
          motifSvg('kawung', PALETTE, 40),
          'image/svg+xml',
        ).documentElement,
        true,
      ).outerHTML,
    );
  });

  it('repeats every 96 pixels when no size is asked for', async () => {
    const tile = (await view({ id: 'tartan', palette: PALETTE })).querySelector(
      'pattern',
    );
    expect(tile?.getAttribute('width')).toBe('96');
  });

  it('is hidden from assistive technology and says nothing', async () => {
    const target = await view({ id: 'kawung', palette: PALETTE });
    expect(target.querySelector('.motif')?.getAttribute('aria-hidden')).toBe(
      'true',
    );
    expect(target.textContent.trim()).toBe('');
  });

  it('draws nothing into a motif already gone when the drawing arrives', async () => {
    const target = document.createElement('div');
    document.body.append(target);
    const gone = mount(Motif, {
      target,
      props: { id: 'kawung', palette: PALETTE },
    });
    flushSync();
    const holder = target.querySelector('.motif');
    await unmount(gone);
    // The generator has arrived once it is in the module cache.
    await import('@yawelo-idle/motifs');
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(holder?.childElementCount).toBe(0);
  });
});
