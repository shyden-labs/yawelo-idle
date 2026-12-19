/**
 * Open content reports as staff read them (#52 AC5; design §B.4).
 */
import { z } from 'zod';
import type { NewReport } from './content-reports';

/** What staff decided about a report, and why (§B.4). */
export const resolution = z.strictObject({
  outcome: z.enum(['accepted', 'dismissed']),
  reason: z.string().min(1).max(1_000),
});

/** 1,000 characters at up to 6 escaped bytes each, and the rest is short. */
export const RESOLUTION_MAX_BYTES = 8_192;

/** An open report's row in D1. */
export interface ReportRow {
  readonly id: string;
  readonly created_at: number;
  readonly course: NewReport['course'];
  readonly kind: NewReport['kind'];
  readonly item_id: string;
  readonly problem: NewReport['problem'];
  readonly suggestion: string | null;
  readonly note: string | null;
  readonly app_version: string;
  readonly content_version: string;
}

/** An open report as staff see it: never the install that sent it. */
interface OpenReport {
  readonly id: string;
  readonly createdAt: number;
  readonly problem: NewReport['problem'];
  readonly suggestion: string | null;
  readonly note: string | null;
  readonly appVersion: string;
  readonly contentVersion: string;
}

/** Every open report on one item. */
export interface ReportGroup {
  readonly course: NewReport['course'];
  readonly kind: NewReport['kind'];
  readonly itemId: string;
  readonly reports: readonly OpenReport[];
}

/** Groups rows by item, keeping their order: an item stands at its first. */
export function groupByItem(rows: readonly ReportRow[]): ReportGroup[] {
  const groups = new Map<string, ReportGroup & { reports: OpenReport[] }>();
  for (const row of rows) {
    const { course, kind, item_id: itemId } = row;
    const key = JSON.stringify([course, kind, itemId]);
    const group = groups.get(key) ?? { course, kind, itemId, reports: [] };
    group.reports.push({
      id: row.id,
      createdAt: row.created_at,
      problem: row.problem,
      suggestion: row.suggestion,
      note: row.note,
      appVersion: row.app_version,
      contentVersion: row.content_version,
    });
    groups.set(key, group);
  }
  return [...groups.values()];
}
