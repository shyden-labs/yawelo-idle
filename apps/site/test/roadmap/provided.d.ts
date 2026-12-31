/**
 * The App key pair the roadmap tests' global setup makes in Node (#1476): the
 * tests run inside workerd under Cloudflare's Vitest plugin, where no Node
 * crypto is at hand, so the keys arrive through Vitest's `provide`/`inject`.
 * One pair per run: keys carry no state, so no file sees another's.
 */
export interface AppKeys {
  /** The private key as GitHub hands it out (PKCS#1 PEM). */
  appKeyPkcs1: string;
  /** The same private key in PKCS#8 PEM. */
  appKeyPkcs8: string;
  /** The public key (SPKI PEM), which the fake GitHub verifies with. */
  appKeySpki: string;
}

declare module 'vitest' {
  // Vitest's own name for what `provide` may carry; an interface so it merges.
  // eslint-disable-next-line @typescript-eslint/no-empty-object-type
  export interface ProvidedContext extends AppKeys {}
}
