/**
 * A course pack, loaded and validated (#101; spec §5.1, §5.2). The build
 * refuses a malformed pack here, so the engine never meets bad data.
 *
 * The pack is the spec's flat shape. Lexicon items carry exactly #101 AC2's
 * fields, and the kinds core plays carry what its `CourseData` reads (#462).
 * Story lines carry the first-30-minutes step they tell (#115). Every object
 * is strict (AC4), so a typo
 * such as `translation` is refused rather than ignored.
 */
import { z } from 'zod';
import { CEFR_LEVELS } from '@yawelo-idle/core';
import { resolveReferences } from './project.ts';
import {
  coarseCautions,
  everydayForms,
  slangOnly,
  type Judged,
} from './registers.ts';

// The game page's Content-Security-Policy allows no eval. Zod's jitless mode
// skips its `new Function` probe, which Firefox reports as a blocked eval
// even though Zod catches it (Zod's documented setting for strict CSPs).
z.config({ jitless: true });

const LANGUAGES = ['en', 'id'] as const;
const REVIEW_STATUSES = [
  'draft',
  'claude-checked',
  'native-reviewed',
  'rejected',
] as const;

/** Holds at least one character that is not whitespace. */
const VISIBLE = /\S/;

/** A string holding at least one character that is not whitespace. */
const visible = z.string().regex(VISIBLE, { error: 'is empty' });

/**
 * An id, or a reference to one: never a key that names an object's
 * prototype (#1394; OWASP's prototype-pollution guidance). A game state is
 * keyed by these ids, and a save loaded with such a key would lose it
 * (`__proto__`) or read the prototype's member (`constructor`).
 */
const contentId = z
  .string()
  .refine(
    (value) => !['__proto__', 'constructor', 'prototype'].includes(value),
    { error: 'may not be __proto__, constructor or prototype' },
  );

/**
 * Who changed an item (#51 AC3): Claude, the operator, or the player report
 * a correction came from, by that report's id.
 */
const historyBy = z.union(
  [z.enum(['claude', 'operator']), z.string().regex(/^player-report:\S+$/)],
  { error: 'must be claude, operator or player-report:<id>' },
);

/** One change to an item: when (UTC), by whom, and what changed. */
const historyEntry = z.strictObject({
  at: z.iso.datetime(),
  by: historyBy,
  change: visible,
});

/**
 * Spec §5.2's review block. Every key is required, so a draft writes `null`
 * or `[]` rather than leaving a key out, and an omission or a typo is an
 * error. A `claude-checked` block's evidence (#51 AC2) is checked on the
 * item, which knows the text a label audit depends on.
 */
const review = z.strictObject({
  status: z.enum(REVIEW_STATUSES),
  reviewer: z.string().min(1).nullable(),
  reviewedAt: z.iso.datetime({ offset: true }).nullable(),
  notes: z.string().nullable(),
  sources: z.array(visible),
  backTranslation: z.string().nullable(),
  labelAudit: z.string().nullable(),
  history: z.array(historyEntry),
});

/** The review block, shared with the UI catalogue (#104 AC6). */
export const reviewSchema = review;
export type Review = z.output<typeof review>;

/** Text this short needs a label audit: a bare label gives no context. */
const LABEL_AUDIT_MAX_WORDS = 3;

const wordCount = (text: string): number =>
  text.split(/\s+/).filter((word) => word !== '').length;

const isVisible = (text: string | null): boolean =>
  text !== null && VISIBLE.test(text);

/**
 * The evidence a `claude-checked` block is missing (#51 AC2, spec D18): two
 * distinct sources, a back-translation, and a label audit when the text is
 * three words or fewer. Each entry is the field and why. `text` is null for a
 * kind whose text a later story adds, which no label audit can judge yet.
 */
