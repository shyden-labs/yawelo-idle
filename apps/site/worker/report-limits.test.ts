import { describe, expect, it } from 'vitest';
import { connectionOf, counterKey, utcDay } from './report-limits';

/**
 * The per-connection cap's key (#855 AC3), copied from shyden.co.uk
 * (shyden-labs/shyden.co.uk#872): IPv4 whole, IPv6 by its /64, a garbled
 * header refused, and only an HMAC of the day and the connection kept.
 */
describe('connectionOf', () => {
  it.each([
    ['203.0.113.7', '203.0.113.7'],
    ['0.0.0.0', '0.0.0.0'],
    ['255.255.255.255', '255.255.255.255'],
  ])('keeps the IPv4 address %s whole', (header, want) => {
    expect(connectionOf(header)).toBe(want);
  });

  it.each([
    ['2001:db8:85a3:8d3:1319:8a2e:370:7348', '2001:db8:85a3:8d3::/64'],
    ['2001:DB8:85A3:08D3:1319:8A2E:0370:7348', '2001:db8:85a3:8d3::/64'],
    ['2001:db8::1', '2001:db8:0:0::/64'],
    ['2001:db8:1:2::', '2001:db8:1:2::/64'],
    ['::1', '0:0:0:0::/64'],
    ['::ffff:203.0.113.7', '0:0:0:0::/64'],
  ])('cuts the IPv6 address %s to its /64', (header, want) => {
    expect(connectionOf(header)).toBe(want);
  });

  it('gives two addresses in one /64 the same connection', () => {
    expect(connectionOf('2001:db8:1:2:aaaa::1')).toBe(
      connectionOf('2001:db8:1:2:bbbb::2'),
    );
  });

  it.each([
    [null],
    [''],
    ['   '],
    ['256.0.0.1'],
    ['1.2.3'],
    ['1.2.3.4.5'],
    ['01.2.3.4'],
    ['1.2.3.4 '],
    ['example.com'],
    ['2001:db8:::1'],
    ['2001:db8::1::2'],
    ['2001:db8:1:2:3:4:5:6:7'],
    ['2001:db8:1:2:3:4:5'],
    ['2001:db8:g::1'],
    ['2001:db8:12345::1'],
    ['203.0.113.7, 198.51.100.1'],
  ])('refuses the garbled header %j', (header) => {
    expect(connectionOf(header)).toBeNull();
  });
});

describe('utcDay', () => {
  it.each([
    [Date.UTC(2026, 11, 29, 0, 0, 0), '2026-12-29'],
    [Date.UTC(2026, 11, 29, 23, 59, 59, 999), '2026-12-29'],
    [Date.UTC(2026, 11, 30, 0, 0, 0), '2026-12-30'],
    [Date.UTC(2027, 0, 1, 3, 0, 0), '2027-01-01'],
  ])('names the UTC day of %i as %s', (ms, want) => {
    expect(utcDay(ms)).toBe(want);
  });
});

describe('counterKey', () => {
  it('is HMAC-SHA-256 of the day, a space and the connection, in 64 lowercase hex', async () => {
    const key = await counterKey('s3cret', '2026-12-29', '203.0.113.7');
    // openssl dgst -sha256 -hmac s3cret of the bytes '2026-12-29 203.0.113.7'
    expect(key).toBe(
      'ff08436cc0dcd3e96e3a078d9701e1bab43488d6eabc91b8dbdc5b4e6db28dc2',
    );
    expect(key).toMatch(/^[0-9a-f]{64}$/);
  });

  it('differs from one day to the next for one connection', async () => {
    expect(await counterKey('s', '2026-12-29', '203.0.113.7')).not.toBe(
      await counterKey('s', '2026-12-30', '203.0.113.7'),
    );
  });

  it('differs with the secret', async () => {
    expect(await counterKey('a', '2026-12-29', '203.0.113.7')).not.toBe(
      await counterKey('b', '2026-12-29', '203.0.113.7'),
    );
  });

  it('never contains the address', async () => {
    const key = await counterKey('s', '2026-12-29', '203.0.113.7');
    expect(key).not.toContain('203');
  });
});
