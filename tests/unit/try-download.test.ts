import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { describe, expect, it } from 'vitest';
import {
  downloadFailed,
  planFrom,
  runShown,
  tryDownload,
  type Outcome,
  type Plan,
} from '../../scripts/try-download';

/**
 * The one thing CI tries again is a failed download, inside its own step
 * (Shyden, 2026-12-13; #1250): a stated pause apart, each failure named with
 * the download it was on, failing at a stated number of tries. Anything else
 * that goes wrong in the command fails at once. No process starts here: the
 * run, the pause and the printing are stood in.
 */

const GET =
  'Get:58 http://azure.archive.ubuntu.com/ubuntu noble-updates/main amd64 libauthen-sasl-perl all 2.1700-1ubuntu0.1 [40.8 kB]';
const PLAN: Plan = {
  label: 'Edge',
  tries: 2,
  limitSeconds: 250,
  pauseSeconds: 15,
  command: ['npx', '--no', 'playwright', 'install', 'msedge'],
};

const PASSED: Outcome = { status: 0, output: `${GET}\nFetched 221 MB\n` };
const STALLED: Outcome = { status: 124, output: `Get:1 older\n${GET}\n` };

/** Runs the plan over the given outcomes, recording every call in order. */
async function play(
  outcomes: readonly Outcome[],
  plan: Plan = PLAN,
): Promise<{ status: number; log: readonly string[] }> {
  const log: string[] = [];
  const left = [...outcomes];
  const status = await tryDownload(plan, {
    run: (command) => {
      log.push(`run ${command.join(' ')}`);
      const next = left.shift();
      if (next === undefined) throw new Error('one run too many');
      return Promise.resolve(next);
    },
    pause: (seconds) => {
      log.push(`pause ${String(seconds)}`);
      return Promise.resolve();
    },
    say: (line) => log.push(line),
  });
  return { status, log };
}

const RUN = 'run timeout --kill-after=5 250 npx --no playwright install msedge';

describe('a failed download is tried again inside its step (#1250)', () => {
  it('runs once under the limit when the download works', async () => {
    expect(await play([PASSED])).toEqual({ status: 0, log: [RUN] });
  });

  it('names a stalled try and its last download, pauses, and passes on the second', async () => {
    expect(await play([STALLED, PASSED])).toEqual({
      status: 0,
      log: [
        RUN,
        `::warning::Edge download stalled at 250 s (try 1 of 2); its last download was: ${GET}`,
        'pause 15',
        RUN,
      ],
    });
  });

  it('fails at the last try, naming it, with no pause after', async () => {
    expect(await play([STALLED, STALLED])).toEqual({
      status: 124,
      log: [
        RUN,
        `::warning::Edge download stalled at 250 s (try 1 of 2); its last download was: ${GET}`,
        'pause 15',
        RUN,
        `::error::Edge download stalled at 250 s (try 2 of 2); its last download was: ${GET}`,
      ],
    });
  });

  it('tries again when the mirror refuses rather than stalls, naming the error', async () => {
    const refused: Outcome = {
      status: 100,
      output: `${GET}\nE: Failed to fetch http://azure.archive.ubuntu.com/x.deb  503  Service Unavailable\n`,
    };
    const { status, log } = await play([refused, PASSED]);
    expect(status).toBe(0);
    expect(log[1]).toBe(
      '::warning::Edge download failed with exit 100 (try 1 of 2): E: Failed to fetch http://azure.archive.ubuntu.com/x.deb  503  Service Unavailable',
    );
  });

  it('never tries anything but a download again', async () => {
    const broken: Outcome = {
      status: 1,
      output: 'Fetched 221 MB in 9s\ndpkg: error processing package\n',
    };
    expect(await play([broken])).toEqual({
      status: 1,
      log: [
        RUN,
        '::error::Edge install failed with exit 1, and not while downloading, so it is not tried again',
      ],
    });
  });

  it('says so when a stall came before any download line', async () => {
    const { log } = await play([{ status: 124, output: '' }, PASSED]);
    expect(log[1]).toContain('its last download was: none started');
  });
});

