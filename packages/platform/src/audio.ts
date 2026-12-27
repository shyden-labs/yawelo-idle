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

/** How long a loop takes to fade in, out or across when no time is given. */
const FADE_MS = 1000;

const clamp = (level: number): number =>
  Number.isNaN(level) ? 0 : Math.min(1, Math.max(0, level));

const reason = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

interface Loop {
  readonly id: string;
  readonly source: AudioBufferSourceNode;
  readonly fade: GainNode;
}

/**
 * The browser's audio engine (#290), on the Web Audio API. Nothing sounds
 * until the player's first tap or key press unlocks the context (browsers
 * refuse audio before one); a loop asked for earlier starts then. A hidden
 * page suspends the context, which pauses music where it is, and drops sound
 * effects. Each file is fetched on first use and decoded once; one that fails
 * is logged once and skipped.
 */
export function createWebAudio(host: AudioHost): PlatformAudio {
  const context = host.createContext();
  const master = context.createGain();
  const channels: Readonly<Record<AudioChannel, GainNode>> = {
    master,
    music: context.createGain(),
    sfx: context.createGain(),
  };
  master.connect(context.destination);
  channels.music.connect(master);
  channels.sfx.connect(master);

  const buffers = new Map<string, Promise<AudioBuffer | undefined>>();
  let unlocked = false;
  let visible = true;
  let voices = 0;
  let wanted: string | undefined;
  let playing: Loop | undefined;

  const load = (id: string): Promise<AudioBuffer | undefined> => {
    const known = buffers.get(id);
    if (known !== undefined) return known;
    const loading = (async () => {
      let bytes: ArrayBuffer;
      try {
        const reply = await host.fetch(host.url(id));
        if (!reply.ok) {
          host.log(
            `audio: ${id} failed to load (HTTP ${String(reply.status)})`,
          );
          return undefined;
        }
        bytes = await reply.arrayBuffer();
      } catch (error) {
        host.log(`audio: ${id} failed to load (${reason(error)})`);
        return undefined;
      }
      try {
        return await context.decodeAudioData(bytes);
      } catch (error) {
        host.log(`audio: ${id} failed to decode (${reason(error)})`);
        return undefined;
      }
    })();
    buffers.set(id, loading);
    return loading;
  };

  const fadeOut = (loop: Loop, ms: number): void => {
    const now = context.currentTime;
    const end = now + ms / 1000;
    loop.fade.gain.setValueAtTime(loop.fade.gain.value, now);
    loop.fade.gain.linearRampToValueAtTime(0, end);
    loop.source.stop(end);
  };

  const startLoop = async (id: string, ms: number): Promise<void> => {
    const buffer = await load(id);
    if (buffer === undefined || wanted !== id || playing?.id === id) return;
    const now = context.currentTime;
    const fade = context.createGain();
    fade.gain.setValueAtTime(0, now);
    fade.gain.linearRampToValueAtTime(1, now + ms / 1000);
    fade.connect(channels.music);
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.connect(fade);
    if (playing !== undefined) fadeOut(playing, ms);
    source.start();
    playing = { id, source, fade };
  };

  const stopGestures = host.onGesture(() => {
    unlocked = true;
    stopGestures();
    void context.resume();
    if (wanted !== undefined) void startLoop(wanted, FADE_MS);
  });

  host.onVisibility((shown) => {
    visible = shown;
    if (!unlocked) return;
    void (shown ? context.resume() : context.suspend());
  });

  return {
    playSfx(id) {
      if (!unlocked || !visible || voices >= MAX_SFX_VOICES) return;
      voices += 1;
      void load(id).then((buffer) => {
        if (buffer === undefined) {
          voices -= 1;
          return;
        }
        const source = context.createBufferSource();
        source.buffer = buffer;
        source.connect(channels.sfx);
        source.onended = () => {
          voices -= 1;
        };
        source.start();
      });
    },
    playMusic(id, crossfadeMs = FADE_MS) {
      wanted = id;
      if (unlocked) void startLoop(id, crossfadeMs);
    },
    stopMusic() {
      wanted = undefined;
      if (playing === undefined) return;
      fadeOut(playing, FADE_MS);
      playing = undefined;
    },
    setVolume(channel, level) {
      channels[channel].gain.value = clamp(level);
    },
  };
}
