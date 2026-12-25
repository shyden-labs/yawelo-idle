/** #1312: stub so the red test compiles; the real code follows its red run. */
export function fastCoreCount(_read: (name: string) => string | undefined): number | undefined {
  return -1;
}

export function readSysctl(
  _name: string,
  _platform: string,
  _run: (file: string, args: readonly string[]) => string,
): string | undefined {
  return '';
}
