import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { loadCourse, shipErrors } from '@yawelo-idle/content';
import {
  decide,
  versionOf,
  type Decided,
  type Decision,
} from '../../tools/review/decide.ts';

/** What Approve, Edit and Reject do to a course file (#108 AC2 to AC4). */
type Json = Record<string, unknown>;
type Pack = Record<string, Json[]>;

const AT = '2026-12-20T03:00:00.000Z';
const FILE = readFileSync(
  'packages/content/test/fixtures/en-id.min.json',
  'utf8',
);

const only = (items: readonly Json[] | undefined): Json => {
  const [first] = items ?? [];
  if (first === undefined) throw new Error('the course has no such item');
  return first;
};
const wordOf = (text: string): Json => only((JSON.parse(text) as Pack).lexicon);

/** The fixture with its word's review block changed. */
const withReview = (change: Json): string => {
  const pack = JSON.parse(FILE) as Pack;
  const word = only(pack.lexicon);
  word.review = { ...(word.review as Json), ...change };
  return JSON.stringify(pack, null, 2);
};

const EVIDENCE: Json = {
  sources: ['kbbi', 'wiktionary'],
  backTranslation: 'house; home',
  labelAudit: 'A noun: the place someone lives.',
};

const on = (
  text: string,
  decision: Pick<Decision, 'action'> & Partial<Decision>,
): Promise<Decided> => {
  const word = wordOf(text);
  return decide(
    text,
    {
      kind: 'lexicon',
      id: String(word.id),
      version: versionOf(word),
      ...decision,
    } as Decision,
    AT,
  );
};

const saved = (result: Decided): string => {
  if (!result.ok) throw new Error(result.message);
  return result.text;
};

/** The word without its review block. */
const ownFields = (text: string): Json =>
  Object.fromEntries(
    Object.entries(wordOf(text)).filter(([key]) => key !== 'review'),
  );

/** The word's own fields as the editor sends them, with `change` made. */
const fields = (change: Json, text = FILE): string => {
  const own = ownFields(text);
  return JSON.stringify({ ...own, ...change });
};

/** The lines of `before` that `after` no longer holds. */
const missing = (before: string, after: string): readonly string[] => {
  const left = new Map<string, number>();
  for (const line of after.split('\n'))
    left.set(line, (left.get(line) ?? 0) + 1);
  return before.split('\n').filter((line) => {
    const count = left.get(line) ?? 0;
    left.set(line, count - 1);
    return count <= 0;
  });
};

describe('approve', () => {
  it.each(['draft', 'rejected', 'claude-checked'])(
    'makes a %s item with its evidence claude-checked, by the operator',
    async (status) => {
      const { review } = wordOf(
        saved(
          await on(withReview({ ...EVIDENCE, status }), { action: 'approve' }),
        ),
      );
      expect(review).toEqual({
        ...EVIDENCE,
        status: 'claude-checked',
        reviewer: 'operator',
        reviewedAt: AT,
        notes: null,
        history: [{ at: AT, by: 'operator', change: 'Approved.' }],
      });
    },
  );

  it('leaves a native-reviewed item native-reviewed, its reviewer kept', async () => {
    const text = withReview({
      status: 'native-reviewed',
      reviewer: 'a-native-speaker',
    });
    const { review } = wordOf(saved(await on(text, { action: 'approve' })));
    expect(review).toMatchObject({
      status: 'native-reviewed',
      reviewer: 'a-native-speaker',
      history: [{ at: AT, by: 'operator', change: 'Approved.' }],
    });
  });

  it('is refused without the evidence, naming what is missing', async () => {
    const result = await on(withReview({ status: 'draft' }), {
      action: 'approve',
    });
    expect(result).toMatchObject({ ok: false, status: 422 });
    expect(result.ok ? '' : result.message).toContain('backTranslation');
  });
});

