import { readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname } from 'node:path';
import { describe, expect, it } from 'vitest';
import { fromEnvironment, writeSecretsFile } from '../../scripts/prod-secrets';

/**
 * The production site Worker's secrets file (#426 AC1, #425 AC5): the release
 * uploads the roadmap's webhook secret and read-only App key from the
 * `production` environment with the Worker itself (`cf deploy
 * --secrets-file`), so no person types either into Cloudflare. A missing one
 * stops the release, naming the GitHub secret to set (#759 AC3).
 */

const VALUES = {
  ROADMAP_WEBHOOK_SECRET: 'd2ViaG9vaw+/=',
  ROADMAP_APP_KEY:
    '-----BEGIN PRIVATE KEY-----\nabc\n-----END PRIVATE KEY-----\n',
};
const prodDirectories = () =>
  readdirSync(tmpdir()).filter((entry) => entry.startsWith('prod-secrets-'));

describe('writeSecretsFile', () => {
  it('writes both roadmap secrets, exactly, in JSON, and returns where', () => {
    const path = writeSecretsFile(VALUES);
    expect(JSON.parse(readFileSync(path, 'utf8'))).toStrictEqual(VALUES);
  });

  it('writes nothing it was not asked for, even when more is handed in', () => {
    const path = writeSecretsFile({
      ...VALUES,
      DOOR_SECRET: 'leftover',
    } as Parameters<typeof writeSecretsFile>[0]);
    expect(
      Object.keys(JSON.parse(readFileSync(path, 'utf8')) as object),
    ).toEqual(['ROADMAP_WEBHOOK_SECRET', 'ROADMAP_APP_KEY']);
  });

  it('writes into a directory named for production', () => {
    expect(basename(dirname(writeSecretsFile(VALUES)))).toMatch(
      /^prod-secrets-/,
    );
  });

  it.each(['ROADMAP_WEBHOOK_SECRET', 'ROADMAP_APP_KEY'] as const)(
    'refuses a missing %s, naming it, and writes nothing',
    (name) => {
      const before = prodDirectories();
      expect(() => writeSecretsFile({ ...VALUES, [name]: undefined })).toThrow(
        `${name} is not set`,
      );
      expect(prodDirectories()).toStrictEqual(before);
    },
  );

  it.each(['ROADMAP_WEBHOOK_SECRET', 'ROADMAP_APP_KEY'] as const)(
    'refuses an empty %s, naming it, and writes nothing',
    (name) => {
      const before = prodDirectories();
      expect(() => writeSecretsFile({ ...VALUES, [name]: '' })).toThrow(
        `${name} is not set`,
      );
      expect(prodDirectories()).toStrictEqual(before);
    },
  );
});

describe('fromEnvironment', () => {
  it('reads both secrets from the names the release step sets', () => {
    const path = fromEnvironment({
      ROADMAP_WEBHOOK_SECRET: 'hook',
      ROADMAP_APP_KEY: 'key',
    });
    expect(JSON.parse(readFileSync(path, 'utf8'))).toStrictEqual({
      ROADMAP_WEBHOOK_SECRET: 'hook',
      ROADMAP_APP_KEY: 'key',
    });
  });

  it('refuses when the step set neither, naming the first missing', () => {
    expect(() => fromEnvironment({})).toThrow(
      'ROADMAP_WEBHOOK_SECRET is not set',
    );
  });
});
