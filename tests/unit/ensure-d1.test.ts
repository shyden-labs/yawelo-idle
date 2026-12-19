import { describe, expect, it } from 'vitest';
import { ensureDatabase, type Cf } from '../../scripts/ensure-d1';

/**
 * The dev D1 database is created by the deploy pipeline, never by hand (#357
 * AC1), and the deploy binds it by the id read here (#391). These cases drive
 * the decision with `cf`'s JSON (#1238): the API's own objects. The first
 * real deploy proves the commands against Cloudflare.
 */
const NAME = 'yawelo-idle-dev';
const ID = '00000000-0000-4000-8000-000000000001';
const OTHER = '00000000-0000-4000-8000-000000000002';

const database = (name: string, uuid: unknown = ID) => ({ uuid, name });
const list = (...entries: unknown[]) => JSON.stringify(entries);
const created = (region?: string) =>
  JSON.stringify({ ...database(NAME), created_in_region: region });

const LIST = ['d1', 'list', '--name', NAME, '--per-page', '100'];
const CREATE = [
  'd1',
  'create',
  '--name',
  NAME,
  '--primary-location-hint',
  'apac',
];

/** Answers each call with the next scripted output, and records the calls. */
function scripted(...outputs: string[]): { cf: Cf; calls: string[][] } {
  const calls: string[][] = [];
  const cf: Cf = (args) => {
    calls.push([...args]);
    const output = outputs[calls.length - 1];
    if (output === undefined)
      throw new Error(`unscripted call: cf ${args.join(' ')}`);
    return output;
  };
  return { cf, calls };
}

describe('ensureDatabase', () => {
  it('returns the id of a database that exists, creating nothing', () => {
    const { cf, calls } = scripted(list(database(NAME)));
    expect(ensureDatabase(NAME, 'apac', cf)).toBe(ID);
    expect(calls).toEqual([LIST]);
  });

  it('creates a missing database at its location, and returns the id read back', () => {
    const { cf, calls } = scripted(
      list(),
      created('APAC'),
      list(database(NAME)),
    );
    expect(ensureDatabase(NAME, 'apac', cf)).toBe(ID);
    expect(calls).toEqual([LIST, CREATE, LIST]);
  });

  it('does not take a longer name for the one asked for', () => {
    const { cf } = scripted(
      list(database(`${NAME}-old`, OTHER), database(NAME)),
    );
    expect(ensureDatabase(NAME, 'apac', cf)).toBe(ID);
  });

  it('refuses two databases of that name, naming both ids', () => {
    const { cf } = scripted(list(database(NAME), database(NAME, OTHER)));
    expect(() => ensureDatabase(NAME, 'apac', cf)).toThrow(
      `2 D1 databases are named ${NAME} (${ID}, ${OTHER}): delete the one not in use`,
    );
  });

  it.each([undefined, 42, 'not-an-id'])(
    'refuses a database whose id is %s',
    (uuid) => {
      const { cf } = scripted(list({ name: NAME, uuid }));
      expect(() => ensureDatabase(NAME, 'apac', cf)).toThrow(
        `cf d1 list printed ${NAME} with no id`,
      );
    },
  );

  it.each([
    ['text', 'cf 1.2.0'],
    ['an object', '{"name":"x"}'],
  ])('refuses a list that is %s, quoting it', (_kind, output) => {
    const { cf } = scripted(output);
    expect(() => ensureDatabase(NAME, 'apac', cf)).toThrow(
      `cf d1 list printed no JSON list: ${output}`,
    );
  });

  it('fails when Cloudflare placed the database in another region', () => {
    const { cf, calls } = scripted(list(), created('WNAM'));
    expect(() => ensureDatabase(NAME, 'apac', cf)).toThrow(
      `cf d1 create placed ${NAME} in region WNAM, not APAC: delete it and deploy again`,
    );
    expect(calls).toHaveLength(2);
  });

  it('fails when the create reports no region at all', () => {
    const { cf } = scripted(list(), created());
    expect(() => ensureDatabase(NAME, 'apac', cf)).toThrow(
      `cf d1 create placed ${NAME} in region undefined, not APAC`,
    );
  });

  it('fails when the database is still missing after the create', () => {
    const { cf } = scripted(list(), created('APAC'), list());
    expect(() => ensureDatabase(NAME, 'apac', cf)).toThrow(
      `cf d1 create returned, but the list still does not hold ${NAME}`,
    );
  });

  it('refuses a location D1 does not offer, creating nothing', () => {
    const { cf } = scripted();
    expect(() => ensureDatabase(NAME, 'asia', cf)).toThrow(
      'asia is not a D1 location (weur, eeur, apac, oc, wnam, enam)',
    );
  });
});
