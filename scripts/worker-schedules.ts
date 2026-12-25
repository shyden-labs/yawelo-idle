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

if (import.meta.main) {
  const token = process.env['CLOUDFLARE_API_TOKEN'];
  const account = process.env['CLOUDFLARE_ACCOUNT_ID'];
  if (!token || !account)
    throw new Error(
      'worker-schedules: CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID must be set',
    );
  const workers = process.argv.slice(2);
  if (workers.length === 0)
    throw new Error('worker-schedules: name at least one Worker');
  const problems: string[] = [];
  for (const worker of workers) {
    const response = await fetch(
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
    if (found.length === 0)
      console.log(`worker-schedules: ${worker} runs no cron`);
  }
  for (const problem of problems) console.error(`worker-schedules: ${problem}`);
  if (problems.length > 0) process.exit(1);
}
