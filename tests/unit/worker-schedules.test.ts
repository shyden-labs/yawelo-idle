import { describe, expect, it } from 'vitest';
import { scheduleProblems } from '../../scripts/worker-schedules.ts';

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
