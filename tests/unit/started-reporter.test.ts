import { describe, expect, it } from 'vitest';
import type {
  TestCase,
  TestResult,
  TestStep,
} from '@playwright/test/reporter';
import StartedReporter from '../started-reporter';
import { desktopSuite, type Suite } from '../desktop-targets';

/**
 * A browser test that hangs is killed by its CI step's limit (#476), and a
 * killed run writes no report, so the log must already name the test and the
 * step it hung on (#1484). Playwright's list reporter prints neither off a
 * terminal, so this reporter writes a line as each one begins.
 */

const result = {} as TestResult;

function aTest(path: readonly string[]): TestCase {
  return { titlePath: () => [...path] } as unknown as TestCase;
}

function aStep(category: string, path: readonly string[]): TestStep {
  return { category, titlePath: () => [...path] } as unknown as TestStep;
}

function lines(): { written: string[]; reporter: StartedReporter } {
  const written: string[] = [];
  return {
    written,
    reporter: new StartedReporter({ write: (line) => written.push(line) }),
  };
}

const JOURNEY = aTest([
  '',
  'chromium',
  'game.spec.ts',
  'the first-launch screen in light mode',
]);

describe('the started reporter (#1484)', () => {
  it('writes a line naming each test as it begins, project and file included', () => {
    const { written, reporter } = lines();
    reporter.onTestBegin(JOURNEY, result);
    expect(written).toEqual([
      'started: chromium › game.spec.ts › the first-launch screen in light mode\n',
    ]);
  });

  it('writes a line naming each test step as it begins, under its test', () => {
    const { written, reporter } = lines();
    reporter.onStepBegin(
      JOURNEY,
      result,
      aStep('test.step', ['Settings', 'English picked in the dialog']),
    );
    expect(written).toEqual([
      'started step: chromium › game.spec.ts › the first-launch screen in light mode › Settings › English picked in the dialog\n',
    ]);
  });

  it.each([['pw:api'], ['expect'], ['hook'], ['fixture']] as const)(
    'writes nothing for a %s step, only for the test’s own steps',
    (category) => {
      const { written, reporter } = lines();
      reporter.onStepBegin(JOURNEY, result, aStep(category, ['click']));
      expect(written).toEqual([]);
    },
  );

  it('says it prints to the terminal', () => {
    expect(lines().reporter.printsToStdio()).toBe(true);
  });
});

describe('every browser suite runs the started reporter (#1484 AC1)', () => {
  it.each([['engines'], ['web'], ['site'], ['prod-site']] as const)(
    'the %s suite',
    (suite: Suite) => {
      expect(desktopSuite(suite).reporter).toContainEqual([
        './tests/started-reporter.ts',
      ]);
    },
  );
});