export function missingEvidence(
  block: Review,
  text: string | null,
): readonly (readonly [field: string, message: string])[] {
  if (block.status !== 'claude-checked') return [];
  const missing: (readonly [string, string])[] = [];
  if (new Set(block.sources).size < 2)
    missing.push(['sources', 'needs at least two distinct source ids']);
  if (!isVisible(block.backTranslation))
    missing.push(['backTranslation', 'is required on a claude-checked item']);
  if (
    text !== null &&
    wordCount(text) <= LABEL_AUDIT_MAX_WORDS &&
    !isVisible(block.labelAudit)
  )
    missing.push([
      'labelAudit',
      `is required on a claude-checked item of ${String(LABEL_AUDIT_MAX_WORDS)} words or fewer`,
    ]);
  return missing;
}

/**
 * What every content item records: its source and licence (#102 AC3), and its
 * review block (#922 AC2; spec §5.2).
 */
const provenance = { source: z.string(), licence: z.string(), review };

/** The tags an item pays on: at least one, none twice. */
const tags = z
  .array(contentId)
  .min(1)
  .refine((each) => new Set(each).size === each.length, {
    error: 'a tag appears twice',
  });

/** How formal a sense is (#380, spec D19). */
export const REGISTERS = [
  'formal',
  'neutral',
  'informal',
  'slang',
  'regional',
] as const;

const register = z.enum(REGISTERS);

/** A form's register, and the place it is said when that is `regional`. */
const spoken = { register, region: visible.exactOptional() };

/** A regional form names its region, and no other form does. */
const namesItsRegion = (form: {
  readonly register: string;
  readonly region?: string;
}): boolean => (form.register === 'regional') === (form.region !== undefined);

const REGION_RULE = {
  path: ['region'],
  error: 'is required on a regional register, and allowed on no other',
};

/** Another form of the same sense, such as `nggak` beside `tidak`. */
const variant = z
  .strictObject({ target: visible, ...spoken })
  .refine(namesItsRegion, REGION_RULE);

const lexiconItem = z
  .strictObject({
    id: contentId,
    target: z.string(),
    ...spoken,
    variants: z.array(variant).exactOptional(),
    // Warns of a rude second sense, without showing it.
    caution: visible.exactOptional(),
    translations: z.array(z.string()).min(1),
    pos: z.string(),
    tags,
    // The grammar root it derives from, when a grammar node can attach to it.
    root: contentId.exactOptional(),
    example: z.strictObject({
      target: z.string(),
      translation: z.string(),
      register,
    }),
    cefr: z.enum(CEFR_LEVELS),
    // Required for an `en` target; checked on the course, which knows it.
    pronunciation: z
      .string()
      .regex(VISIBLE, { error: 'is whitespace only' })
      .optional(),
    // Spoken audio is a later update (spec D5); the slot exists and is unused.
    audio: z.string().optional(),
    ...provenance,
  })
  .refine(namesItsRegion, REGION_RULE);

/**
 * A region: its country, an ISO 3166-1 alpha-2 code in lower case such as `id`
 * or `gb` (#1375 AC1), and the ids of the motifs its art draws (#110 AC4).
 */
const region = z.strictObject({
  id: contentId,
  country: z.string().regex(/^[a-z]{2}$/, {
    error: 'is not an ISO 3166-1 alpha-2 code in lower case',
  }),
  motifs: z.array(contentId),
});

/** A design token's name, such as `gold`: the CSS property without its dashes. */
const tokenName = z
  .string()
  .regex(/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/, { error: 'is not a token name' });

/** A pattern the game draws, and why it may (#110; spec §7). */
const motif = z.strictObject({
  id: contentId,
  name: visible,
  tradition: visible,
  region: contentId,
  // Colours are named, never written, so the theme decides them (#125).
  /** The ground, line and accent the generator paints with (#126). */
  palette: z.array(tokenName).length(3),
  // Which drawing function makes it (#126).
  generator: visible,
  // Why it is a publicly shared decorative tradition.
  sourceNote: visible,
  ...provenance,
});

/** A permanent production bonus, as a share of output: 0.05 is 5%. */
const bonus = z.number().positive();

const oneLine = visible.regex(/^[^\r\n]*$/, {
  error: 'is more than one line',
});

/**
 * The first 30 minutes' steps, in the order they unfold (spec §4.1; #115
 * AC1). The first Journey and the Culture tab are one step there but two
 * moments in play, the trip starting and the player coming back with a card,
 * so each has its own line (Shyden approved the eight lines, 2026-12-26).
 * Each destination's arrival line is its `beat` (#111 AC4).
 */
