/**
 * The translation-report form's per-connection cap (#855 AC3), as
 * shyden.co.uk counts it (shyden-labs/shyden.co.uk#872): the visitor's address
 * is never stored. A connection is its whole IPv4 address, or its IPv6 /64
 * (one home or phone network); the counter key is
 * HMAC-SHA-256(secret, day + ' ' + connection), 64 lowercase hex, so a count
 * cannot be turned back into the address without the secret.
 */

/** The connection `CF-Connecting-IP` names, or null when it is missing or garbled. */
export function connectionOf(_header: string | null): string | null {
  throw new Error('connectionOf: not written yet (#855)');
}

/** The UTC day of a time, `YYYY-MM-DD`: one counter row per connection a day. */
export function utcDay(_ms: number): string {
  throw new Error('utcDay: not written yet (#855)');
}

/** HMAC-SHA-256(secret, `${day} ${connection}`) as 64 lowercase hex. */
export async function counterKey(
  _secret: string,
  _day: string,
  _connection: string,
): Promise<string> {
  await Promise.resolve();
  throw new Error('counterKey: not written yet (#855)');
}
