import { spawn } from 'node:child_process';

/**
 * Runs one command that downloads something, and tries it again only when the
 * download is what failed (#1250). CI retries nothing else (Shyden,
 * 2026-12-13): each try has a time limit, each failure is named with the
 * download it was on, the tries are a pause apart, and the last one fails.
 *
 *   node scripts/try-download.ts <label> <tries> <limit s> <pause s> <command...>
 */

export interface Plan {
  readonly label: string;
  readonly tries: number;
  readonly limitSeconds: number;
  readonly pauseSeconds: number;
  readonly command: readonly string[];
}

export interface Outcome {
  readonly status: number;
  readonly output: string;
}

export interface Deps {
  /** Runs a command to its end, showing its output as it comes. */
  readonly run: (command: readonly string[]) => Promise<Outcome>;
  readonly pause: (seconds: number) => Promise<void>;
  readonly say: (line: string) => void;
}

/** What `timeout` exits with when it stops a command, or has to kill it. */
const STOPPED: ReadonlySet<number> = new Set([124, 137]);

/** apt's and curl's own words for a download that did not come. */
const NETWORK_ERROR =
  /^.*(?:Failed to fetch|Temporary failure resolving|Could not resolve host|Unable to connect to|Connection (?:timed out|reset|refused|failed)|Operation timed out).*$/m;

/**
 * Whether the download is what failed: a network error in the output, or a
 * stop before apt said the last thing it was fetching had come ("Fetched").
 */
export function downloadFailed({ status, output }: Outcome): boolean {
  if (!STOPPED.has(status)) return NETWORK_ERROR.test(output);
  const fetching = output.lastIndexOf('\nGet:');
  return output.lastIndexOf('\nFetched ') <= fetching;
}

/** What went wrong in one failed try, in one line. */
function failure(
  { label, limitSeconds }: Plan,
  { status, output }: Outcome,
  count: string,
): string {
  if (!STOPPED.has(status)) {
    const error = NETWORK_ERROR.exec(output)?.[0] ?? '';
    return `${label} download failed with exit ${String(status)} (${count}): ${error}`;
  }
  const last = output.split('\n').findLast((line) => line.startsWith('Get:'));
  return `${label} download stalled at ${String(limitSeconds)} s (${count}); its last download was: ${last ?? 'none started'}`;
}

/** Plays the plan out; answers the exit code of the last try. */
export async function tryDownload(plan: Plan, deps: Deps): Promise<number> {
  const { label, tries, limitSeconds, pauseSeconds, command } = plan;
  const limited = [
    'timeout',
    '--kill-after=5',
    String(limitSeconds),
    ...command,
  ];
  for (let n = 1; ; n += 1) {
    const outcome = await deps.run(limited);
    const { status } = outcome;
    if (status === 0) return 0;
    if (!downloadFailed(outcome)) {
      deps.say(
        `::error::${label} install failed with exit ${String(status)}, and not while downloading, so it is not tried again`,
      );
      return status;
    }
    const last = n >= tries;
    const count = `try ${String(n)} of ${String(tries)}`;
    deps.say(
      `::${last ? 'error' : 'warning'}::${failure(plan, outcome, count)}`,
    );
    if (last) return status;
    await deps.pause(pauseSeconds);
  }
}

/** Runs `command`, passing its output on as it comes and keeping a copy. */
function run([file = '', ...args]: readonly string[]): Promise<Outcome> {
  return new Promise((resolve, reject) => {
    const child = spawn(file, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let output = '';
    for (const stream of [child.stdout, child.stderr]) {
      stream.setEncoding('utf8').on('data', (text: string) => {
        output += text;
        process.stdout.write(text);
      });
    }
    child.on('error', reject);
    // No code means a signal ended it, which `timeout` reports as 137.
    child.on('close', (code) => {
      resolve({ status: code ?? 137, output });
    });
  });
}

if (import.meta.main) {
  const [label = '', tries, limit, pause, ...command] = process.argv.slice(2);
  const [triesN, limitSeconds, pauseSeconds] = [tries, limit, pause].map(
    Number,
  ) as [number, number, number];
  if (!(triesN >= 1 && limitSeconds > 0 && pauseSeconds >= 0 && command[0])) {
    console.error(
      'usage: try-download.ts <label> <tries> <limit s> <pause s> <command...>',
    );
    process.exit(2);
  }
  process.exitCode = await tryDownload(
    { label, tries: triesN, limitSeconds, pauseSeconds, command },
    {
      run,
      pause: (seconds) =>
        new Promise((resolve) => setTimeout(resolve, seconds * 1000)),
      say: (line) => {
        console.log(line);
      },
    },
  );
}