export const OPENING_STEPS = [
  'first-phrase',
  'first-encounter',
  'first-word',
  'review-appears',
  'upgrades-appear',
  'first-journey',
  'culture-appears',
  'set-sail-preview',
] as const;

/**
 * One line of story, in the course's source language (#115 AC2). Its mirror
 * for the other UI language is a UI string, in packages/ui/src/i18n/story.ts.
 */
const storyLine = z.strictObject({
  id: contentId,
  step: z.enum(OPENING_STEPS),
  text: oneLine,
  ...provenance,
});

/** The layer currencies a course names (#1368): the homecoming's, for now. */
export const LAYER_CURRENCIES = ['souvenirs'] as const;

/**
 * A layer currency's name in the course's source language (#1368 AC5;
 * layered prestige §3.2), through the review gates like every other name.
 */
const currency = z.strictObject({
  id: z.enum(LAYER_CURRENCIES),
  name: oneLine,
  ...provenance,
});

/** What a lottery pull or a full set of shards gives (#1515; layered prestige §4.3). */
export const PRIZE_KINDS = [
  'cosmetic',
  'title',
  'badge',
  'collectible',
  'boost',
] as const;

/** How rare a prize is: 5, 10 or 20 shards unlock it (layered prestige §5, §7). */
export const PRIZE_RARITIES = ['common', 'rare', 'super-rare'] as const;

/**
 * One prize, named as the course names its places (#1515 AC1). A collectible
 * is a page of the story book and names its chapter, a region (AC6; layered
 * prestige §6); no other kind has one. A boost's size is `balance.ts`'s, not
 * the item's. Supporter-pack cosmetics are never here (AC3): the object is
 * strict, so a `supporter` key is refused.
 */
const prize = z
  .strictObject({
    id: contentId,
    kind: z.enum(PRIZE_KINDS),
    rarity: z.enum(PRIZE_RARITIES),
    chapter: contentId.optional(),
    name: oneLine,
    ...provenance,
  })
  .superRefine(({ kind, chapter }, context) => {
    if ((kind === 'collectible') !== (chapter !== undefined))
      context.addIssue({
        code: 'custom',
        path: ['chapter'],
        message:
          kind === 'collectible'
            ? 'is required on a collectible'
            : `is only for a collectible, not a ${kind}`,
      });
  });

/**
 * The kinds core plays (#462). Each names the region it belongs to; `lexicon`,
 * `phrasePack` and `derived` list lexicon ids, and `setId` a card set's.
 * Other names follow core's `CourseData`.
 */
const destination = z.strictObject({
  id: contentId,
  name: visible,
  // The line the player reads on arriving (#111 AC4).
  beat: oneLine,
  region: contentId,
  // Picked up in this order.
  lexicon: z.array(contentId),
  ...provenance,
});

const encounter = z.strictObject({
  id: contentId,
  name: visible,
  region: contentId,
  tags,
  // Its rung on the balance table's price and output ladder (#35).
  tier: z.literal([1, 2, 3, 4, 5, 6]),
  ...provenance,
});

const cardSet = z.strictObject({ id: contentId, region: contentId, bonus });

const festivalWindow = z
  .strictObject({ startWallMs: z.int(), endWallMs: z.int() })
  .refine(({ startWallMs, endWallMs }) => endWallMs > startWallMs, {
    path: ['endWallMs'],
    error: 'is not after startWallMs',
  });

/** What a culture card tells of (#114; spec §4.2). */
export const CARD_KINDS = [
  'festival',
  'food',
  'custom',
  'place',
  'motif',
] as const;

/**
 * Where a Journey can draw a card (#1375 AC1; layered prestige design §10):
 * anywhere in its region's country, in its region, or in one town, a
 * destination of its region.
 */
const cardScope = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('country') }),
  z.strictObject({ kind: z.literal('region') }),
  z.strictObject({ kind: z.literal('town'), town: contentId }),
]);

