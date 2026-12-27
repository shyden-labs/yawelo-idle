/**
 * The audio engine over the browser's real Web Audio API (#290 AC2 to AC4,
 * AC6), for tests/engines/audio-engine.spec.ts, which bundles this as a
 * shipped build would and runs it in each engine. The platform is the game
 * shell's own (`webPlatform()`); the browser's AudioContext is watched, not
 * replaced: a subclass records each context made and each sound started.
 */
import { webPlatform } from '../../packages/platform/src/index';

const contexts: AudioContext[] = [];
const started: boolean[] = [];

class WatchedContext extends AudioContext {
  constructor() {
    super();
    contexts.push(this);
  }

  override createBufferSource(): AudioBufferSourceNode {
    const source = super.createBufferSource();
    const start = source.start.bind(source);
    source.start = (...args: Parameters<AudioBufferSourceNode['start']>) => {
      started.push(source.loop);
      start(...args);
    };
    return source;
  }
}

globalThis.AudioContext = WatchedContext;

const { audio } = webPlatform();

export const playMusic = (id: string): void => {
  audio.playMusic(id);
};

export const playSfx = (id: string): void => {
  audio.playSfx(id);
};

/** What the browser has done so far. */
export const seen = () => ({
  contexts: contexts.length,
  state: contexts[0]?.state ?? 'none',
  loops: started.filter(Boolean).length,
  effects: started.filter((loop) => !loop).length,
});
