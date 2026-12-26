import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { committableFiles } from '../unit/tracked-files';

/**
 * #129 AC5: every number the game shows is formatted by one path,
 * packages/ui/src/format-num.ts, so the player's notation and the screen
 * reader's words form reach every screen. A file in the game's UI or web
 * app that formats a number itself (Intl.NumberFormat, toLocaleString,
 * toFixed, toPrecision or toExponential) is named here.
 */
const GAME_UI = /^(packages\/ui\/src|apps\/web\/src)\/.+\.(ts|svelte)$/;

const FORMATS_A_NUMBER =
  /Intl\.NumberFormat|\.(toLocaleString|toFixed|toPrecision|toExponential)\(/;

describe('number formatting in the game (#129 AC5)', () => {
  it('happens in packages/ui/src/format-num.ts alone', () => {
    const formatters = committableFiles()
      .filter((path) => GAME_UI.test(path))
      .filter((path) => FORMATS_A_NUMBER.test(readFileSync(path, 'utf8')));
    expect(formatters).toEqual(['packages/ui/src/format-num.ts']);
  });
});
