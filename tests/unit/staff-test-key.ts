import { readFileSync } from 'node:fs';
import { importJWK, type JSONWebKeySet, type JWK } from 'jose';

/**
 * The fixed test-only keys the unit tests sign staff tokens with (#1309).
 * Read from a file, never generated: RSA generation's time varies at random
 * (a median of 40 ms, a slowest of 652 ms in 400 measured runs), and a test
 * hook has 1 s.
 */
const KEYS = (
  JSON.parse(
    readFileSync(
      new URL('fixtures/staff-test-key.json', import.meta.url),
      'utf8',
    ),
  ) as { keys: Record<'team' | 'stranger', JWK> }
).keys;

/** The key set a Worker verifies with, and the private key that signs. */
export async function staffTestKey(who: 'team' | 'stranger' = 'team'): Promise<{
  keys: JSONWebKeySet;
  privateKey: CryptoKey;
}> {
  const key = KEYS[who];
  const { kty, n, e, alg } = key;
  if (
    kty === undefined ||
    n === undefined ||
    e === undefined ||
    alg === undefined
  )
    throw new Error(`staff-test-key.json's ${who} key lacks kty, n, e or alg`);
  const privateKey = await importJWK(key, 'RS256');
  if (!(privateKey instanceof CryptoKey))
    throw new Error(`staff-test-key.json's ${who} key is not an RSA key`);
  return { keys: { keys: [{ kty, n, e, alg }] }, privateKey };
}
