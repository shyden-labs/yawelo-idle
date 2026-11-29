/**
 * Whether a dev page holds everything its live page shows (#1173, global rule
 * "Dev is never behind live", Shyden 2026-11-29). Dev may add to a live page
 * (the development strip, what is about to ship), never drop from it. What a
 * page shows is its `<main>`: every run of text and every address it links or
 * loads. The build's own hashed files (`/_astro/`, `/_site/`) differ between
 * builds, so they are not compared; a stylesheet is compared by being there.
 */
const mainOf = (html: string): string =>
  /<main\b[^>]*>([\s\S]*)<\/main>/i.exec(html)?.[1] ?? '';

const texts = (html: string): string[] =>
  html
    .split(/<[^>]*>/)
    .map((run) => run.replaceAll(/\s+/g, ' ').trim())
    .filter((run) => run !== '');

const addresses = (html: string): string[] =>
  [...html.matchAll(/\s(?:href|src|poster)="([^"]+)"/g)]
    .map(([, address]) => address ?? '')
    .filter((address) => !/^\/_(?:astro|site)\//.test(address));

const hasStylesheet = (html: string): boolean =>
  /<link\b[^>]*\srel="stylesheet"/i.test(html);

export const missingFromDev = (live: string, dev: string): string[] => {
  const liveMain = mainOf(live);
  const devMain = mainOf(dev);
  const devTexts = new Set(texts(devMain));
  const devAddresses = new Set(addresses(devMain));
  return [
    ...texts(liveMain)
      .filter((text) => !devTexts.has(text))
      .map((text) => `text: ${text}`),
    ...addresses(liveMain)
      .filter((address) => !devAddresses.has(address))
      .map((address) => `address: ${address}`),
    ...(hasStylesheet(live) && !hasStylesheet(dev) ? ['a stylesheet'] : []),
  ];
};
