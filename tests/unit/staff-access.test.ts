import {
  createLocalJWKSet,
  SignJWT,
  UnsecuredJWT,
  type JWTVerifyGetKey,
} from 'jose';
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
  type MockInstance,
} from 'vitest';
import { ACCESS_HEADER, isStaff } from '../../apps/sync-worker/src/staff';
import { staffTestKey } from './staff-test-key';

/**
 * The staff routes' door (#52 AC5; design §B.4): the Cloudflare Access token
 * on a request, checked against the team's keys, its audience and its expiry.
 * The key set here is made by the test, so nothing leaves this process.
 */
const TEAM = 'https://staff-test.cloudflareaccess.com';
const AUDIENCE = 'the-staff-app';
const APP = { team: TEAM, audience: AUDIENCE };

type KeyPair = Awaited<ReturnType<typeof staffTestKey>>;
let team: KeyPair;
let stranger: KeyPair;
let keys: JWTVerifyGetKey;

beforeAll(async () => {
  // Fixed keys, never generated: generation's time varies at random (#1309).
  team = await staffTestKey('team');
  stranger = await staffTestKey('stranger');
  keys = createLocalJWKSet({
    keys: team.keys.keys.map((key) => ({ ...key, kid: 'k1' })),
  });
});

interface Token {
  readonly issuer?: string;
  readonly audience?: string;
  /** Seconds from now; null leaves the claim out. */
  readonly expiresIn?: number | null;
  readonly signer?: KeyPair;
}

const token = ({
  issuer = TEAM,
  audience = AUDIENCE,
  expiresIn = 60,
  signer = team,
}: Token = {}): Promise<string> => {
  const jwt = new SignJWT({ email: 'staff@example.test' })
    .setProtectedHeader({ alg: 'RS256', kid: 'k1' })
    .setIssuer(issuer)
    .setAudience(audience);
  if (expiresIn !== null)
    jwt.setExpirationTime(Math.floor(Date.now() / 1000) + expiresIn);
  return jwt.sign(signer.privateKey);
};

const asked = (value?: string) =>
  isStaff(
    new Request('https://sync.test/v1/staff/content-reports', {
      headers: value === undefined ? {} : { [ACCESS_HEADER]: value },
    }),
    APP,
    keys,
  );

let logged: MockInstance<typeof console.error>;
beforeEach(() => {
  logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe('a staff request’s Access token (#52 AC5)', () => {
  it('is let in when the team signed it for this application', async () => {
    expect(await asked(await token())).toBe(true);
    expect(logged).not.toHaveBeenCalled();
  });

  it('is refused when there is none', async () => {
    expect(await asked()).toBe(false);
  });

  it.each<[string, Token]>([
    ['it has expired', { expiresIn: -1 }],
    ['it never expires', { expiresIn: null }],
    ['it is for another application', { audience: 'another-app' }],
    ['another team issued it', { issuer: 'https://x.cloudflareaccess.com' }],
  ])('is refused when %s', async (_, claims) => {
    expect(await asked(await token(claims))).toBe(false);
  });

  it('is refused when another key signed it', async () => {
    expect(await asked(await token({ signer: stranger }))).toBe(false);
  });

  it('is refused when it is not signed', async () => {
    const unsigned = new UnsecuredJWT({})
      .setIssuer(TEAM)
      .setAudience(AUDIENCE)
      .setExpirationTime('1m')
      .encode();
    expect(await asked(unsigned)).toBe(false);
  });

  it('is refused when it is not a token at all', async () => {
    expect(await asked('not-a-token')).toBe(false);
  });

  it('is never written to the log, only why it was refused', async () => {
    const value = await token({ expiresIn: -1 });
    await asked(value);
    expect(logged.mock.calls).toEqual([
      ['staff: the Access token was refused', 'ERR_JWT_EXPIRED'],
    ]);
  });
});
