/**
 * Whether a dev page holds everything its live page shows (#1173, global rule
 * "Dev is never behind live", Shyden 2026-11-29). Dev may add to a live page
 * (the development strip, what is about to ship), never drop from it. What a
 * page shows is its `<main>`: every run of text and every address it links or
 * loads. The build's own hashed files (`/_astro/`, `/_site/`) differ between
 * builds, so they are not compared; a stylesheet is compared by its name
 * before the build's hash (`Holding` in `/_site/Holding.DA1-AM8o.css`), so a
 * page that loads only another stylesheet still shows as unstyled (#1173:
 * dev's roadmap frame, measured 2026-11-30).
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

const stylesheets = (html: string): string[] =>
  [
    ...html.matchAll(/<link\b[^>]*\srel="stylesheet"[^>]*\shref="([^"]+)"/gi),
  ].map((match) =>
    (match[1] ?? '')
      .replace(/^.*\//, '')
      .replace(/\..*$/, '')
      // Astro 7.5 joins the component's scope hash to its name, and it
      // differs between dev's build and live's (VoyageMap-b63f4237).
      .replace(/-[0-9a-f]{8}$/, ''),
  );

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
    ...stylesheets(live)
      .filter((name) => !stylesheets(dev).includes(name))
      .map((name) => `stylesheet: ${name}`),
  ];
};
