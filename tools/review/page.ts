/**
 * The review tool's pages (#107; spec §5.4): the courses, then one item at a
 * time as a player reads it, with the owner's decision on it (#108). Pages are
 * plain HTML; their one script, ./keys.js, only presses their own controls.
 * Whatever the course files hold is written as text.
 */
import { readFileSync } from 'node:fs';
import {
  CONTENT_KINDS,
  loadCourse,
  type CoursePack,
  type LexiconEntry,
  type LoadError,
} from '@yawelo-idle/content';
import { motifSvg } from '@yawelo-idle/motifs';
import { versionOf } from './decide.ts';

/** A page the review tool answers with. */
export interface Reply {
  readonly status: number;
  readonly type: string;
  readonly body: string;
}

/** A refused decision: why, and the item as it was typed. */
export interface Refusal {
  readonly status: number;
  readonly message: string;
  readonly item?: string;
}

/** The course files the tool may open: their names, and a read by name. */
export interface Courses {
  readonly names: readonly string[];
  readonly read: (name: string) => string;
}

type Json = Readonly<Record<string, unknown>>;
type Kind = (typeof CONTENT_KINDS)[number];
type ItemOf<K extends Kind> = CoursePack[K][number];
type Item = { [K in Kind]: { kind: K; item: ItemOf<K> } }[Kind];

const FILTERS = ['kind', 'status', 'tag'] as const;
type Filter = Readonly<Record<(typeof FILTERS)[number], string>>;

const KIND_NAMES: Readonly<Record<Kind, string>> = {
  destinations: 'Destinations',
  encounters: 'Encounters',
  lexicon: 'Words',
  grammarNodes: 'Grammar',
  cultureCards: 'Culture cards',
  motifs: 'Motifs',
  story: 'Story',
  currencies: 'Currencies',
  prizes: 'Prizes',
};

const ENTITIES: Readonly<Record<string, string>> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

