/**
 * Splits `text` around the one place `phrase` stands in it, so a page can
 * wrap those words in a link (#423). Throws unless the phrase stands there
 * exactly once.
 */
export function splitAround(text: string, phrase: string): [string, string] {
  const at = text.indexOf(phrase);
  if (at === -1 || text.includes(phrase, at + 1))
    throw new Error(`"${phrase}" must stand exactly once in "${text}"`);
  return [text.slice(0, at), text.slice(at + phrase.length)];
}
