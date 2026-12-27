import type { Unsubscribe } from './platform';

/** The three volume channels; music and sfx both pass through master. */
export type AudioChannel = 'master' | 'music' | 'sfx';

/** Music and sound effects (#290); the core never touches it. */
export interface PlatformAudio {
  /** Plays a sound effect once; dropped before the first gesture or while hidden. */
  playSfx(id: string): void;
  /** Loops `id`, crossfading from the loop already playing over `crossfadeMs`. */
  playMusic(id: string, crossfadeMs?: number): void;
  /** Fades the playing loop out and stops it. */
  stopMusic(): void;
  /** Sets a channel's volume, from 0 (silent) to 1 (full). */
  setVolume(channel: AudioChannel, level: number): void;
}

/** The most sound effects that play at once, so rapid purchases cannot stack into noise. */
export const MAX_SFX_VOICES = 4;

/** A fetch reply, as far as the engine reads it. */
export interface AudioReply {
  readonly ok: boolean;
  readonly status: number;
  arrayBuffer(): Promise<ArrayBuffer>;
}

/**
 * What the engine reads from the browser, passed in so the unit tests can
 * stand each part in. `webAudioHost()` passes the real ones.
 */
export interface AudioHost {
  createContext(): AudioContext;
  fetch(url: string): Promise<AudioReply>;
  /** Where the file for sound `id` is served. */
  url(id: string): string;
  /** Calls `listener` on each tap or key press. */
  onGesture(listener: () => void): Unsubscribe;
  onVisibility(listener: (visible: boolean) => void): Unsubscribe;
  log(message: string): void;
}

export function createWebAudio(host: AudioHost): PlatformAudio {
  void host;
  throw new Error('not built yet');
}