const cultureCard = z.strictObject({
  id: contentId,
  name: visible,
  scope: cardScope,
  kind: z.enum(CARD_KINDS),
  // What the player learns, in the language they already speak.
  fact: oneLine,
  // Why the card is fair to the people it tells of (#114 AC3, AC4).
  sensitivity: visible,
  region: contentId,
  setId: contentId,
  tags,
  bonus,
  phrasePack: z.array(contentId),
  festival: z
    .strictObject({ windows: z.array(festivalWindow).min(1) })
    .exactOptional(),
  ...provenance,
});

const grammarNode = z.strictObject({
  id: contentId,
  region: contentId,
  roots: z.array(contentId).min(1),
  derived: z.array(contentId),
  ...provenance,
});

/**
 * The text an item shows a player, which the label audit judges: a word's
 * target, the name of a destination, an Encounter, a card, a motif or a
 * currency, or a
 * story line's text; null for a grammar node or a card set, which show none.
 */
const labelOf = (item: {
  readonly id: string;
  readonly target?: string;
  readonly name?: string;
  readonly text?: string;
}): string | null => item.target ?? item.name ?? item.text ?? null;

export const courseSchema = z
  .strictObject({
    id: contentId,
    sourceLang: z.enum(LANGUAGES),
    targetLang: z.enum(LANGUAGES),
    regions: z.array(region),
    destinations: z.array(destination),
    encounters: z.array(encounter),
    lexicon: z.array(lexiconItem),
    grammarNodes: z.array(grammarNode),
    cardSets: z.array(cardSet),
    cultureCards: z.array(cultureCard),
    motifs: z.array(motif),
    story: z.array(storyLine),
    currencies: z.array(currency),
    prizes: z.array(prize),
  })
  .superRefine((course, context) => {
    if (course.sourceLang === course.targetLang)
      context.addIssue({
        code: 'custom',
        path: ['targetLang'],
        message: `is the same as sourceLang (${course.sourceLang})`,
      });
    for (const kind of CONTENT_KINDS)
      course[kind].forEach((item, index) => {
        for (const [field, message] of missingEvidence(
          item.review,
          labelOf(item),
        ))
          context.addIssue({
            code: 'custom',
            path: [kind, index, 'review', field],
            message,
          });
      });
    const regions = new Set(course.regions.map(({ id }) => id));
    course.prizes.forEach(({ chapter }, index) => {
      if (chapter !== undefined && !regions.has(chapter))
        context.addIssue({
          code: 'custom',
          path: ['prizes', index, 'chapter'],
          message: `names no region of this course (${chapter})`,
        });
    });
    if (course.targetLang !== 'en') return;
    course.lexicon.forEach((item, index) => {
      if (item.pronunciation === undefined)
        context.addIssue({
          code: 'custom',
          path: ['lexicon', index, 'pronunciation'],
          message: 'is required when the target language is en',
        });
    });
  });

export type CoursePack = z.output<typeof courseSchema>;
export type LexiconEntry = CoursePack['lexicon'][number];

/** The statuses every build ships (spec D18, §5.5); the rest are refused. */
const SHIPPED: ReadonlySet<Review['status']> = new Set([
  'claude-checked',
  'native-reviewed',
]);

/** The kinds holding content: each item has a source, a licence and a review. */
export const CONTENT_KINDS = [
  'destinations',
  'encounters',
  'lexicon',
  'grammarNodes',
  'cultureCards',
  'motifs',
  'story',
  'currencies',
  'prizes',
] as const;

/**
 * Why a loaded course may not ship (#51 AC4, #922 AC2): every `draft` or
 * `rejected` item of every content kind, named. Empty means every item ships.
 * The review tool loads drafts, so this is a separate gate from `loadCourse`.
 */
export function shipErrors(course: CoursePack): readonly LoadError[] {
  return CONTENT_KINDS.flatMap((kind) =>
    course[kind]
      .filter((item) => !SHIPPED.has(item.review.status))
      .map((item) => ({
        kind,
        item: item.id,
        field: 'review.status',
        message: `${kind} ${item.id}: review.status is ${item.review.status}, which never ships`,
      })),
  );
}

