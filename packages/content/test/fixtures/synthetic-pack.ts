import type { CourseData, LexiconItem } from '@yawelo-idle/core';

/**
 * Core's nested course written as the flat pack content loads (#462 AC3): the
 * opposite of `projectCourse`, so projecting it must give the course back.
 * The fields core never reads (text, sources, review) hold placeholders.
 */
export function packOf(course: CourseData): Record<string, unknown> {
  const { regions } = course;
  const inRegions = <T>(
    pick: (region: CourseData['regions'][number]) => readonly T[],
  ) =>
    regions.flatMap((region) =>
      pick(region).map((item) => ({ ...item, region: region.id })),
    );
  const ids = (items: readonly LexiconItem[]) => items.map(({ id }) => id);
  const provenance = {
    source: 'original',
    licence: 'CC-BY-NC-SA-4.0',
    review: {
      status: 'draft',
      reviewer: null,
      reviewedAt: null,
      notes: null,
      sources: [],
      backTranslation: null,
      labelAudit: null,
      history: [],
    },
  };
  const words = regions.flatMap((region) => [
    ...region.destinations.flatMap(({ lexicon }) => lexicon),
    ...region.cultureCards.flatMap(({ phrasePack }) => phrasePack),
    ...region.grammarNodes.flatMap(({ derived }) => derived),
  ]);
  return {
    id: course.id,
    sourceLang: 'en',
    targetLang: 'id',
    regions: regions.map(({ id, country }) => ({ id, country, motifs: [] })),
    destinations: inRegions((region) => region.destinations).map(
      (destination) => ({
        ...destination,
        ...provenance,
        name: destination.id,
        beat: destination.id,
        lexicon: ids(destination.lexicon),
      }),
    ),
    encounters: inRegions((region) => region.encounters).map((encounter) => ({
      ...encounter,
      ...provenance,
      name: encounter.id,
    })),
    lexicon: words.map((word) => ({
      ...word,
      ...provenance,
      target: word.id,
      translations: [word.id],
      pos: 'noun',
      register: 'neutral' as const,
      example: {
        target: word.id,
        translation: word.id,
        register: 'neutral' as const,
      },
    })),
    cardSets: inRegions((region) => region.cardSets),
    cultureCards: inRegions((region) => region.cultureCards).map((card) => ({
      ...card,
      ...provenance,
      name: card.id,
      kind: 'custom' as const,
      fact: card.id,
      sensitivity: 'Made up for the tests.',
      phrasePack: ids(card.phrasePack),
    })),
    grammarNodes: inRegions((region) => region.grammarNodes).map((node) => ({
      ...node,
      ...provenance,
      derived: ids(node.derived),
    })),
    motifs: [],
    story: [],
    currencies: [],
    prizes: [],
  };
}
