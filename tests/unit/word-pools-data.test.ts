import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { licenceCheck } from '@yawelo-idle/content';
import type { Exclusion, PoolItem } from '../../tools/word-pools/pools.ts';

/** The pools as committed (#105): what drafting reads must be what the intake allows. */

const read = (name: string): unknown =>
  JSON.parse(
    readFileSync(
      new URL(`../../tools/word-pools/${name}`, import.meta.url),
      'utf8',
    ),
  );

const exclusions = read('exclusions.json') as Record<string, Exclusion[]>;

describe.each(['id', 'en'])('the committed %s pool', (language) => {
  const items = () => read(`pools/${language}.json`) as PoolItem[];

  it('holds no excluded word', () => {
    const left = new Set(exclusions[language]?.map(({ lemma }) => lemma));
    expect(left.size).toBeGreaterThan(0);
    expect(items().filter(({ lemma }) => left.has(lemma))).toEqual([]);
  });

  it('passes the licence guard every course item passes', () => {
    const judged = items().map((item) => ({ ...item, id: item.lemma }));
    expect(licenceCheck('pool', judged)).toMatchObject({
      judged: judged.length,
      errors: [],
    });
  });
});
