import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { COPY } from '../../apps/site/src/copy';
import { headerRules, type HeaderRules } from '../../scripts/headers-file';

/**
 * The production holding page (#621): an assets-only Worker in the
 * production account, served at yaweloidle.com (#1013), with its security
 * headers, its robots file, its approved words and its video's terms.
 * Its Worker's settings are held by site-worker-config.test.ts (#1238).
 */
const ROOT = new URL('../..', import.meta.url).pathname;

const read = (path: string): string => readFileSync(join(ROOT, path), 'utf8');

describe('the holding page’s security headers (#621 AC2)', () => {
  const rules = (): HeaderRules =>
    headerRules(read('apps/site/holding/public/_headers'));

  it('sets a content security policy with no inline script or style, taking media from the media host alone (#713) and images from there and its own tab icon (#1055), and admitting the visit counter’s beacon and its reports (#1567), on every path', () => {
    expect(rules().get('/*')?.get('content-security-policy')).toBe(
      "default-src 'none'; script-src 'self' https://static.cloudflareinsights.com/beacon.min.js; style-src 'self'; img-src 'self' https://media.yaweloidle.com; media-src https://media.yaweloidle.com; connect-src https://cloudflareinsights.com; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
    );
  });

  it('stops MIME sniffing, referrer leaks and every powerful browser feature, on every path', () => {
    const all = rules().get('/*');
    expect(all?.get('x-content-type-options')).toBe('nosniff');
    expect(all?.get('referrer-policy')).toBe('no-referrer');
    expect(all?.get('permissions-policy')).toBe(
      'camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()',
    );
  });

  // The media are on media.yaweloidle.com (#713, #1013), whose zone rule sets
  // Cross-Origin-Resource-Policy: cross-origin; verify-prod checks it live.
  it('declares only the every-path rule, since the page serves no media of its own', () => {
    expect([...rules().keys()]).toEqual(['/*']);
  });
});

describe('the holding page’s robots file (#621 AC3)', () => {
  it('allows every crawler everywhere in production', () => {
    expect(read('apps/site/holding/public/robots.txt')).toBe(
      'User-agent: *\nAllow: /\n',
    );
  });
});

describe('the holding page’s words (#621 AC1)', () => {
  it('uses the approved English tagline (#334)', () => {
    expect(COPY.en.tagline).toBe('An idle adventure through a real language.');
  });

  it('uses the Indonesian tagline Shyden approved on 2026-10-16', () => {
    expect(COPY.id.tagline).toBe(
      'Petualangan idle menjelajahi bahasa sungguhan.',
    );
  });

  it('uses the Indonesian lines Shyden approved on 2026-10-16', () => {
    expect([
      COPY.id.comingSoon,
      COPY.id.notFoundTitle,
      COPY.id.notFoundBody,
      COPY.id.homeLink,
    ]).toEqual([
      'Segera hadir',
      'Halaman tidak ditemukan',
      'Tidak ada halaman di alamat ini.',
      'Kembali ke beranda',
    ]);
  });
});

describe('the promo video’s terms (#621)', () => {
  it('is listed as not licensed, all rights reserved', () => {
    expect(read('LICENSE-CONTENT.md')).toContain(
      'The promo video in `apps/site/media/` (all rights reserved, operator 2026-10-16)',
    );
  });
});
