import { describe, expect, it } from 'vitest';
import {
  checkWorkers,
  scheduleProblems,
} from '../../scripts/worker-schedules.ts';

/**
 * After a deploy, a Worker runs no cron its config does not declare (#1306):
 * `cf` can add crons but never clears them, so a removed handler's cron would
 * go on firing (#1188).
 */
const answer = (crons: readonly string[]): unknown => ({
  success: true,
  result: { schedules: crons.map((cron) => ({ cron, created_on: 'x' })) },
});

describe('a Worker’s schedules after a deploy', () => {
  it('pass when it has none', () => {
    expect(scheduleProblems(answer([]), 'yawelo-idle-site-dev')).toEqual([]);
  });

  it.each([[['*/10 * * * *']], [['0 3 * * *', '*/10 * * * *']]])(
    'fail naming each undeclared cron: %j',
    (crons) => {
      expect(scheduleProblems(answer(crons), 'yawelo-idle-site-dev')).toEqual(
        crons.map(
          (cron) =>
            `yawelo-idle-site-dev runs the cron "${cron}", which its config does not declare: remove it in the dashboard or with the API`,
        ),
      );
    },
  );

  it.each([
    ['a refusal', { success: false, errors: [{ message: 'no access' }] }],
    ['no schedules list', { success: true, result: {} }],
    ['not JSON', 'Bad gateway'],
  ])('fail on %s, never passing unread', (_, body) => {
    expect(scheduleProblems(body, 'yawelo-idle-door')).toEqual([
      `yawelo-idle-door: the schedules could not be read: ${JSON.stringify(body)}`,
    ]);
  });
});

/** A stand-in for fetch that records each call and answers by Worker name. */
function fakeFetch(answers: Record<string, string>) {
  const calls: { url: string; authorization: string | null }[] = [];
  const fetchSchedules = (
    url: string,
    init: { headers: Record<string, string> },
  ) => {
    calls.push({ url, authorization: init.headers['authorization'] ?? null });
    const worker = decodeURIComponent(
      url.split('/scripts/')[1]?.split('/')[0] ?? '',
    );
    return Promise.resolve({
      text: () => Promise.resolve(answers[worker] ?? ''),
    });
  };
  return { calls, fetchSchedules };
}

const ENV = {
  CLOUDFLARE_API_TOKEN: 'the-token',
  CLOUDFLARE_ACCOUNT_ID: 'acc-1',
};

describe('checking Workers after a deploy', () => {
  it.each([
    ['the token', { CLOUDFLARE_ACCOUNT_ID: 'acc-1' }],
    ['the account', { CLOUDFLARE_API_TOKEN: 'the-token' }],
  ])('refuses to start without %s', async (_, env) => {
    const { calls, fetchSchedules } = fakeFetch({});
    await expect(checkWorkers(['w'], env, fetchSchedules)).rejects.toThrow(
      'worker-schedules: CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID must be set',
    );
    expect(calls).toEqual([]);
  });

  it('refuses to start with no Worker named', async () => {
    const { fetchSchedules } = fakeFetch({});
    await expect(checkWorkers([], ENV, fetchSchedules)).rejects.toThrow(
      'worker-schedules: name at least one Worker',
    );
  });

  it('asks Cloudflare for each Worker’s schedules with the token, and names each that runs no cron', async () => {
    const none = JSON.stringify(answer([]));
    const { calls, fetchSchedules } = fakeFetch({
      'site dev': none,
      door: none,
    });
    await expect(
      checkWorkers(['site dev', 'door'], ENV, fetchSchedules),
    ).resolves.toEqual({
      passed: ['site dev runs no cron', 'door runs no cron'],
      problems: [],
    });
    expect(calls).toEqual([
      {
        url: 'https://api.cloudflare.com/client/v4/accounts/acc-1/workers/scripts/site%20dev/schedules',
        authorization: 'Bearer the-token',
      },
      {
        url: 'https://api.cloudflare.com/client/v4/accounts/acc-1/workers/scripts/door/schedules',
        authorization: 'Bearer the-token',
      },
    ]);
  });

  it('collects every problem across Workers, an answer that is not JSON included', async () => {
    const { fetchSchedules } = fakeFetch({
      site: JSON.stringify(answer(['*/10 * * * *'])),
      door: 'Bad gateway',
      sync: JSON.stringify(answer([])),
    });
    await expect(
      checkWorkers(['site', 'door', 'sync'], ENV, fetchSchedules),
    ).resolves.toEqual({
      passed: ['sync runs no cron'],
      problems: [
        'site runs the cron "*/10 * * * *", which its config does not declare: remove it in the dashboard or with the API',
        'door: the schedules could not be read: "Bad gateway"',
      ],
    });
  });
});
