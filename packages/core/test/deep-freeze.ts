/**
 * Freezes plain data all the way down, so any write to it throws: tests
 * freeze a state before handing it to the code under test, to prove that
 * code never changes its input. The one copy for core's tests (#1317);
 * `log-laws.ts` keeps its own, which stops at parts already frozen.
 */
export function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null) {
    for (const child of Object.values(value)) deepFreeze(child);
    Object.freeze(value);
  }
  return value;
}
