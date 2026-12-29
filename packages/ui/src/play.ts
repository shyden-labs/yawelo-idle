/**
 * What the game page hands the play screen (#130 slice d): the course pack,
 * fetched only after the start so it costs the first paint nothing (#123
 * AC4), and the platform pieces the game store and first screen run on.
 */
import type { WallMs } from '@yawelo-idle/core';
import type { PlatformAudio, PlatformLifecycle } from '@yawelo-idle/platform';
import type { Every } from './game-store';
import type { CourseId } from './start';

export interface PlayDeps {
  /** The course's content pack, as JSON: checked by `readPack` before use. */
  loadPack(course: CourseId): Promise<unknown>;
  readonly audio: Pick<PlatformAudio, 'playSfx'>;
  readonly lifecycle: PlatformLifecycle;
  /** The platform clock: the only source of time. */
  now(): WallMs;
  /** The seed a new game's draws come from. */
  seed(): number;
  /** Whether the page is visible when play starts. */
  visible(): boolean;
  readonly every: Every;
}