/**
 * Whether the course must carry the disclosure line (#51 AC5): true while
 * any item that ships is below `native-reviewed`. Derived from the content
 * and never stored, so the line goes by itself once a course is reviewed.
 */
export function needsDisclosure(course: CoursePack): boolean {
  return CONTENT_KINDS.some((kind) =>
    course[kind].some(
      (item) =>
        SHIPPED.has(item.review.status) &&
        item.review.status !== 'native-reviewed',
    ),
  );
}

/** One reason a pack was refused, naming the item and the field. */
export interface LoadError {
  /** The pack's array the item sits in (`lexicon`), or `course`. */
  readonly kind: string;
  /** The item's `id`, `#<index>` when it has none, or `course`. */
  readonly item: string;
  /** The dotted path inside the item (`example.target`), or the course field. */
  readonly field: string;
  readonly message: string;
}

export type LoadResult =
  | { readonly ok: true; readonly course: CoursePack }
  | { readonly ok: false; readonly errors: readonly LoadError[] };

export function loadCourse(json: unknown): LoadResult {
  const parsed = courseSchema.safeParse(json);
  if (parsed.success) return { ok: true, course: parsed.data };
  return {
    ok: false,
    errors: parsed.error.issues.flatMap((issue) => errorsOf(json, issue)),
  };
}

/** The item at `kind[index]` names itself by its `id`, read from the input. */
function itemName(json: unknown, kind: string, index: number): string {
  const items = isRecord(json) ? json[kind] : undefined;
  const item: unknown = Array.isArray(items) ? items[index] : undefined;
  return isRecord(item) && typeof item.id === 'string' && VISIBLE.test(item.id)
    ? item.id
    : `#${String(index)}`;
}

/** Which item of the pack a path sits in, and the path inside that item. */
function located(
  json: unknown,
  path: readonly PropertyKey[],
): { kind: string; item: string; within: readonly PropertyKey[] } {
  const [head, index, ...rest] = path;
  if (typeof head === 'string' && typeof index === 'number')
    return { kind: head, item: itemName(json, head, index), within: rest };
  return { kind: 'course', item: 'course', within: path };
}

