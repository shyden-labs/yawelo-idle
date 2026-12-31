/**
 * After a deploy, fails when a Worker runs a cron its config does not declare
 * (#1306). `cf` sends a Worker's crons only when its config lists some, and
 * can never send an empty list (@cloudflare/config's convertTriggers), so a
 * removed `scheduled()` handler's cron goes on firing, as #1188 found on dev.
 * None of our Workers declares a cron, so any schedule is a leftover.
 *
 *   node scripts/worker-schedules.ts <worker name>...
 *
 * Reads CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID, as `cf deploy` does.
 */

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

/** What is wrong with one Worker's schedules answer; empty when nothing is. */
export function scheduleProblems(body: unknown, worker: string): string[] {
  const result =
    isRecord(body) && body['success'] === true ? body['result'] : undefined;
  const schedules = isRecord(result) ? result['schedules'] : undefined;
  if (!Array.isArray(schedules))
    return [
      `${worker}: the schedules could not be read: ${JSON.stringify(body)}`,
    ];
  return schedules.map(
    (schedule: unknown) =>
      `${worker} runs the cron "${String(isRecord(schedule) ? schedule['cron'] : schedule)}", which its config does not declare: remove it in the dashboard or with the API`,
  );
}

/** The part of fetch this check uses, so a test can stand in for it. */
export type FetchSchedules = (
  url: string,
  init: { headers: Record<string, string> },
) => Promise<{ text(): Promise<string> }>;

/** Reads each Worker's schedules: the ones that pass, and every problem. */
export async function checkWorkers(
  workers: readonly string[],
  env: Record<string, string | undefined>,
  fetchSchedules: FetchSchedules,
): Promise<{ passed: string[]; problems: string[] }> {
  const token = env['CLOUDFLARE_API_TOKEN'];
  const account = env['CLOUDFLARE_ACCOUNT_ID'];
  if (!token || !account)
    throw new Error(
      'worker-schedules: CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID must be set',
    );
  if (workers.length === 0)
    throw new Error('worker-schedules: name at least one Worker');
  const passed: string[] = [];
  const problems: string[] = [];
  for (const worker of workers) {
    const response = await fetchSchedules(
      `https://api.cloudflare.com/client/v4/accounts/${account}/workers/scripts/${encodeURIComponent(worker)}/schedules`,
      { headers: { authorization: `Bearer ${token}` } },
    );
    const text = await response.text();
    let body: unknown = text;
    try {
      body = JSON.parse(text);
    } catch {
      // Not JSON: judged as unreadable below.
    }
    const found = scheduleProblems(body, worker);
    problems.push(...found);
    if (found.length === 0) passed.push(`${worker} runs no cron`);
  }
  return { passed, problems };
}

if (import.meta.main) {
  const { passed, problems } = await checkWorkers(
    process.argv.slice(2),
    process.env,
    fetch,
  );
  for (const line of passed) console.log(`worker-schedules: ${line}`);
  for (const problem of problems) console.error(`worker-schedules: ${problem}`);
  if (problems.length > 0) process.exit(1);
}
