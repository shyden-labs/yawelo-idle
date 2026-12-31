import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Two of zizmor's findings on PR #1253 (#1219), fixed as it asks:
 * every checkout leaves no credential behind for a later step or artifact
 * (`persist-credentials: false`; no workflow here pushes), and every
 * in-repo call uses GitHub's self-repository syntax `$/` (global rule,
 * CI design 2026-12-07).
 */
const DIR = '.github/workflows';
const files = readdirSync(DIR).filter((f) => f.endsWith('.yml'));
const lines = (file: string) =>
  readFileSync(join(DIR, file), 'utf8').split('\n');

describe('zizmor-clean workflows (#1219)', () => {
  it('reads the workflow folder', () => {
    expect(files.length).toBeGreaterThan(5);
  });

  it('every actions/checkout sets persist-credentials: false', () => {
    const open = files.flatMap((file) => {
      const text = lines(file);
      return text.flatMap((line, i) => {
        if (!/uses:\s*actions\/checkout@/.test(line)) return [];
        const indent = line.search(/\S/);
        const block: string[] = [];
        for (const next of text.slice(i + 1)) {
          if (next.trim() !== '' && next.search(/\S/) <= indent) break;
          block.push(next);
        }
        return block.some((l) => /persist-credentials:\s*false/.test(l))
          ? []
          : [`${file}:${String(i + 1)}`];
      });
    });
    expect(open).toEqual([]);
  });

  it('every in-repo call uses $/, never ./', () => {
    const dotted = files.flatMap((file) =>
      lines(file).flatMap((line, i) =>
        /uses:\s*\.\//.test(line) ? [`${file}:${String(i + 1)}`] : [],
      ),
    );
    expect(dotted).toEqual([]);
  });
});
