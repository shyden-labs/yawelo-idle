import { readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname } from 'node:path';
import { describe, expect, it } from 'vitest';
import { fromEnvironment, writeSecretsFile } from '../../scripts/test-secrets';

/**
 * TEST's holding page's secrets file (#784 AC4): the deploy uploads the door
 * secret from the `test` environment's TEST_DOOR_SECRET with the Worker
 * itself (`cf deploy --secrets-file`), so the page answers only requests its
 * door sends and no person types the secret into Cloudflare. A missing one
 * stops the deploy, naming the GitHub secret to set.
 */

const VALUES = { DOOR_SECRET: 'Zm9vYmFyYmF6cXV4+/=' };
const testDirectories = () =>
  readdirSync(tmpdir()).filter((entry) => entry.startsWith('test-secrets-'));

describe('writeSecretsFile', () => {
  it('writes the door secret, exactly, in JSON, and returns where', () => {
    const path = writeSecretsFile(VALUES);
    expect(JSON.parse(readFileSync(path, 'utf8'))).toStrictEqual(VALUES);
  });

  it('writes nothing it was not asked for, even when more is handed in', () => {
    const path = writeSecretsFile({
      ...VALUES,
      ROADMAP_APP_KEY: 'leftover',
    } as Parameters<typeof writeSecretsFile>[0]);
    expect(
      Object.keys(JSON.parse(readFileSync(path, 'utf8')) as object),
    ).toEqual(['DOOR_SECRET']);
  });

  it('writes into a directory named for TEST', () => {
    expect(basename(dirname(writeSecretsFile(VALUES)))).toMatch(
      /^test-secrets-/,
    );
  });

  it('refuses a missing DOOR_SECRET, naming TEST_DOOR_SECRET, and writes nothing', () => {
    const before = testDirectories();
    expect(() => writeSecretsFile({ DOOR_SECRET: undefined })).toThrow(
      'TEST_DOOR_SECRET is not set',
    );
    expect(testDirectories()).toStrictEqual(before);
  });

  it('refuses an empty DOOR_SECRET, naming TEST_DOOR_SECRET, and writes nothing', () => {
    const before = testDirectories();
    expect(() => writeSecretsFile({ DOOR_SECRET: '' })).toThrow(
      'TEST_DOOR_SECRET is not set',
    );
    expect(testDirectories()).toStrictEqual(before);
  });
});

describe('fromEnvironment', () => {
  it('reads the door secret from TEST_DOOR_SECRET, as the deploy step sets it', () => {
    const path = fromEnvironment({ TEST_DOOR_SECRET: 'from-the-step' });
    expect(JSON.parse(readFileSync(path, 'utf8'))).toStrictEqual({
      DOOR_SECRET: 'from-the-step',
    });
  });

  it('refuses when the step set no TEST_DOOR_SECRET, naming it', () => {
    expect(() => fromEnvironment({})).toThrow('TEST_DOOR_SECRET is not set');
  });
});
