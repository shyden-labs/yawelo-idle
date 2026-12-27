/**
 * Serves the one empty page the engines specs open (#160 AC6), at
 * http://127.0.0.1:<port>/. A page needs a real origin for the engine to
 * give it IndexedDB, and 127.0.0.1 is a secure context in every engine, so
 * the specs reach a real server rather than an intercepted request (#813).
 */
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';

/**
 * Audio for the audio engine's spec (#290): the test tones and a file that is
 * not audio, under /audio/. Anything else but the page is a 404.
 */
const AUDIO_DIRS = [
  'tests/engines/audio-tones/',
  'tests/engines/audio-broken/',
];
const AUDIO_TYPES: Readonly<Record<string, string>> = {
  webm: 'audio/webm',
  m4a: 'audio/mp4',
};

const audioFile = (url: string): Buffer | undefined => {
  const name = /^\/audio\/([\w-]+\.(?:webm|m4a))$/.exec(url)?.[1];
  if (name === undefined) return undefined;
  const dir = AUDIO_DIRS.find((folder) => existsSync(`${folder}${name}`));
  return dir === undefined ? undefined : readFileSync(`${dir}${name}`);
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
