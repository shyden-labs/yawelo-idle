/**
 * What a decision does to a course file (#108; spec §5.4, D18). It is pure:
 * text in, text out. The course's own loader judges the result, so a decision
 * that would break the course, or claim a check without its evidence, is
 * refused with the field named.
 */
import { createHash } from 'node:crypto';
import { format } from 'prettier';
import {
  loadCourse,
  type CONTENT_KINDS,
  type Review,
} from '@yawelo-idle/content';

/** One item, as the page showed it: its kind, its id and its version. */
interface Target {
  readonly kind: (typeof CONTENT_KINDS)[number];
  readonly id: string;
  readonly version: string;
}

/** What the owner decided about one item. */
export type Decision = Target &
  (
    | { readonly action: 'approve' }
    | { readonly action: 'reject'; readonly reason: string }
    | { readonly action: 'edit'; readonly item: string }
  );

/** The course file after a decision, or why it was refused. */
export type Decided =
  | { readonly ok: true; readonly text: string }
  | { readonly ok: false; readonly status: number; readonly message: string };

type Json = Readonly<Record<string, unknown>>;
type Item = Json & { readonly review: Review };

/** What a decision changes: some fields, the review, and its history line. */
interface Change {
  readonly fields?: Json;
  readonly review: Partial<Review>;
  readonly change: string;
}

const refuse = (status: number, message: string): Decided => ({
  ok: false,
  status,
  message,
});

const same = (one: unknown, other: unknown): boolean =>
  JSON.stringify(one) === JSON.stringify(other);

/** A short mark of an item's content, to notice a change under an open page. */
export function versionOf(item: unknown): string {
  return createHash('sha256')
    .update(JSON.stringify(item))
    .digest('hex')
    .slice(0, 16);
}

const objectIn = (text: string): Json | undefined => {
  try {
    const value = JSON.parse(text) as unknown;
    return typeof value === 'object' && value !== null && !Array.isArray(value)
      ? (value as Json)
      : undefined;
  } catch {
    return undefined;
  }
};

/** The edit's changes, or why it is refused. */
const edit = (was: Item, text: string): Change | string => {
  const item = objectIn(text);
  if (item === undefined) return 'The item is not a JSON object.';
  if ('review' in item) return 'The review block cannot be edited here.';
  if (item['id'] !== was['id']) return 'An item keeps its id.';
  const keys = [...new Set([...Object.keys(was), ...Object.keys(item)])];
  const changed = keys.filter(
    (key) => key !== 'review' && !same(was[key], item[key]),
  );
  if (changed.length === 0) return 'Nothing was changed.';
  return {
    // The file's own order first, then any field the edit adds.
    fields: Object.fromEntries(
      keys
        .filter((key) => key === 'review' || key in item)
        .map((key) => [key, item[key]]),
    ),
    // The text its checks judged has changed: a draft until it is rechecked.
    review: {
      status: 'draft',
      reviewer: null,
      reviewedAt: null,
      backTranslation: null,
      labelAudit: null,
    },
    change: `Edited: ${changed.join(', ')}.`,
  };
};

const changeOf = (
  item: Item,
  decision: Decision,
  at: string,
): Change | string => {
  switch (decision.action) {
    case 'approve':
      // The tool never claims a native review, and never takes one away.
      return {
        review:
          item.review.status === 'native-reviewed'
            ? {}
            : {
                status: 'claude-checked',
                reviewer: 'operator',
                reviewedAt: at,
              },
        change: 'Approved.',
      };
    case 'reject': {
      const reason = decision.reason.trim();
      return reason === ''
        ? 'Say why the item is rejected.'
        : {
            review: {
              status: 'rejected',
              reviewer: 'operator',
              reviewedAt: at,
            },
            change: `Rejected: ${reason}`,
          };
    }
    case 'edit':
      return edit(item, decision.item);
  }
};

/** The course file `text` with the decision made at `at`. */
export async function decide(
  text: string,
  decision: Decision,
  at: string,
): Promise<Decided> {
  const course = JSON.parse(text) as Record<string, Item[]>;
  const items = course[decision.kind] ?? [];
  const index = items.findIndex((item) => item['id'] === decision.id);
  const item = items[index];
  if (item === undefined) return refuse(404, 'The course has no such item.');
  if (versionOf(item) !== decision.version)
    return refuse(
      409,
      'The item changed since this page was opened. Open it again.',
    );
  const made = changeOf(item, decision, at);
  if (typeof made === 'string') return refuse(422, made);
  const review = {
    ...item.review,
    ...made.review,
    history: [
      ...item.review.history,
      { at, by: 'operator', change: made.change },
    ],
  };
  // `review` keeps its place among the fields, so few lines change.
  items[index] = { ...(made.fields ?? item), review };
  const loaded = loadCourse(course);
  if (!loaded.ok)
    return refuse(422, loaded.errors.map(({ message }) => message).join(' '));
  return {
    ok: true,
    text: await format(JSON.stringify(course, null, 2), { parser: 'json' }),
  };
}
