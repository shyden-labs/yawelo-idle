import { expect, test } from '@playwright/test';
import { press } from '../press';
import { foreignTo } from './beacon';

/**
 * The private API docs on dev (#589; Shyden, 2026-11-04: "Dev only"), behind
 * the dev door (#1078): Swagger UI, served from the site's own origin, renders the
 * private spec, and "Try it out" calls the real health report and the real
 * webhook on the same origin. The page also lists the translation report's two
 * paths (#855); nothing serves them until #1561 routes them, so none is called
 * here yet (#1562). Real clicks and key presses only (global real-tests rule).
 */
const DOCS = '/api/private/docs';

test('the docs load from the site’s own origin, list every private path, and “Try it out” shows the report’s 200 and the webhook’s 401', async ({
  page,
  hasTouch,
}) => {
  const requested: string[] = [];
  page.on('request', (request) => requested.push(request.url()));
  await page.goto(DOCS);
  await expect(
    page.getByRole('heading', { name: /Yawelo Idle private operations API/ }),
  ).toBeVisible();
  const origin = new URL(page.url()).origin;
  expect.soft(requested.length).toBeGreaterThan(0);
  expect.soft(foreignTo(origin, requested)).toEqual([]);

  await expect
    .soft(page.locator('.opblock-summary-path'))
    .toHaveText([
      '/api/roadmap/health',
      '/hooks/github',
      '/api/report',
      '/api/report/health',
    ]);

  const health = page.locator('#operations-default-getRoadmapHealth');
  await press(health.locator('.opblock-summary-control'), hasTouch);
  await press(health.getByRole('button', { name: 'Try it out' }), hasTouch);
  const report = page.waitForResponse(
    (response) => new URL(response.url()).pathname === '/api/roadmap/health',
  );
  await press(health.getByRole('button', { name: 'Execute' }), hasTouch);
  expect.soft((await report).status()).toBe(200);
  await expect
    .soft(health.locator('.live-responses-table tbody .response-col_status'))
    .toHaveText('200');

  // The webhook answers 401, since no browser holds the secret.
  const webhook = page.locator('#operations-default-postGitHubWebhook');
  await press(webhook.locator('.opblock-summary-control'), hasTouch);
  await press(webhook.getByRole('button', { name: 'Try it out' }), hasTouch);
  const signature = webhook.locator(
    'tr[data-param-name="X-Hub-Signature-256"] input',
  );
  await press(signature, hasTouch);
  await signature.pressSequentially(`sha256=${'0'.repeat(64)}`);
  const refused = page.waitForResponse(
    (response) => new URL(response.url()).pathname === '/hooks/github',
  );
  await press(webhook.getByRole('button', { name: 'Execute' }), hasTouch);
  expect.soft((await refused).status()).toBe(401);
  await expect
    .soft(webhook.locator('.live-responses-table tbody .response-col_status'))
    .toHaveText('401');
});
