// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { mount } = vi.hoisted(() => ({ mount: vi.fn() }));
vi.mock('svelte', () => ({ mount }));
vi.mock('./VoyageMap.svelte', () => ({ default: 'VoyageMap' }));

const { mountVoyageMap } = await import('./mount');

/**
 * Production's voyage map mount (#425 AC7): a bundled module script, since
 * an Astro island's inline scripts break `script-src 'self'`. It mounts the
 * map into `[data-voyage-map]` in the page's language, and fails naming what
 * is missing rather than leaving an empty map.
 */
const page = (lang: string, target: boolean): Document => {
  const doc = document.implementation.createHTMLDocument();
  doc.documentElement.lang = lang;
  if (target) doc.body.innerHTML = '<div data-voyage-map></div>';
  return doc;
};

beforeEach(() => {
  mount.mockReset();
});

describe('mountVoyageMap (#425)', () => {
  it('mounts the map into its element in English', () => {
    const doc = page('en', true);
    mountVoyageMap(doc);
    expect(mount).toHaveBeenCalledExactlyOnceWith('VoyageMap', {
      target: doc.querySelector('[data-voyage-map]'),
      props: { locale: 'en' },
    });
  });

  it('mounts the map into its element in Indonesian', () => {
    const doc = page('id', true);
    mountVoyageMap(doc);
    expect(mount).toHaveBeenCalledExactlyOnceWith('VoyageMap', {
      target: doc.querySelector('[data-voyage-map]'),
      props: { locale: 'id' },
    });
  });

  it('fails naming the element when the page has none', () => {
    expect(() => {
      mountVoyageMap(page('en', false));
    }).toThrow('no [data-voyage-map] element to mount the voyage map into');
    expect(mount).not.toHaveBeenCalled();
  });

  it('fails naming the language when the page’s is not a site locale', () => {
    expect(() => {
      mountVoyageMap(page('fr', true));
    }).toThrow('the page’s lang "fr" is not a site locale');
    expect(mount).not.toHaveBeenCalled();
  });
});
