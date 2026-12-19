/**
 * `npm run word-pools`: the intake (#105) over the real files. Downloads are
 * about 550 MB, kept in node_modules/.cache/yawelo-idle/word-sources.
 *
 * Kaikki replaces its extracts at each new dump. When the one on record is
 * gone, the run refuses the new file: check it, then record its SHA-256 and
 * date in sources.json.
 */
import { createHash } from 'node:crypto';
import {
  createReadStream,
  createWriteStream,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createGunzip } from 'node:zlib';
import { intake, type IntakeConfig, type IntakeIo } from './intake.ts';

const HERE = import.meta.dirname;
const CACHE = join(HERE, '../../node_modules/.cache/yawelo-idle/word-sources');

const json = (name: string): unknown =>
  JSON.parse(readFileSync(join(HERE, name), 'utf8'));

const config: IntakeConfig = {
  sources: json('sources.json') as IntakeConfig['sources'],
  exclusions: json('exclusions.json') as IntakeConfig['exclusions'],
  // What the recorded files gave when they were first read (2026-12-19).
  floors: {
    id: { read: 35_407, kept: 4_400 },
    en: { read: 1_396_111, kept: 4_223 },
  },
};

const io: IntakeIo = {
  has: (file) => existsSync(join(CACHE, file)),
  download: async (url, file) => {
    const response = await fetch(url);
    if (!response.ok || response.body === null)
      throw new Error(`${url} answered ${String(response.status)}`);
    const part = join(CACHE, `${file}.part`);
    await pipeline(Readable.fromWeb(response.body), createWriteStream(part));
    renameSync(part, join(CACHE, file));
  },
  sha256: async (file) => {
    const hash = createHash('sha256');
    await pipeline(createReadStream(join(CACHE, file)), hash);
    return hash.digest('hex');
  },
  text: (file) => readFileSync(join(CACHE, file), 'utf8'),
  lines: (file) =>
    createInterface({
      input: createReadStream(join(CACHE, file)).pipe(createGunzip()),
      crlfDelay: Infinity,
    }),
  write: (name, text) => {
    writeFileSync(join(HERE, 'pools', name), text);
  },
  out: (line) => {
    console.log(line);
  },
};

mkdirSync(CACHE, { recursive: true });
mkdirSync(join(HERE, 'pools'), { recursive: true });
await intake(config, io);
