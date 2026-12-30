import { describe, expect, it } from 'vitest';

import { simMs, wallMs, type WallMs } from '../src/clock';
import type {
  CardScope,
  Course,
  CultureCard,
  Destination,
  Region,
} from '../src/course';
import { cardPool } from '../src/journeys';
import { Num } from '../src/num';
import { initialState, withSail, type GameState } from '../src/state';

/**
 * Culture scopes (#1375 AC1 and AC2; layered prestige design §10): a card is
 * drawn anywhere in its country, in its region, or in its town.
 *
 * Regions r0 and r1 are in country `id`, r2 in `gb`, so a country card is
 * drawn across regions only where they share a country (on `id-en`, each
 * country of the course is its own). Each region has two destinations, so the
 * route numbers r0's 0 and 1, r1's 2 and 3, and r2's 4 and 5.
 */

const START: WallMs = wallMs(Date.UTC(2027, 0, 4));

function destination(r: number, d: number): Destination {
  return {
    id: `r${String(r)}-d${String(d)}`,
    lexicon: [
      { id: `r${String(r)}d${String(d)}w`, tags: ['food'], cefr: 'A1' },
    ],
  };
}

function card(id: string, scope: CardScope): CultureCard {
  return { id, setId: 's', tags: ['food'], bonus: 0.05, phrasePack: [], scope };
}

function region(r: number, country: string): Region {
  const name = `r${String(r)}`;
  return {
    id: name,
    country,
    destinations: [destination(r, 0), destination(r, 1)],
    encounters: [],
    cardSets: [{ id: 's', bonus: 0.1 }],
    cultureCards: [
      card(`${name}-country`, { kind: 'country' }),
      card(`${name}-region`, { kind: 'region' }),
      card(`${name}-d0-town`, { kind: 'town', town: `${name}-d0` }),
      card(`${name}-d1-town`, { kind: 'town', town: `${name}-d1` }),
    ],
    grammarNodes: [],
  };
}

const course: Course = {
  id: 'scope-course',
  tags: ['food'],
  regions: [region(0, 'id'), region(1, 'id'), region(2, 'gb')],
};

/** A game at route stop `stop`, every stop up to it reached. */
function at(stop: number): GameState {
  return withSail(
    {
      ...initialState(START, 1),
      anchor: { sim: simMs(0), understanding: Num.toTuple(Num.from(0)) },
    },
    { own: { destination: stop, reached: stop } },
  );
}

function drawn(stop: number, kind: CardScope['kind']): string[] {
  return cardPool(course, at(stop))
    .filter((c) => c.scope.kind === kind)
    .map((c) => c.id);
}

describe('the Journey card pool by scope (#1375 AC2)', () => {
  it.each([
    {
      name: "country cards of every region sharing the player's country",
      stop: 2,
      kind: 'country' as const,
      cards: ['r0-country', 'r1-country'],
    },
    {
      name: 'country cards of a country no other region shares',
      stop: 4,
      kind: 'country' as const,
      cards: ['r2-country'],
    },
    {
      name: "region cards of the player's region only",
      stop: 2,
      kind: 'region' as const,
      cards: ['r1-region'],
    },
    {
      name: "town cards of the player's town only",
      stop: 2,
      kind: 'town' as const,
      cards: ['r1-d0-town'],
    },
    {
      name: 'town cards follow the player to the next town',
      stop: 3,
      kind: 'town' as const,
      cards: ['r1-d1-town'],
    },
  ])('draws $name', ({ stop, kind, cards }) => {
    expect(drawn(stop, kind)).toEqual(cards);
  });

  it('keeps course order: regions in order, cards in their order', () => {
    expect(cardPool(course, at(3)).map((c) => c.id)).toEqual([
      'r0-country',
      'r1-country',
      'r1-region',
      'r1-d1-town',
    ]);
  });
});
