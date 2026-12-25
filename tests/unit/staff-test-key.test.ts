import { createLocalJWKSet, jwtVerify, SignJWT } from 'jose';
import { describe, expect, it } from 'vitest';
import { staffTestKey } from './staff-test-key';

/**
 * The staff token's key in the unit tests is a fixed test-only pair, read
 * from a file, never generated (#1309): RSA generation measured a median of
 * 40 ms and a slowest of 652 ms in 400 runs, enough to pass the runner's 1 s
 * hook limit on a loaded machine.
 */
describe('the staff tests’ fixed key (#1309)', () => {
  it('signs an RS256 token its public key set verifies', async () => {
    const { keys, privateKey } = await staffTestKey();
    const token = await new SignJWT({})
      .setProtectedHeader({ alg: 'RS256' })
      .setAudience('the-staff-app')
      .sign(privateKey);
    const { protectedHeader } = await jwtVerify(
      token,
      createLocalJWKSet(keys),
      {
        algorithms: ['RS256'],
        audience: 'the-staff-app',
      },
    );
    expect(protectedHeader.alg).toBe('RS256');
  });

  it('is a 2048-bit RSA key, as Cloudflare Access signs with', async () => {
    const { keys } = await staffTestKey();
    const [key] = keys.keys;
    expect(key?.kty).toBe('RSA');
    expect(key?.alg).toBe('RS256');
    expect(Buffer.from(key?.n ?? '', 'base64url').length * 8).toBe(2048);
  });

  it('gives out no private part in its public key set', async () => {
    const { keys } = await staffTestKey();
    expect(Object.keys(keys.keys[0] ?? {}).sort()).toEqual([
      'alg',
      'e',
      'kty',
      'n',
    ]);
  });

  it('has a second key, a stranger’s, that is not the team’s', async () => {
    const team = await staffTestKey('team');
    const stranger = await staffTestKey('stranger');
    expect(stranger.keys.keys[0]?.n).toBeDefined();
    expect(stranger.keys.keys[0]?.n).not.toBe(team.keys.keys[0]?.n);
  });
});
