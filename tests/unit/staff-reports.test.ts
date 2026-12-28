import { describe, expect, it } from 'vitest';
import {
  groupByItem,
  type ReportRow,
} from '../../apps/sync-worker/src/staff-reports';

/** The staff list groups open reports by the item they are about (#52 AC5). */
const row = (id: string, item: Partial<ReportRow> = {}): ReportRow => ({
  id,
  created_at: 1,
  course: 'en-id',
  kind: 'lexicon',
  item_id: 'halo',
  problem: 'spelling',
  suggestion: null,
  note: null,
  app_version: '0.1.0',
  content_version: 'c1',
  ...item,
});

const ids = (rows: readonly ReportRow[]) =>
  groupByItem(rows).map(({ course, kind, itemId, reports }) => [
    `${course} ${kind} ${itemId}`,
    reports.map((report) => report.id),
  ]);

describe('open reports grouped by item (#52 AC5)', () => {
  it('is empty with no reports', () => {
    expect(groupByItem([])).toEqual([]);
  });

  it('gives each report without the install that sent it', () => {
    expect(
      groupByItem([row('r1', { suggestion: 'Hello', note: 'A greeting.' })]),
    ).toEqual([
      {
        course: 'en-id',
        kind: 'lexicon',
        itemId: 'halo',
        reports: [
          {
            id: 'r1',
            createdAt: 1,
            problem: 'spelling',
            suggestion: 'Hello',
            note: 'A greeting.',
            appVersion: '0.1.0',
            contentVersion: 'c1',
          },
        ],
      },
    ]);
  });

  it('keeps the order given, each item where its oldest report is', () => {
    expect(ids([row('r1'), row('r2', { item_id: 'nasi' }), row('r3')])).toEqual(
      [
        ['en-id lexicon halo', ['r1', 'r3']],
        ['en-id lexicon nasi', ['r2']],
      ],
    );
  });

  it.each<[string, Partial<ReportRow>]>([
    ['course', { course: 'id-en' }],
    ['kind', { kind: 'story' }],
  ])('keeps the same id in another %s apart', (_, other) => {
    expect(ids([row('r1'), row('r2', other)])).toHaveLength(2);
  });
});
