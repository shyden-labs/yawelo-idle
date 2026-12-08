/**
 * Splits `text` around the one place `phrase` stands in it, so a page can
 * wrap those words in a link (#423). Throws unless the phrase stands there
 * exactly once.
 */
export function splitAround(text: string, phrase: string): [string, string] {
  // TODO(shyden): split the text around the phrase, refusing unless it stands exactly once
  throw new Error(`not written yet: "${phrase}" in "${text}"`);
}
