import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  checkLicences,
  describeFindings,
  judge,
} from '../../scripts/licence-check';
import type { Lockfile } from '../../scripts/third-party-notices';

/**
 * Only a licence known to clash with ours is refused (#1571; Shyden
 * 2026-10-07, 2026-11-09 and 2026-12-07): GPL, AGPL and SSPL, for anything
 * our code links, imports, bundles or ships. MPL and LGPL may ship, meeting
 * their terms (THIRD-PARTY-NOTICES.md). A missing, blank or unreadable
 * licence is allowed ("innocent until proven guilty") and named as unknown.
 */

const allowed = { outcome: 'allowed' };
const clash = {
  outcome: 'refused',
  reason: 'GPL, AGPL and SSPL clash with our licence',
};
const unknown = (reason: string) => ({ outcome: 'unknown', reason });

describe('licences that clash with ours are refused', () => {
  it.each([
    'GPL-2.0',
    'GPL-2.0+',
    'GPL-2.0-only',
    'GPL-2.0-or-later',
    'GPL-3.0',
    'GPL-3.0-only',
    'GPL-3.0-or-later',
    'AGPL-1.0-only',
    'AGPL-3.0',
    'AGPL-3.0-only',
    'AGPL-3.0-or-later',
    'SSPL-1.0',
  ])('%s', (id) => {
    expect(judge(id)).toEqual(clash);
  });
});

describe('weak copyleft may ship, meeting its terms', () => {
  it.each([
    'MPL-2.0',
    'LGPL-2.0-only',
    'LGPL-2.1',
    'LGPL-2.1+',
    'LGPL-2.1-only',
    'LGPL-2.1-or-later',
    'LGPL-3.0-only',
    'LGPL-3.0-or-later',
  ])('%s', (id) => {
    expect(judge(id)).toEqual(allowed);
  });
});

describe('every other licence is allowed', () => {
  it.each(['MIT', 'Apache-2.0', 'ISC', 'CC-BY-4.0', 'OFL-1.1', 'BUSL-1.1'])(
    '%s',
    (id) => {
      expect(judge(id)).toEqual(allowed);
    },
  );
});

describe('a licence that cannot be judged is allowed, as unknown', () => {
  it('no licence', () => {
    expect(judge(undefined)).toEqual(unknown('it has no licence'));
  });

  it('a blank licence', () => {
    expect(judge('  ')).toEqual(unknown('it has no licence'));
  });

  it.each([
    'MIT/Apache',
    '(MIT OR ISC',
    '(MIT ISC',
    'MIT OR AND',
    'MIT) OR (ISC',
    '() OR MIT',
    'GPL-2.0-only WITH Classpath-exception-2.0',
    'MIT or ISC',
    'MIT OR',
    'AND MIT',
  ])('an expression it cannot read: %s', (expression) => {
    expect(judge(expression)).toEqual(
      unknown(`cannot read licence "${expression}"`),
    );
  });
});

describe('SPDX expressions', () => {
  it('passes an OR with one branch that does not clash', () => {
    expect(judge('GPL-2.0-only OR MIT')).toEqual(allowed);
  });

  it('refuses an OR whose every branch clashes', () => {
    expect(judge('GPL-2.0-only OR SSPL-1.0')).toEqual(clash);
  });

  it('refuses an AND with one part that clashes', () => {
    expect(judge('MIT AND GPL-2.0-only')).toEqual(clash);
  });

  it('passes an AND of weak copyleft and permissive', () => {
    expect(judge('Apache-2.0 AND LGPL-3.0-or-later AND MIT')).toEqual(allowed);
  });

  it('binds AND tighter than OR', () => {
    expect(judge('MIT OR ISC AND GPL-3.0-only')).toEqual(allowed);
  });

  it('passes a bracketed choice, as npm often writes it', () => {
    expect(judge('(MIT OR Apache-2.0)')).toEqual(allowed);
  });

  it('reads brackets before AND', () => {
    expect(judge('(MIT OR GPL-3.0-only) AND BSD-2-Clause')).toEqual(allowed);
  });

  it('refuses a bracket whose every branch clashes', () => {
    expect(judge('(GPL-2.0-only OR SSPL-1.0) AND MIT')).toEqual(clash);
  });

  it('reads nested brackets', () => {
    expect(judge('((GPL-3.0-only OR MIT) AND (ISC OR AGPL-3.0-only))')).toEqual(
      allowed,
    );
  });
});

describe('checkLicences', () => {
  const planted: Lockfile = {
    packages: {
      '': {},
      'apps/web': { version: '0.0.0' },
      'node_modules/@yawelo-idle/web': { link: true },
      'node_modules/fine': { version: '1.0.0', license: 'MIT' },
      'node_modules/mpl-shipped': {
        version: '2.0.0',
        license: 'MPL-2.0',
        resolved:
          'https://registry.npmjs.org/mpl-shipped/-/mpl-shipped-2.0.0.tgz',
      },
      'node_modules/gpl-shipped': { version: '5.0.0', license: 'GPL-2.0-only' },
      'node_modules/gpl-tool': {
        version: '3.0.0',
        license: 'GPL-3.0-only',
        dev: true,
      },
      'node_modules/bare-shipped': { version: '6.0.0' },
      'node_modules/a/node_modules/bare': { version: '4.0.0', dev: true },
    },
  };

  it('judges every third-party package and skips the workspaces', () => {
    expect(checkLicences(planted).judged).toBe(6);
  });

  it('refuses a clashing licence in both tiers, naming version, licence, tier and reason', () => {
    expect(describeFindings(checkLicences(planted).refused)).toBe(
      [
        'gpl-shipped 5.0.0 (GPL-2.0-only, shipped): GPL, AGPL and SSPL clash with our licence',
        'gpl-tool 3.0.0 (GPL-3.0-only, build): GPL, AGPL and SSPL clash with our licence',
      ].join('\n'),
    );
  });

  it('names an unknown licence in both tiers without refusing it', () => {
    expect(describeFindings(checkLicences(planted).unknown)).toBe(
      [
        'bare-shipped 6.0.0 ((none), shipped): it has no licence',
        'bare 4.0.0 ((none), build): it has no licence',
      ].join('\n'),
    );
  });
});

describe("this repository's lockfile", () => {
  it('holds no package whose licence is refused (npm run licences)', () => {
    const lock = JSON.parse(
      readFileSync('package-lock.json', 'utf8'),
    ) as Lockfile;
    const { refused } = checkLicences(lock);
    expect(refused, describeFindings(refused)).toEqual([]);
  });
});
