import { afterEach } from 'vitest';

/**
 * A Svelte warning fails the test that raised it (#1303): warnings are
 * defects, and one printed to the log goes unread. Svelte warns through
 * `console.warn`, its message starting `[svelte] <code>` in development and
 * naming `svelte.dev/e/<code>` otherwise.
 */
export function svelteWarningIn(args: readonly unknown[]): string | undefined {
  const [message] = args;
  if (typeof message !== 'string') return undefined;
  const found =
    /\[svelte\] (\w+)/.exec(message) ?? /svelte\.dev\/e\/(\w+)/.exec(message);
  return found?.[1];
}

const raised: string[] = [];
const warn = console.warn.bind(console);
console.warn = (...args: unknown[]): void => {
  const code = svelteWarningIn(args);
  if (code !== undefined) raised.push(code);
  warn(...args);
};

afterEach(() => {
  if (raised.length === 0) return;
  const codes = raised.splice(0);
  throw new Error(`Svelte warned: ${codes.join(', ')}`);
});
