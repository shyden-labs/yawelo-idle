import type { Review } from '@yawelo-idle/content';
import type { UiKey } from './catalogue';
import evidence from './review.json' with { type: 'json' };

/**
 * Each Indonesian UI string's review block (#104 AC4, AC6), #51's shape and
 * evidence rule: two sources, a Google back-translation, and a label audit
 * for text of three words or fewer. The English is the source text.
 *
 * The evidence for each key lives in ./review.json, as the strings live in
 * en.json and id.json (#144); a block per key in this file read as duplicated
 * code (#130). Each entry names its batch, the ticket Claude checked it for,
 * and this file dates every batch, each recorded in docs/translations/.
 */
export const batches: Readonly<Record<string, { readonly at: string }>> = {
  /** The shell's lines (docs/translations/2026-11-14-ui-catalogue-id.md). */
  '#104': { at: '2026-11-14T06:25:00Z' },
  /** The save notice's lines (docs/translations/2026-11-17-save-notice-id.md). */
  '#160': { at: '2026-11-16T23:18:37Z' },
  /** The first-launch screen's lines (docs/translations/2026-12-26-start-screen-id.md). */
  '#127': { at: '2026-12-26T13:35:00Z' },
  /** The break reminder (docs/translations/2026-12-27-break-reminder-id.md). */
  '#1415': { at: '2026-12-27T14:45:00Z' },
  /** The Settings dialog, slice 1 (docs/translations/2026-12-28-settings-id.md). */
  '#144': { at: '2026-12-28T13:19:00Z' },
  /** The Settings dialog's Motion row (docs/translations/2026-12-30-settings-motion-id.md). */
  '#144 AC2': { at: '2026-12-30T13:19:00Z' },
  /** The Settings dialog's Text size and Easier-to-read font rows (docs/translations/2027-01-02-settings-text-size-id.md). */
  '#144 AC1 AC3': { at: '2027-01-02T01:08:00Z' },
  /** The number formatter's spoken form (docs/translations/2026-12-26-number-notation-id.md). */
  '#129': { at: '2026-12-26T09:20:00Z' },
  /** The unfolding screen's words (docs/translations/2026-12-29-unfolding-id.md). */
  '#130': { at: '2026-12-29T14:51:00Z' },
  /** The play screen's failed-download message (docs/translations/2026-12-30-pack-failed-id.md). */
  '#1510': { at: '2026-12-29T18:13:53Z' },
  /** The Settings button's failed-download message (docs/translations/2026-12-31-settings-offline-id.md). */
  '#1536': { at: '2026-12-31T12:52:34Z' },
};

/** One review.json entry: a string's evidence and the batch it was checked in. */
export interface Evidence {
  readonly batch: string;
  readonly sources: readonly string[];
  readonly backTranslation: string;
  readonly labelAudit: string | null;
  readonly notes: string;
}

/** The review block of one entry, dated by its batch; an undated batch throws, naming it. */
export const fromEvidence = (entry: Evidence): Review => {
  const at = batches[entry.batch]?.at;
  if (at === undefined) {
    throw new Error(
      `review.json names batch ${entry.batch}, which review.ts does not date`,
    );
  }
  return {
    status: 'claude-checked',
    reviewer: 'claude',
    reviewedAt: at,
    notes: entry.notes,
    sources: [...entry.sources],
    backTranslation: entry.backTranslation,
    labelAudit: entry.labelAudit,
    history: [
      { at, by: 'claude', change: `Drafted and checked (${entry.batch}).` },
    ],
  };
};

const entries: Readonly<Record<UiKey, Evidence>> = evidence;

export const review: Readonly<Record<UiKey, Review>> = Object.fromEntries(
  Object.entries(entries).map(([key, entry]) => [key, fromEvidence(entry)]),
) as Record<UiKey, Review>;
