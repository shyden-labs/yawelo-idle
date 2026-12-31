/**
 * The staff routes' door (#52 AC5; design §B.4). Cloudflare Access stands in
 * front of them and signs a token for whoever it lets in, a person or a
 * service token. The Worker checks that token itself on every request, so a
 * request that came round Access is refused: the signature against the team's
 * keys, the issuer, this application's audience, and the expiry.
 */
import {
  createRemoteJWKSet,
  errors,
  jwtVerify,
  type JWTVerifyGetKey,
} from 'jose';

/** The header Access puts its token in. */
export const ACCESS_HEADER = 'cf-access-jwt-assertion';

/** The Cloudflare Access application in front of the staff routes. */
export interface AccessApp {
  /** The team's address, `https://<team>.cloudflareaccess.com`: the issuer. */
  readonly team: string;
  /** The application's audience tag. */
  readonly audience: string;
}

/** The team's public keys, where Access publishes them. */
const teamKeys = (team: string): JWTVerifyGetKey =>
  createRemoteJWKSet(new URL('/cdn-cgi/access/certs', team));

/** Whether Access let this request in. The log says why not, never the token. */
export async function isStaff(
  request: Request,
  app: AccessApp,
  keys: JWTVerifyGetKey = teamKeys(app.team),
): Promise<boolean> {
  const token = request.headers.get(ACCESS_HEADER);
  if (token === null) return false;
  try {
    await jwtVerify(token, keys, {
      algorithms: ['RS256'],
      issuer: app.team,
      audience: app.audience,
      requiredClaims: ['exp'],
    });
    return true;
  } catch (error) {
    console.error(
      'staff: the Access token was refused',
      error instanceof errors.JOSEError ? error.code : error,
    );
    return false;
  }
}