const esc = (text: string): string =>
  text.replace(/[&<>"']/g, (character) => ENTITIES[character] ?? character);

const THEME = readFileSync(
  new URL('../../packages/ui/src/theme.css', import.meta.url),
  'utf8',
);

/** The game's colours (#125) in one rule of its sheet, as declarations. */
const coloursOf = (rule: string): string => {
  const from = THEME.indexOf(`\n${rule} {`);
  if (from < 0) throw new Error(`theme.css has no ${rule}`);
  return THEME.slice(THEME.indexOf('{', from) + 1, THEME.indexOf('}', from))
    .split(';')
    .map((declaration) => declaration.trim())
    .filter((declaration) => /^--[\w-]+: #\w+$/.test(declaration))
    .map((declaration) => `${declaration};`)
    .join(' ');
};

/** A motif in the colours its course is played in (#126; spec §5.4). */
const picture = (
  course: CoursePack,
  { generator, palette, name }: ItemOf<'motifs'>,
): string => {
  const own =
    course.id === 'id-en' ? coloursOf(":root[data-course='id-en']") : '';
  return `<style>.motif { width: 12rem; height: 12rem; ${coloursOf(':root')} ${own} }</style>
<div class="motif" role="img" aria-label="${esc(name)}">${motifSvg(generator, palette, 96)}</div>`;
};

const STYLE = `
:root { color-scheme: light dark; }
body { margin: 0 auto; max-width: 44rem; padding: 1rem; font: 1rem/1.5 system-ui, sans-serif;
  overflow-wrap: anywhere; background: #fff; color: #1a1a1a; }
a { color: #0b57d0; }
h2 { font-size: 2rem; margin: 0.5rem 0; }
form, nav { display: flex; flex-wrap: wrap; gap: 0.75rem; align-items: end; margin: 1rem 0; }
label { display: grid; }
select, button { font: inherit; max-width: 100%; padding: 0.25rem 0.5rem; appearance: none;
  border: 1px solid #767676; border-radius: 0.25rem; background: #fff; color: #1a1a1a; }
textarea, input { box-sizing: border-box; width: 100%; font: inherit; padding: 0.25rem 0.5rem;
  border: 1px solid #767676; border-radius: 0.25rem; background: #fff; color: #1a1a1a; }
textarea { min-height: 20rem; font-family: ui-monospace, monospace; font-size: 0.875rem; }
summary { cursor: pointer; }
[role='alert'] { border: 2px solid #b3261e; border-radius: 0.25rem; padding: 0.5rem; }
article { border: 1px solid #767676; border-radius: 0.5rem; padding: 1rem; }
@media (prefers-color-scheme: dark) {
  body { background: #121212; color: #ededed; }
  a { color: #a8c7fa; }
  select, button, textarea, input { background: #1e1e1e; color: #ededed; }
}`;

const page = (status: number, title: string, main: string): Reply => ({
  status,
  type: 'text/html; charset=utf-8',
  body: `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width">
<title>${esc(title)}</title>
<script src="/keys.js"></script>
<style>${STYLE}</style>
</head>
<body><main><h1>${esc(title)}</h1>${main}</main></body>
</html>`,
});

const line = (text: string, lang?: string): string => {
  const spoken = lang === undefined ? '' : ` lang="${lang}"`;
  return `<p${spoken}>${esc(text)}</p>`;
};

/** A list of `rows`, each already markup. */
const list = (rows: readonly string[]): string =>
  ['<ul>', ...rows.map((row) => `<li>${row}</li>`), '</ul>'].join('');

const named = (label: string, text: string): string =>
  line(`${label}: ${text}`);

const inRegister = (form: {
  readonly target: string;
  readonly register: string;
  readonly region?: string;
}): string =>
  `${form.target} (${[form.register, form.region].filter((part) => part !== undefined).join(', ')})`;

/** Each word as `target: translations`; an id alone if the course lacks it. */
const words = (course: CoursePack, ids: readonly string[]): string => {
  const byId = new Map(course.lexicon.map((entry) => [entry.id, entry]));
  const rows = ids.map((id) => {
    const entry = byId.get(id);
    if (entry === undefined) return esc(id);
    return esc(`${entry.target}: ${entry.translations.join(', ')}`);
  });
  return rows.length === 0 ? line('No words.') : list(rows);
};

const word = (course: CoursePack, item: LexiconEntry): string =>
  [
    `<h2 lang="${course.targetLang}">${esc(item.target)}</h2>`,
    item.pronunciation === undefined ? '' : line(item.pronunciation),
    line(item.translations.join(', '), course.sourceLang),
    line(item.example.target, course.targetLang),
    line(item.example.translation, course.sourceLang),
    item.caution === undefined ? '' : named('Caution', item.caution),
    ...(item.variants ?? []).map((form) => named('Also', inRegister(form))),
    named('Level', `${item.cefr}, ${item.pos}, ${item.register}`),
  ].join('');

const heading = (text: string): string => `<h2>${esc(text)}</h2>`;

/** One item's own fields, in the order a player meets them. */
const shown = (course: CoursePack, { kind, item }: Item): string => {
  switch (kind) {
    case 'lexicon':
      return word(course, item);
    case 'destinations':
      return heading(item.name) + line(item.beat) + words(course, item.lexicon);
    case 'encounters':
      return heading(item.name) + line(`Tier ${String(item.tier)}`);
    case 'cultureCards':
      return (
        heading(item.name) + line(item.fact) + words(course, item.phrasePack)
      );
    case 'grammarNodes':
      return heading(item.id) + words(course, [...item.roots, ...item.derived]);
    case 'motifs':
      return (
        heading(item.name) +
        picture(course, item) +
        line(item.tradition) +
        named('Colours', item.palette.join(', ')) +
        line(item.sourceNote)
      );
    case 'story':
      return heading(item.id);
    case 'currencies':
      return heading(item.name);
    case 'prizes':
      return (
        heading(item.name) +
        line(`${item.kind}, ${item.rarity}`) +
        (item.chapter === undefined ? '' : named('Chapter', item.chapter))
      );
  }
};

const tagsOf = ({ item }: Item): readonly string[] =>
  'tags' in item ? item.tags : [];

const itemsOf = (course: CoursePack): readonly Item[] =>
  CONTENT_KINDS.flatMap((kind) =>
    course[kind].map((item) => ({ kind, item }) as Item),
  );

const matches =
  (filter: Filter) =>
  (entry: Item): boolean =>
    (filter.kind === '' || entry.kind === filter.kind) &&
    (filter.status === '' || entry.item.review.status === filter.status) &&
    (filter.tag === '' || tagsOf(entry).includes(filter.tag));

/** The asked position, or the nearest there is. */
const positionIn = (asked: string | null, total: number): number => {
  const at = Number(asked);
  return Number.isInteger(at) ? Math.min(Math.max(at, 1), total) : 1;
};

const addressOf = (name: string, filter: Filter, at: number): string => {
  const query = new URLSearchParams(
    FILTERS.filter((key) => filter[key] !== '').map((key) => [
      key,
      filter[key],
    ]),
  );
  query.set('at', String(at));
  return esc(`/course/${encodeURIComponent(name)}?${query.toString()}`);
};

/**
 * Where a decision returns to: its course, with only the filter and position
 * the page reads, so a posted address can never send the browser elsewhere.
 */
export function decisionReturn(name: string, query: URLSearchParams): string {
  const kept = new URLSearchParams();
  for (const key of [...FILTERS, 'at']) {
    const value = query.get(key);
    if (value !== null && value !== '') kept.set(key, value);
  }
  const rest = kept.toString();
  const tail = rest === '' ? '' : `?${rest}`;
  return `/course/${encodeURIComponent(name)}${tail}`;
}

const choice = (
  label: string,
  key: keyof Filter,
  chosen: string,
  values: readonly (readonly [value: string, text: string])[],
): string => {
  const options = [['', 'All'] as const, ...values].map(
    ([value, text]) =>
      `<option value="${esc(value)}"${value === chosen ? ' selected' : ''}>${esc(text)}</option>`,
  );
  return `<label>${label}<select name="${key}">${options.join('')}</select></label>`;
};

const unique = (values: readonly string[]): (readonly [string, string])[] =>
  [...new Set(values)]
    .sort((a, b) => a.localeCompare(b))
    .map((value) => [value, value]);

const filterForm = (items: readonly Item[], filter: Filter): string => {
  const kinds = CONTENT_KINDS.filter((kind) =>
    items.some((entry) => entry.kind === kind),
  ).map((kind) => [kind, KIND_NAMES[kind]] as const);
  return `<form>${[
    choice('Kind', 'kind', filter.kind, kinds),
    choice(
      'Status',
      'status',
      filter.status,
      unique(items.map(({ item }) => item.review.status)),
    ),
    choice('Tag', 'tag', filter.tag, unique(items.flatMap(tagsOf))),
  ].join('')}<button>Filter</button></form>`;
};

/** The item as its file writes it: the loader may order its fields anew. */
const written = (json: unknown, { kind, item }: Item): Json => {
  const items = (json as Readonly<Record<string, readonly Json[]>>)[kind];
  return items?.find(({ id }) => id === item.id) ?? {};
};

/** The owner's decision on an item: three forms, sent to the page they are on. */
const decisions = (
  action: string,
  { kind, item }: Item,
  own: Json,
  refusal?: Refusal,
): string => {
  const form = (inside: string): string =>
    `<form method="post" action="${action}">${[
      ['kind', kind],
      ['id', item.id],
      ['version', versionOf(own)],
    ]
      .map(
        ([key = '', value = '']) =>
          `<input type="hidden" name="${key}" value="${esc(value)}">`,
      )
      .join('')}${inside}</form>`;
  const fields = Object.fromEntries(
    Object.entries(own).filter(([key]) => key !== 'review'),
  );
  return `<section aria-label="Decide">
${form('<button name="action" value="approve" aria-keyshortcuts="a">Approve <kbd>A</kbd></button>')}
<details id="edit"${refusal?.item === undefined ? '' : ' open'}><summary aria-keyshortcuts="e">Edit <kbd>E</kbd></summary>
${form(`<label>The item<textarea name="item" spellcheck="false">
${esc(refusal?.item ?? JSON.stringify(fields, null, 2))}</textarea></label><button name="action" value="edit">Save the edit</button>`)}</details>
<details id="reject"><summary aria-keyshortcuts="r">Reject <kbd>R</kbd></summary>
${form('<label>Reason<input name="reason" required></label><button name="action" value="reject">Reject the item</button>')}</details>
</section>`;
};

const historyOf = ({ item }: Item): string => {
  const { history } = item.review;
  return history.length === 0
    ? ''
    : `<h3>History</h3>${list(
        history.map(({ at, by, change }) =>
          esc(`${at.slice(0, 10)} ${by}: ${change}`),
        ),
      )}`;
};

/** A loaded course with the JSON its file holds. */
interface Opened {
  readonly course: CoursePack;
  readonly json: unknown;
}

const coursePage = (
  name: string,
  { course, json }: Opened,
  query: URLSearchParams,
  refusal?: Refusal,
): Reply => {
  const items = itemsOf(course);
  const filter: Filter = {
    kind: query.get('kind') ?? '',
    status: query.get('status') ?? '',
    tag: query.get('tag') ?? '',
  };
  const found = items.filter(matches(filter));
  const at = positionIn(query.get('at'), found.length);
  const entry = found[at - 1];
  const alert =
    refusal === undefined ? '' : `<p role="alert">${esc(refusal.message)}</p>`;
  const top = `<p><a href="/">All courses</a></p>${filterForm(items, filter)}${alert}`;
  const status = refusal?.status ?? 200;
  if (entry === undefined)
    return page(status, name, `${top}${line('No item matches.')}`);
  const link = (
    to: number,
    rel: string,
    text: string,
    key: string,
    arrow: string,
  ): string =>
    to < 1 || to > found.length
      ? ''
      : `<a rel="${rel}" href="${addressOf(name, filter, to)}" aria-keyshortcuts="${key}">${text} <kbd aria-hidden="true">${arrow}</kbd></a>`;
  const { review } = entry.item;
  const tags = tagsOf(entry);
  return page(
    status,
    name,
    `${top}<nav aria-label="Items">${link(at - 1, 'prev', 'Previous', 'ArrowLeft', '←')}<span>${String(at)} of ${String(found.length)}</span>${link(at + 1, 'next', 'Next', 'ArrowRight', '→')}</nav>
<article>${line(KIND_NAMES[entry.kind])}${shown(course, entry)}${tags.length === 0 ? '' : named('Tags', tags.join(', '))}${named('Status', review.status)}${historyOf(entry)}</article>${decisions(addressOf(name, filter, at), entry, written(json, entry), refusal)}`,
  );
};

const refused = (name: string, errors: readonly string[]): Reply =>
  page(
    422,
    name,
    `<p><a href="/">All courses</a></p>${line('This course does not load:')}${list(errors.map(esc))}`,
  );

const parsed = (text: string): { json: unknown } | { error: string } => {
  try {
    return { json: JSON.parse(text) as unknown };
  } catch (error) {
    return { error: `The file is not valid JSON: ${String(error)}` };
  }
};

/**
 * Answers one address. A course is found by matching the address against the
 * known names, so no part of an address ever becomes a file path.
 */
export function respond(
  url: string,
  { names, read }: Courses,
  refusal?: Refusal,
): Reply {
  const [path = '', query = ''] = url.split('?', 2);
  if (path === '/')
    return page(
      200,
      'Courses',
      list(
        names.map(
          (name) =>
            `<a href="/course/${encodeURIComponent(name)}">${esc(name)}</a>`,
        ),
      ),
    );
  const name = names.find(
    (known) => path === `/course/${encodeURIComponent(known)}`,
  );
  if (name === undefined)
    return page(404, 'Not found', line('There is no such page.'));
  const file = parsed(read(name));
  if ('error' in file) return refused(name, [file.error]);
  const loaded = loadCourse(file.json);
  return loaded.ok
    ? coursePage(
        name,
        { course: loaded.course, json: file.json },
        new URLSearchParams(query),
        refusal,
      )
    : refused(
        name,
        loaded.errors.map(({ message }: LoadError) => message),
      );
}
