/**
 * The translation-report form's per-connection cap (#855 AC3), as
 * shyden.co.uk counts it (shyden-labs/shyden.co.uk#872): the visitor's address
 * is never stored. A connection is its whole IPv4 address, or its IPv6 /64
 * (one home or phone network); the counter key is
 * HMAC-SHA-256(secret, day + ' ' + connection), 64 lowercase hex, so a count
 * cannot be turned back into the address without the secret.
 */

const OCTET = /^(?:0|[1-9]\d{0,2})$/;
const HEXTET = /^[0-9a-f]{1,4}$/i;

/** The address as four octets, or null when it is not dotted IPv4. */
function ipv4(text: string): string | null {
  const octets = text.split('.');
  if (octets.length !== 4) return null;
  const valid = octets.every((o) => OCTET.test(o) && Number(o) <= 255);
  return valid ? octets.join('.') : null;
}

/** The groups of one side of `::`, an IPv4 tail counting as two, or null. */
function groups(side: string, last: boolean): number[] | null {
  if (side === '') return [];
  const parts = side.split(':');
  const out: number[] = [];
  for (const [i, part] of parts.entries()) {
    if (last && i === parts.length - 1 && part.includes('.')) {
      const v4 = ipv4(part);
      if (v4 === null) return null;
      const [a = 0, b = 0, c = 0, d = 0] = v4.split('.').map(Number);
      out.push(a * 256 + b, c * 256 + d);
    } else if (HEXTET.test(part)) {
      out.push(Number.parseInt(part, 16));
    } else {
      return null;
    }
  }
  return out;
}

/** The eight groups of an IPv6 address, or null when it is not one. */
function ipv6(text: string): number[] | null {
  const halves = text.split('::');
  if (halves.length > 2) return null;
  const [head = '', tail] = halves;
  const front = groups(head, tail === undefined);
  const back = tail === undefined ? [] : groups(tail, true);
  if (front === null || back === null) return null;
  const missing = 8 - front.length - back.length;
  if (tail === undefined ? missing !== 0 : missing < 1) return null;
  return [...front, ...Array<number>(Math.max(missing, 0)).fill(0), ...back];
}

/** The connection `CF-Connecting-IP` names, or null when it is missing or garbled. */
export function connectionOf(header: string | null): string | null {
  if (header === null) return null;
  const v4 = ipv4(header);
  if (v4 !== null) return v4;
  const v6 = ipv6(header);
  if (v6 === null) return null;
  return `${v6
    .slice(0, 4)
    .map((g) => g.toString(16))
    .join(':')}::/64`;
}

/** The UTC day of a time, `YYYY-MM-DD`: one counter row per connection a day. */
export function utcDay(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

/** HMAC-SHA-256(secret, `${day} ${connection}`) as 64 lowercase hex. */
export async function counterKey(
  secret: string,
  day: string,
  connection: string,
): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const mac = await crypto.subtle.sign(
    'HMAC',
    key,
    encoder.encode(`${day} ${connection}`),
  );
  return [...new Uint8Array(mac)]
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}