describe('what counts as a failed download (#1250)', () => {
  it.each<[string, Outcome, boolean]>([
    ['a stall while fetching', STALLED, true],
    ['a stall that had to be killed', { ...STALLED, status: 137 }, true],
    [
      'a stall on the second fetch, after the lists came',
      { status: 124, output: `Get:1 lists\nFetched 34 MB\n${GET}\n` },
      true,
    ],
    [
      'a stall after everything was fetched',
      { status: 124, output: `${GET}\nFetched 221 MB\nUnpacking edge\n` },
      false,
    ],
    [
      'a host that does not resolve',
      { status: 1, output: 'curl: (6) Could not resolve host: example.com' },
      true,
    ],
    // #1504: binaries.sonarsource.com refused the Sonar scanner once with a
    // 403 (sonarcloud run 52497054924) and served it minutes later.
    ...(['403', '408', '429', '500', '502', '503', '504'] as const).map(
      (code): [string, Outcome, boolean] => [
        `a host that answers ${code}`,
        {
          status: 22,
          output: `curl: (22) The requested URL returned error: ${code}`,
        },
        true,
      ],
    ),
    // #1576: packages.microsoft.com answered the signing key with 1,484 bytes
    // that were not a key (browsers run 53250209276), so the Edge install
    // stopped; the same URL served the key from elsewhere minutes later.
    [
      'a signing key that came back as something else',
      {
        status: 1,
        output:
          '+ gpg --dearmor\ngpg: no valid OpenPGP data found.\nFailed to install browsers\nError: Failed to install msedge',
      },
      true,
    ],
    [
      'a signing key that came back as something else, then a stall',
      { status: 124, output: 'gpg: no valid OpenPGP data found.\n' },
      true,
    ],
    [
      'a file that is not there (404)',
      {
        status: 22,
        output: 'curl: (22) The requested URL returned error: 404',
      },
      false,
    ],
    [
      'a package that does not exist',
      { status: 100, output: 'E: Unable to locate package edge' },
      false,
    ],
  ])('%s', (_label, outcome, expected) => {
    expect(downloadFailed(outcome)).toBe(expected);
  });
});

describe('running the command (#1250)', () => {
  /** A stood-in process, and what `runShown` started and showed. */
  function standIn(): {
    child: EventEmitter & { stdout: PassThrough; stderr: PassThrough };
    started: unknown[];
    shown: string[];
    outcome: Promise<Outcome>;
  } {
    const child = Object.assign(new EventEmitter(), {
      stdout: new PassThrough(),
      stderr: new PassThrough(),
    });
    const started: unknown[] = [];
    const shown: string[] = [];
    const outcome = runShown(
      ['timeout', '9', 'apt'],
      (file, args) => {
        started.push(file, args);
        return child;
      },
      (text) => shown.push(text),
    );
    return { child, started, shown, outcome };
  }

  it('shows both streams as they come, and keeps them with the exit code', async () => {
    const { child, started, shown, outcome } = standIn();
    child.stdout.emit('data', 'Get:1 edge\n');
    child.stderr.emit('data', 'slow\n');
    expect(shown).toEqual(['Get:1 edge\n', 'slow\n']);
    child.emit('close', 124);
    expect(await outcome).toEqual({
      status: 124,
      output: 'Get:1 edge\nslow\n',
    });
    expect(started).toEqual(['timeout', ['9', 'apt']]);
  });

  it('reads an end by signal as a killed command', async () => {
    const { child, outcome } = standIn();
    child.emit('close', null);
    expect((await outcome).status).toBe(137);
  });

  it('fails when the command cannot start', async () => {
    const { child, outcome } = standIn();
    child.emit('error', new Error('no timeout here'));
    await expect(outcome).rejects.toThrow('no timeout here');
  });
});

describe('reading the step’s own words (#1250)', () => {
  it('takes the label, tries, limit and pause, then the command', () => {
    expect(planFrom(['Edge', '2', '250', '15', ...PLAN.command])).toEqual(PLAN);
  });

  it.each<[string, readonly string[]]>([
    ['nothing', []],
    ['no command', ['Edge', '2', '250', '15']],
    ['no tries', ['Edge', '0', '250', '15', 'npx']],
    ['a limit that is no number', ['Edge', '2', 'npx', '15', 'npx']],
    [
      'a limit of 0, which timeout reads as none',
      ['Edge', '2', '0', '15', 'npx'],
    ],
    ['a pause below 0', ['Edge', '2', '250', '-1', 'npx']],
  ])('refuses %s', (_label, args) => {
    expect(planFrom(args)).toBeUndefined();
  });
});
