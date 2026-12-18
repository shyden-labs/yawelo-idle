import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { missingFromDev } from '../../../tests/live-pages';

/**
 * Dev is never behind live (#1173; Shyden, 2026-11-29: "it should be what's
 * been put live. plus the extras that we are about to put live"). Every page
 * production's build serves (dist-prod/) is in dev's build (dist/) at the same
 * address, showing everything live shows; dev may add to it, never drop from
 * it. On 2026-11-29 dev's home was the unfinished site's 904-byte skeleton
 * while live showed the coming-soon page.
 */
const LIVE = new URL('../dist-prod/', import.meta.url).pathname;
const DEV = new URL('../dist/', import.meta.url).pathname;

/** The pages production serves, written out so a new one is added here on purpose. */
const LIVE_PAGES = [
  '404.html',
  'id/404.html',
  'id/index.html',
  'id/roadmap.html',
  'index.html',
  'roadmap.html',
];

const pagesIn = (folder: string, under = ''): string[] =>
  readdirSync(join(folder, under), { withFileTypes: true }).flatMap((entry) => {
    const path = under === '' ? entry.name : `${under}/${entry.name}`;
    if (entry.isDirectory()) return pagesIn(folder, path);
    return entry.name.endsWith('.html') ? [path] : [];
  });

describe('dev is never behind live (#1173 AC3)', () => {
  it('lists every page production builds', () => {
    expect(pagesIn(LIVE).sort()).toEqual(LIVE_PAGES);
  });

  it.each(LIVE_PAGES)('dev builds the live page %s', (file) => {
    expect(existsSync(join(DEV, file))).toBe(true);
  });

  it.each(LIVE_PAGES)('dev’s %s shows everything live’s does', (file) => {
    const live = readFileSync(join(LIVE, file), 'utf8');
    const dev = readFileSync(join(DEV, file), 'utf8');
    expect(missingFromDev(live, dev)).toEqual([]);
  });
});
