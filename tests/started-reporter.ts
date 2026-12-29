import type {
  Reporter,
  TestCase,
  TestResult,
  TestStep,
} from '@playwright/test/reporter';

export interface StartedReporterOptions {
  readonly write?: (line: string) => void;
}

export default class StartedReporter implements Reporter {
  constructor(_options: StartedReporterOptions = {}) {}

  onTestBegin(_test: TestCase, _result: TestResult): void {}

  onStepBegin(_test: TestCase, _result: TestResult, _step: TestStep): void {}

  printsToStdio(): boolean {
    return false;
  }
}
