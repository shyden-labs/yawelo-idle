import type { Send } from './smoke-saves.ts';

export function smokePairing(
  _send: Send,
  _random: (length: number) => Uint8Array,
): Promise<string | undefined> {
  return Promise.reject(new Error('smokePairing is not written yet'));
}
