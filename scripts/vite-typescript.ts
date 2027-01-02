/**
 * Which files Vite strips TypeScript from. Its default takes .ts, .mts and
 * .tsx but not .cts, and the desktop preload is .cts, as a sandboxed preload
 * must be CommonJS (#256). The unit suite imports it, and every suite run
 * under coverage loads it among the files no test reached.
 */
export const TYPESCRIPT_FILES = { include: /\.([mc]?ts|[jt]sx)$/ };
