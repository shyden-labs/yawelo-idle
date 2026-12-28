import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * The support page keeps room for ShyDesk's piece while it loads
 * (#1475 AC1): its custom element renders nothing until its script has
 * run, so without a reserved height the page jumps when the form appears.
 * ShyDesk's floor for every state is its status line, 3em
 * (shyden-labs/shydesk#465).
 */
const css = readFileSync(
  new URL('../../apps/site/src/styles/base.css', import.meta.url),
  'utf8',
);

/** The declarations of the first rule whose selector is exactly `selector`. */
function rule(selector: string): string {
  const match = new RegExp(
    String.raw`(?:^|\})\s*${selector}\s*\{([^}]*)\}`,
    'm',
  ).exec(css);
  if (match?.[1] === undefined)
    throw new Error(`no ${selector} rule in base.css`);
  return match[1];
}

describe('support page reserves the piece its space (#1475)', () => {
  it('gives shydesk-support a min-height of at least 3em', () => {
    const found = /(?:^|;)\s*min-height:\s*([\d.]+)em\s*(?:;|$)/m.exec(
      rule('shydesk-support'),
    );
    expect(found, 'shydesk-support has no min-height in em').not.toBeNull();
    expect(Number(found?.[1])).toBeGreaterThanOrEqual(3);
  });
});
