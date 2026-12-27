/**
 * Serves the one empty page the engines specs open (#160 AC6), at
 * http://127.0.0.1:<port>/. A page needs a real origin for the engine to
 * give it IndexedDB, and 127.0.0.1 is a secure context in every engine, so
 * the specs reach a real server rather than an intercepted request (#813).
 */
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';

/**
 * Audio for the audio engine's spec (#290): the test tones under /audio/, and
 * `corrupt`, which answers bytes that are not audio. Made here, not kept as a
 * file, so the repository holds no audio-typed file outside the intake (#288).
 * Anything else but the page is a 404.
 */
const TONES = 'tests/engines/audio-tones/';
const NOT_AUDIO = Buffer.from('not audio at all\n');
const AUDIO_TYPES: Readonly<Record<string, string>> = {
  webm: 'audio/webm',
  m4a: 'audio/mp4',
};

const audioFile = (url: string): Buffer | undefined => {
  const name = /^\/audio\/([\w-]+\.(?:webm|m4a))$/.exec(url)?.[1];
  if (name === undefined) return undefined;
  if (name.startsWith('corrupt.')) return NOT_AUDIO;
  return existsSync(`${TONES}${name}`)
    ? readFileSync(`${TONES}${name}`)
    : undefined;
};

const port = Number(process.argv[2]);
if (!Number.isInteger(port)) throw new Error('usage: page-server.ts <port>');

createServer((request, response) => {
  const url = request.url ?? '';
  const audio = audioFile(url);
  if (audio !== undefined) {
    response
      .writeHead(200, {
        'content-type': AUDIO_TYPES[url.split('.').pop() ?? ''] ?? '',
      })
      .end(audio);
    return;
  }
  if (url !== '/') {
    response.writeHead(404).end();
    return;
  }
  response
    .writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
    .end('<!doctype html><title>engines</title>');
}).listen(port, '127.0.0.1');
