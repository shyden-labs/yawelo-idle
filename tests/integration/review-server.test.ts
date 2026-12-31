import { spawn } from 'node:child_process';
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { request, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startReview } from '../../tools/review/server.ts';

/** The review tool's real server on a fixture course (#107 AC1, AC4 to AC6). */
let root = '';
let server: Server | undefined;

/** One request, its path sent exactly as written: fetch would tidy `..`. */
const get = (
  path: string,
  method = 'GET',
): Promise<{ status: number; body: string; headers: NodeJS.Dict<unknown> }> =>
  new Promise((resolve, reject) => {
    const { port } = server?.address() as AddressInfo;
    request({ host: '127.0.0.1', port, path, method }, (response) => {
      let body = '';
      response.setEncoding('utf8');
      response.on('data', (chunk: string) => (body += chunk));
      response.on('end', () => {
        resolve({
          status: response.statusCode ?? 0,
          body,
          headers: response.headers,
        });
      });
    })
      .on('error', reject)
      .end();
  });

beforeAll(async () => {
  root = mkdtempSync(join(tmpdir(), 'review-'));
  const dir = join(root, 'courses');
  mkdirSync(dir);
  copyFileSync(
    'packages/content/test/fixtures/en-id.min.json',
    join(dir, 'en-id.json'),
  );
  writeFileSync(join(dir, 'broken.json'), '{"id":');
  writeFileSync(join(dir, 'notes.txt'), 'SECRET');
  writeFileSync(join(root, 'secret.json'), '"SECRET"');
  server = await startReview({ dir, port: 0 });
});

afterAll(() => {
  server?.close();
  rmSync(root, { recursive: true, force: true });
});

describe('the review server', () => {
  it('listens on 127.0.0.1 alone', () => {
    expect((server?.address() as AddressInfo).address).toBe('127.0.0.1');
  });

  it.each(['0.0.0.0', '::', '192.168.1.5', 'localhost', ''])(
    'refuses to bind %j',
    async (host) => {
      await expect(startReview({ dir: root, port: 0, host })).rejects.toThrow(
        'only on 127.0.0.1',
      );
    },
  );

  it('lists the course files', async () => {
    const { status, body } = await get('/');
    expect(status).toBe(200);
    expect(body).toContain('/course/en-id');
    expect(body).toContain('/course/broken');
    expect(body).not.toContain('notes');
  });

  it('opens an item, under a policy that runs no script', async () => {
    const { status, body, headers } = await get('/course/en-id?kind=lexicon');
    expect(status).toBe(200);
    expect(body).toContain('Rumah saya besar.');
    expect(headers['content-type']).toBe('text/html; charset=utf-8');
    expect(headers['content-security-policy']).toContain("default-src 'none'");
  });

  it('answers a broken course with its error, and keeps running', async () => {
    const { status, body } = await get('/course/broken');
    expect(status).toBe(422);
    expect(body).toContain('not valid JSON');
    expect((await get('/course/en-id')).status).toBe(200);
  });

  it.each([
    '/course/../secret',
    '/course/..%2fsecret',
    '/course/%2e%2e%2fsecret',
    '/course/%2e%2e/secret',
    '/course/..%5csecret',
    '/course/notes.txt',
    '/../secret.json',
    '/course//etc/passwd',
    '/course/%00',
  ])('%s reaches no file', async (path) => {
    const { status, body } = await get(path);
    expect(status).toBe(404);
    expect(body).not.toContain('SECRET');
  });

  it('refuses any method but a read or a decision', async () => {
    expect((await get('/', 'PUT')).status).toBe(405);
  });

  it('starts from its command on the real courses, and prints its address', async () => {
    const child = spawn(process.execPath, ['tools/review/server.ts', '0']);
    try {
      const address = await new Promise<string>((resolve, reject) => {
        let out = '';
        child.stdout.setEncoding('utf8');
        child.stdout.on('data', (chunk: string) => {
          out += chunk;
          const url = /http:\/\/127\.0\.0\.1:\d+\//.exec(out)?.[0];
          if (url !== undefined) resolve(url);
        });
        child.on('exit', (code) => {
          reject(new Error(`the tool stopped with ${String(code)}: ${out}`));
        });
      });
      const page = await (await fetch(`${address}course/en-id`)).text();
      expect(page).toContain('Jakarta');
    } finally {
      child.kill();
    }
  });
});
