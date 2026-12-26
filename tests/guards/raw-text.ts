import { parse } from 'svelte/compiler';

/** A piece of on-screen text written into a component instead of read from the catalogue. */
export interface RawText {
  readonly line: number;
  readonly text: string;
}

/**
 * Attributes whose value a person reads or hears. Any other static
 * attribute (class, href, aria-hidden, an aria-labelledby id) is a token,
 * not text.
 */
const READ_ATTRIBUTES = new Set([
  'alt',
  'title',
  'placeholder',
  'label',
  'aria-label',
  'aria-description',
  'aria-roledescription',
  'aria-valuetext',
  'aria-placeholder',
]);

const isRead = (name: string): boolean => READ_ATTRIBUTES.has(name);

interface Node {
  readonly type?: unknown;
  readonly start?: unknown;
  readonly [key: string]: unknown;
}

const isNode = (value: unknown): value is Node =>
  typeof value === 'object' && value !== null;

/** The string an expression always yields, when it is a literal: `'x'` or `` `x` ``. */
function literalText(expression: Node): string | undefined {
  if (expression.type === 'Literal' && typeof expression.value === 'string')
    return expression.value;
  if (expression.type !== 'TemplateLiteral') return undefined;
  const { expressions, quasis } = expression;
  if (!Array.isArray(expressions) || expressions.length > 0) return undefined;
  if (!Array.isArray(quasis)) return undefined;
  const [quasi] = quasis as Node[];
  const value = quasi?.value;
  return isNode(value) && typeof value.cooked === 'string'
    ? value.cooked
    : undefined;
}

/** Every raw on-screen text in a Svelte component's markup (#127 AC2). */
export function rawText(source: string): RawText[] {
  const ast = parse(source, { modern: true });
  const lineAt = (offset: number): number =>
    source.slice(0, offset).split('\n').length;
  const found: { start: number; text: string }[] = [];
  const report = (start: number, raw: string): void => {
    const text = raw.trim();
    if (text !== '') found.push({ start: start + raw.indexOf(text), text });
  };

  const visit = (value: unknown, attribute?: string): void => {
    if (Array.isArray(value)) {
      for (const item of value) visit(item, attribute);
      return;
    }
    if (!isNode(value)) return;
    const start = typeof value.start === 'number' ? value.start : 0;
    if (value.type === 'Text') {
      if (attribute === undefined || isRead(attribute))
        report(start, String(value.data));
      return;
    }
    if (value.type === 'ExpressionTag') {
      const expression = value.expression;
      const text = isNode(expression) ? literalText(expression) : undefined;
      if (text !== undefined && (attribute === undefined || isRead(attribute)))
        report(start, text);
      return;
    }
    if (value.type === 'Attribute') {
      visit(value.value, String(value.name));
      return;
    }
    for (const [key, child] of Object.entries(value)) {
      if (key === 'expression' || key === 'metadata') continue;
      visit(child, attribute);
    }
  };
  visit(ast.fragment);
  return found.map(({ start, text }) => ({ line: lineAt(start), text }));
}