describe('reject', () => {
  it('sets rejected and records the reason', async () => {
    const { review } = wordOf(
      saved(await on(FILE, { action: 'reject', reason: ' Too formal. ' })),
    );
    expect(review).toMatchObject({
      status: 'rejected',
      reviewer: 'operator',
      reviewedAt: AT,
      history: [{ at: AT, by: 'operator', change: 'Rejected: Too formal.' }],
    });
  });

  it.each(['', '  '])('is refused with the reason %j', async (reason) => {
    expect(await on(FILE, { action: 'reject', reason })).toEqual({
      ok: false,
      status: 422,
      message: 'Say why the item is rejected.',
    });
  });

  it('stops the build shipping the course until it is put right', async () => {
    const loaded = loadCourse(
      JSON.parse(saved(await on(FILE, { action: 'reject', reason: 'Wrong.' }))),
    );
    if (!loaded.ok) throw new Error('the course no longer loads');
    expect(shipErrors(loaded.course)).toHaveLength(1);
  });
});

describe('edit', () => {
  it('writes the change and makes the item a draft, its text checks cleared', async () => {
    const text = withReview({ ...EVIDENCE, status: 'claude-checked' });
    const word = wordOf(
      saved(
        await on(text, {
          action: 'edit',
          item: fields({ translations: ['house'] }, text),
        }),
      ),
    );
    expect(word.translations).toEqual(['house']);
    expect(word.review).toEqual({
      status: 'draft',
      reviewer: null,
      reviewedAt: null,
      notes: null,
      sources: EVIDENCE.sources,
      backTranslation: null,
      labelAudit: null,
      history: [{ at: AT, by: 'operator', change: 'Edited: translations.' }],
    });
  });

  it('keeps the order of the fields, whatever order they came in', async () => {
    const own = ownFields(FILE);
    const item = JSON.stringify(
      Object.fromEntries(
        Object.entries({ ...own, translations: ['house'] }).reverse(),
      ),
    );
    expect(
      Object.keys(wordOf(saved(await on(FILE, { action: 'edit', item })))),
    ).toEqual(Object.keys(wordOf(FILE)));
  });

  it.each([
    ['a field the schema refuses', { translations: 'house' }, 'translations'],
    ['a field that does not exist', { colour: 'red' }, 'colour'],
    ['a review block', { review: {} }, 'review'],
    ['another id', { id: 'other' }, 'id'],
  ])('is refused for %s, naming it', async (_, change, name) => {
    const result = await on(FILE, { action: 'edit', item: fields(change) });
    expect(result).toMatchObject({ ok: false, status: 422 });
    expect(result.ok ? '' : result.message).toContain(name);
  });

  it.each(['{', '[]', 'null', '"rumah"'])(
    'is refused for %s, which is no item',
    async (item) => {
      expect(await on(FILE, { action: 'edit', item })).toEqual({
        ok: false,
        status: 422,
        message: 'The item is not a JSON object.',
      });
    },
  );

  it('is refused when nothing changed', async () => {
    expect(await on(FILE, { action: 'edit', item: fields({}) })).toEqual({
      ok: false,
      status: 422,
      message: 'Nothing was changed.',
    });
  });
});

describe('every decision', () => {
  it('is refused on an item changed since the page was opened', async () => {
    expect(
      await on(FILE, { action: 'approve', version: versionOf({}) }),
    ).toEqual({
      ok: false,
      status: 409,
      message: 'The item changed since this page was opened. Open it again.',
    });
  });

  it('is refused on an item the course does not have', async () => {
    expect(await on(FILE, { action: 'approve', id: 'nowhere' })).toEqual({
      ok: false,
      status: 404,
      message: 'The course has no such item.',
    });
  });
});

describe.each(['en-id', 'id-en'])('the %s course file', (name) => {
  let before = '';
  beforeAll(() => {
    before = readFileSync(`packages/content/courses/${name}.json`, 'utf8');
  });

  it("changes by the rejected item's review lines alone", async () => {
    const after = saved(
      await on(before, { action: 'reject', reason: 'Wrong.' }),
    );
    // One history entry more, and at most four lines of the file replaced.
    expect(after.split('\n').length - before.split('\n').length).toBe(5);
    expect(missing(before, after).length).toBeLessThanOrEqual(4);
  });
});
