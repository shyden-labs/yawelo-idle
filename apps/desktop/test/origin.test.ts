import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  CONTENT_SECURITY_POLICY,
  START_URL,
  assetPath,
  isAppUrl,
} from '../src/origin.ts';

const ROOT = join('/', 'opt', 'yawelo', 'game');

describe('isAppUrl (#256)', () => {
  it.each([
    ['the start page', START_URL],
    ['an asset', 'app://yawelo/play/assets/index.js'],
    ['the origin alone', 'app://yawelo'],
  ])('accepts %s', (_name, url) => {
    expect(isAppUrl(url)).toBe(true);
  });

  it.each([
    ['https', 'https://yawelo/play/game/'],
    ['http', 'http://example.com/'],
    ['file', 'file:///etc/passwd'],
    ['another host on the scheme', 'app://other/play/game/'],
    ['a look-alike host', 'app://yawelo.example.com/'],
    ['userinfo before the host', 'app://evil@yawelo/'],
    ['a port', 'app://yawelo:8080/'],
    ['a javascript URL', 'javascript:alert(1)'],
    ['not a URL', 'not a url'],
    ['an empty string', ''],
  ])('refuses %s', (_name, url) => {
    expect(isAppUrl(url)).toBe(false);
  });
});

describe('assetPath (#256)', () => {
  it.each([
    [
      'a folder to its index.html',
      START_URL,
      join(ROOT, 'play', 'game', 'index.html'),
    ],
    [
      'a file',
      'app://yawelo/play/assets/index.js',
      join(ROOT, 'play', 'assets', 'index.js'),
    ],
    [
      'a query, ignored',
      'app://yawelo/play/assets/a.css?v=1',
      join(ROOT, 'play', 'assets', 'a.css'),
    ],
    [
      'a fragment, ignored',
      'app://yawelo/play/game/#top',
      join(ROOT, 'play', 'game', 'index.html'),
    ],
    [
      'an encoded space',
      'app://yawelo/play/a%20b.js',
      join(ROOT, 'play', 'a b.js'),
    ],
    [
      'dot segments that stay inside',
      'app://yawelo/play/game/../assets/x.js',
      join(ROOT, 'play', 'assets', 'x.js'),
    ],
    // The URL parser clamps dot segments at the root, so these stay inside.
    [
      'dot segments past the root, clamped',
      'app://yawelo/../../etc/passwd',
      join(ROOT, 'etc', 'passwd'),
    ],
    [
      'encoded dot segments past the root, clamped',
      'app://yawelo/%2e%2e/%2e%2e/etc/passwd',
      join(ROOT, 'etc', 'passwd'),
    ],
  ])('maps %s', (_name, url, file) => {
    expect(assetPath(ROOT, url)).toBe(file);
  });

  it.each([
    ['another origin', 'https://yawelo/play/game/'],
    ['an encoded slash climbing out', 'app://yawelo/..%2f..%2fetc%2fpasswd'],
    [
      'an encoded backslash climbing out',
      'app://yawelo/..%5c..%5cetc%5cpasswd',
    ],
    [
      'a sibling folder sharing the prefix',
      'app://yawelo/..%2fgame-other%2fx.js',
    ],
    ['a malformed escape', 'app://yawelo/%E0%A4%A'],
    ['an encoded NUL', 'app://yawelo/play/a%00.js'],
    ['not a URL', 'not a url'],
  ])('refuses %s', (_name, url) => {
    expect(assetPath(ROOT, url)).toBeNull();
  });
});

describe('CONTENT_SECURITY_POLICY (#256)', () => {
  // script-src stated, not left to default-src: Chromium otherwise adds a
  // separate "Note that 'script-src' was not explicitly set" message to each
  // refusal (desktop CI run 53260578966, AC5), and the web game states it too.
  it('allows only the shell origin and refuses plug-ins, base tags, framing and forms', () => {
    expect(CONTENT_SECURITY_POLICY).toBe(
      "default-src 'self'; script-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",
    );
  });
});