function errorsOf(json: unknown, issue: z.core.$ZodIssue): LoadError[] {
  const { kind, item, within: path } = located(json, issue.path);
  const within = path.map(String);
  // An unknown key is reported at the object holding it, naming the keys.
  const fields =
    issue.code === 'unrecognized_keys'
      ? issue.keys.map((key) => [...within, key].join('.'))
      : [within.join('.')];
  return fields.map((field) => ({
    kind,
    item,
    field,
    message: `${kind} ${item}: ${field || '(the pack)'} ${issue.message}`,
  }));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** One structural check's verdict: what it judged, and what it refused. */
export interface StructureCheck {
  readonly name: string;
  readonly judged: number;
  readonly errors: readonly LoadError[];
  readonly message: string;
}

const verdict = (
  name: string,
  judged: number,
  errors: readonly LoadError[],
): StructureCheck => ({
  name,
  judged,
  errors,
  message: `${name}: ${String(judged)} judged, ${String(errors.length)} refused`,
});

/** Every lexicon `id` is unique within a course (#103 AC1). */
function uniqueIds(course: CoursePack): StructureCheck {
  const byId = new Map<string, string[]>();
  course.lexicon.forEach((item, index) => {
    const named = `#${String(index)} (${item.target})`;
    byId.set(item.id, [...(byId.get(item.id) ?? []), named]);
  });
  const errors = [...byId]
    .filter(([, items]) => items.length > 1)
    .map(([id, items]) => ({
      kind: 'lexicon',
      item: id,
      field: 'id',
      message: `lexicon ${id}: id is shared by ${items.join(' and ')}`,
    }));
  return verdict('unique lexicon ids', course.lexicon.length, errors);
}

/** Every string leaf under `value`, with the path that reaches it. */
function stringLeaves(
  value: unknown,
  path: readonly (string | number)[] = [],
): readonly (readonly [readonly (string | number)[], string])[] {
  if (typeof value === 'string') return [[path, value]];
  if (Array.isArray(value))
    return value.flatMap((each, index) => stringLeaves(each, [...path, index]));
  if (isRecord(value))
    return Object.entries(value).flatMap(([key, each]) =>
      stringLeaves(each, [...path, key]),
    );
  return [];
}

/** No empty or whitespace-only string anywhere in a pack (#103 AC2). */
function noEmptyStrings(course: CoursePack): StructureCheck {
  const leaves = stringLeaves(course);
  const errors = leaves
    .filter(([, text]) => !VISIBLE.test(text))
    .map(([path]) => {
      const { kind, item, within } = located(course, path);
      const field = within.map(String).join('.');
      return {
        kind,
        item,
        field,
        message: `${kind} ${item}: ${field} is empty or whitespace only`,
      };
    });
  return verdict('no empty strings', leaves.length, errors);
}

/** Every tag on an Encounter is carried by a word, or it pays on nothing (#922 AC1). */
function encounterTags(course: CoursePack): StructureCheck {
  const carried = new Set(course.lexicon.flatMap((item) => item.tags));
  const used = course.encounters.flatMap(({ id, tags: on }) =>
    on.map((tag) => ({ id, tag })),
  );
  const errors = used
    .filter(({ tag }) => !carried.has(tag))
    .map(({ id, tag }) => ({
      kind: 'encounters',
      item: id,
      field: 'tags',
      message: `encounters ${id}: no word carries the tag ${tag}`,
    }));
  return verdict('Encounter tags', used.length, errors);
}

/**
 * Designs held sacred, secret or restricted by the people they belong to,
 * which the game never draws (#110 AC2; spec §7). Each is matched from the
 * start of a word, so `dot paint` refuses dot painting and dot-painted. The
 * general words refuse a design described as restricted, whatever its name.
 */
const RESTRICTED_DESIGNS = [
  // Aboriginal Australia: dot painting, and sacred figures and objects.
  'aboriginal',
  'dot paint',
  'dreaming',
  'wandjina',
  'tjurunga',
  'churinga',
  // Māori tattoo, which records a person's own ancestry.
  'ta moko',
  // Navajo healing images, under both spellings.
  'sand paint',
  'sandpaint',
  // A songket motif the Minangkabau hold sacred.
  'pucuk rebung',
  'sacred',
  'ceremonial',
] as const;

/** Lower case, no accents, and one space for anything but letters and digits. */
const plainWords = (text: string): string =>
  text
    .normalize('NFD')
    .replaceAll(/\p{M}/gu, '')
    .toLowerCase()
    .replaceAll(/[^\p{L}\p{N}]+/gu, ' ');

/** No motif's name or tradition is a restricted design (#110 AC2). */
function restrictedDesigns(course: CoursePack): StructureCheck {
  const errors = course.motifs.flatMap((item) =>
    (['name', 'tradition'] as const).flatMap((field) => {
      const words = ` ${plainWords(item[field])}`;
      const term = RESTRICTED_DESIGNS.find((each) =>
        words.includes(` ${each}`),
      );
      if (term === undefined) return [];
      return [
        {
          kind: 'motifs',
          item: item.id,
          field,
          message: `motifs ${item.id}: ${field} is a restricted design (${term}): ${item[field]}`,
        },
      ];
    }),
  );
  return verdict('restricted designs', course.motifs.length, errors);
}

/** Every id one item uses for another resolves (#922 AC3). */
function references(course: CoursePack): StructureCheck {
  const { judged, errors } = resolveReferences(course);
  return verdict('references', judged, errors);
}

/** A register guard's findings (#380) as a verdict. */
const judgedBy = (name: string, { judged, errors }: Judged): StructureCheck =>
  verdict(name, judged, errors);

/**
 * The structural mistakes that must never ship (#103, #110, #922; spec §5.5). Each check
 * says how many units it judged, so one that read nothing cannot pass for a
 * clean result. Separate from `loadCourse`, which the review tool uses on
 * drafts, and for the build to run alongside `shipErrors` (#106).
 */
export function structureChecks(course: CoursePack): readonly StructureCheck[] {
  return [
    uniqueIds(course),
    noEmptyStrings(course),
    encounterTags(course),
    references(course),
    restrictedDesigns(course),
    judgedBy('cautions on coarse words', coarseCautions(course)),
    judgedBy('everyday informal forms', everydayForms(course)),
    judgedBy('slang in region 1', slangOnly(course)),
  ];
}

/**
 * The content licence allow-list (#102 AC1; spec §5.3, D17): adapted CC BY-SA
 * material stays CC BY-SA, and original work is CC BY-NC-SA. Nothing else
 * ships, however close its spelling.
 */
export const LICENCES = ['CC-BY-SA-4.0', 'CC-BY-NC-SA-4.0'] as const;
export type Licence = (typeof LICENCES)[number];

/** The ShareAlike licence an item from a BY-SA source must keep. */
const SHARE_ALIKE: Licence = 'CC-BY-SA-4.0';

/**
 * Every source an item may cite (#102 AC4), by the id before the first
 * colon of its `source` (`wiktionary:rumah` cites `wiktionary`).
 */
export const SOURCES: Readonly<
  Record<string, { readonly licence: Licence; readonly url: string }>
> = {
  // Wiktionary's text is CC BY-SA 4.0 (Wikimedia Terms of Use from 2023-06-07).
  wiktionary: { licence: 'CC-BY-SA-4.0', url: 'https://en.wiktionary.org/' },
  // Written by Shyden Labs for the game (LICENSE-CONTENT.md).
  original: {
    licence: 'CC-BY-NC-SA-4.0',
    url: 'https://github.com/shyden-labs/yawelo-idle',
  },
};

/** An item the licence guard judges: its id, its source and its licence. */
export interface Licensed {
  readonly id: string;
  readonly source: string;
  readonly licence: string;
}

const isLicence = (licence: string): licence is Licence =>
  (LICENCES as readonly string[]).includes(licence);

/** Why one item's licence may not ship, if it may not. */
function licenceErrors(kind: string, item: Licensed): LoadError[] {
  const error = (field: string, why: string): LoadError => ({
    kind,
    item: item.id,
    field,
    message: `${kind} ${item.id}: ${why}`,
  });
  const errors: LoadError[] = [];
  if (!isLicence(item.licence))
    errors.push(
      error(
        'licence',
        `licence "${item.licence}" is not ${LICENCES.join(' or ')}`,
      ),
    );
  const [sourceId = ''] = item.source.split(':');
  const source = Object.hasOwn(SOURCES, sourceId)
    ? SOURCES[sourceId]
    : undefined;
  if (source === undefined)
    errors.push(
      error(
        'source',
        `source "${item.source}" names no registered source (${sourceId})`,
      ),
    );
  else if (
    source.licence === SHARE_ALIKE &&
    isLicence(item.licence) &&
    item.licence !== SHARE_ALIKE
  )
    errors.push(
      error(
        'licence',
        `licence is ${item.licence}, but source ${sourceId} is ${SHARE_ALIKE}, so ShareAlike keeps it ${SHARE_ALIKE}`,
      ),
    );
  return errors;
}

/**
 * The licence guard over one kind's items (#102): each refusal names the
 * item, and the verdict says how many it judged, so an empty kind cannot
 * pass for a clean one. The UI catalogue runs it too (AC3).
 */
export function licenceCheck(
  kind: string,
  items: readonly Licensed[],
): StructureCheck {
  return verdict(
    `licences: ${kind}`,
    items.length,
    items.flatMap((item) => licenceErrors(kind, item)),
  );
}

/**
 * The licence guard over every content kind of a course (#102 AC1 to AC3),
 * one verdict per kind. Separate from `loadCourse`, like `structureChecks`,
 * for the content build to run beside them (#106).
 */
export function licenceChecks(course: CoursePack): readonly StructureCheck[] {
  return CONTENT_KINDS.map((kind) => licenceCheck(kind, course[kind]));
}

export * from './evidence.ts';
export * from './coarse-words.ts';
export * from './registers.ts';
export * from './project.ts';
export * from './build.ts';
export * from './attribution.ts';
