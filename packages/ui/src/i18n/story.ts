import type { Licence, Review } from '@yawelo-idle/content';
import enId from './story-en-id.json' with { type: 'json' };
import idEn from './story-id-en.json' with { type: 'json' };

/**
 * Each course story line's mirror in the other UI language (#115 AC2), by
 * course and line id: the en-id lines are English, so their mirrors are
 * Indonesian; the id-en lines are Indonesian, so theirs are English (#120). They are kept out of the catalogue,
 * which the first-launch screen loads, so its first paint stays in budget
 * (#123 AC4); the game loads them with the lines.
 *
 * The mirrors are data, like the course packs, each with its review block
 * and licence; packages/ui/test/beats.test.ts checks every block against the
 * content schema. The Indonesian was read back by Google
 * (docs/translations/2026-12-26-opening-beats-id.md, and the English in
 * docs/translations/2026-12-27-opening-beats-en.md).
 */
export interface StoryMirror {
  readonly text: string;
  readonly review: Review;
  readonly source: string;
  readonly licence: Licence;
}

export const storyMirrors: Readonly<
  Record<'en-id' | 'id-en', Readonly<Record<string, StoryMirror>>>
> = {
  // JSON types a status or licence as any string; the test holds each to the schema.
  'en-id': enId as Readonly<Record<string, StoryMirror>>,
  'id-en': idEn as Readonly<Record<string, StoryMirror>>,
};
