import { mount } from 'svelte';
import { LOCALES, type Locale } from '../i18n';
import VoyageMap from './VoyageMap.svelte';

const isLocale = (lang: string): lang is Locale =>
  (LOCALES as readonly string[]).includes(lang);

/**
 * Mounts the voyage map into the page's `[data-voyage-map]` element, in the
 * page's language (#425 AC7). It fails naming what is missing, so a broken
 * page says why rather than showing an empty map.
 */
export function mountVoyageMap(page: Document): void {
  const target = page.querySelector('[data-voyage-map]');
  if (target === null)
    throw new Error(
      'no [data-voyage-map] element to mount the voyage map into',
    );
  const locale = page.documentElement.lang;
  if (!isLocale(locale))
    throw new Error(`the page’s lang "${locale}" is not a site locale`);
  mount(VoyageMap, { target, props: { locale } });
}
