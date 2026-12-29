import type {
  Reporter,
  TestCase,
  TestResult,
  TestStep,
} from '@playwright/test/reporter';

/**
 * Writes a line as each browser test and each of its own `test.step`s begins
 * (#1484). A hung test is killed by its CI step's one limit (#476), and a
 * killed run writes no report, so these lines are what name it. Playwright's
 * list reporter prints neither off a terminal (its onStepBegin returns when
 * the screen is not a TTY), and CI has none.
 */
export interface StartedReporterOptions {
  /** Where each line goes; the terminal unless a test stands one in. */
  readonly write?: (line: string) => void;
}

function named(test: TestCase): string {
  return test.titlePath().filter(Boolean).join(' › ');
}

export default class StartedReporter implements Reporter {
  readonly #write: (line: string) => void;

  constructor(options: StartedReporterOptions = {}) {
    this.#write =
      options.write ??
      ((line) => {
        process.stdout.write(line);
      });
  }

  onTestBegin(test: TestCase, _result: TestResult): void {
    this.#write(`started: ${named(test)}\n`);
  }

  onStepBegin(test: TestCase, _result: TestResult, step: TestStep): void {
    if (step.category !== 'test.step') return;
    this.#write(
      `started step: ${named(test)} › ${step.titlePath().join(' › ')}\n`,
    );
  }

  printsToStdio(): boolean {
    return true;
  }
}
