import { createPrivateKey, generateKeyPairSync } from 'node:crypto';
import type { TestProject } from 'vitest/node';
import type { AppKeys } from './test/roadmap/provided';

/**
 * The roadmap tests' global setup (#1476): runs once, in Node, before any
 * test file, and makes a fresh RSA key pair for the App, so no private key is
 * ever committed. The tests and the Worker's ROADMAP_APP_KEY binding read it
 * with `inject`.
 */
export default function setup(project: TestProject): void {
  const keys = generateKeyPairSync('rsa', {
    modulusLength: 2048,
    privateKeyEncoding: { type: 'pkcs1', format: 'pem' },
    publicKeyEncoding: { type: 'spki', format: 'pem' },
  });
  const provided: AppKeys = {
    appKeyPkcs1: keys.privateKey,
    appKeyPkcs8: createPrivateKey(keys.privateKey).export({
      type: 'pkcs8',
      format: 'pem',
    }),
    appKeySpki: keys.publicKey,
  };
  project.provide('appKeyPkcs1', provided.appKeyPkcs1);
  project.provide('appKeyPkcs8', provided.appKeyPkcs8);
  project.provide('appKeySpki', provided.appKeySpki);
}
