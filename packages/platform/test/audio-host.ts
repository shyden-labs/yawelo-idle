import type { AudioHost } from '../src/audio';

/**
 * A stood-in Web Audio API for the audio engine's unit tests (#290): it
 * records what the engine asks of the browser, and lets a test fire the
 * player's first gesture, hide or show the page, and end a sound.
 */

export interface FakeParam {
  value: number;
  readonly ramps: { readonly to: number; readonly at: number }[];
  setValueAtTime(value: number, at: number): void;
  linearRampToValueAtTime(value: number, at: number): void;
}

export interface FakeNode {
  readonly connections: unknown[];
  connect(target: unknown): void;
}

export interface FakeGain extends FakeNode {
  readonly gain: FakeParam;
}

export interface FakeSource extends FakeNode {
  buffer: FakeBuffer | null;
  loop: boolean;
  started: boolean;
  stoppedAt: number | undefined;
  onended: (() => void) | null;
  start(): void;
  stop(at?: number): void;
}

export interface FakeBuffer {
  readonly from: string;
}

export interface FakeContext {
  state: 'suspended' | 'running';
  currentTime: number;
  readonly destination: FakeNode;
  readonly gains: FakeGain[];
  readonly sources: FakeSource[];
  resume(): Promise<void>;
  suspend(): Promise<void>;
  createGain(): FakeGain;
  createBufferSource(): FakeSource;
  decodeAudioData(data: ArrayBuffer): Promise<FakeBuffer>;
}

const param = (value: number): FakeParam => ({
  value,
  ramps: [],
  setValueAtTime(to) {
    this.value = to;
  },
  linearRampToValueAtTime(to, at) {
    this.ramps.push({ to, at });
    this.value = to;
  },
});

const node = (): FakeNode => ({
  connections: [],
  connect(target) {
    this.connections.push(target);
  },
});

export interface AudioStandIn {
  readonly host: AudioHost;
  readonly context: () => FakeContext;
  /** How many AudioContexts the engine has made. */
  contexts(): number;
  readonly fetched: string[];
  readonly logged: string[];
  /** Fires the player's first tap or key press. */
  gesture(kind?: 'pointerdown' | 'keydown'): void;
  /** Hides (`false`) or shows (`true`) the page. */
  visibility(visible: boolean): void;
  /** How many gesture listeners are still attached. */
  gestureListeners(): number;
  /** Lets every pending fetch and decode settle. */
  settle(): Promise<void>;
}

/**
 * `files` maps a sound's id to its bytes' text; an id missing from it answers
 * 404, and the text `corrupt` fails to decode.
 */
/**
 * `refuses`: a context whose resume and suspend reject with this message, as
 * Firefox's do once the page has navigated away.
 */
export function audioStandIn(
  files: Readonly<Record<string, string>> = {},
  refuses?: string,
): AudioStandIn {
  let made: FakeContext | undefined;
  let count = 0;
  const gestures = new Map<string, Set<() => void>>();
  const visibility = new Set<(visible: boolean) => void>();
  const fetched: string[] = [];
  const logged: string[] = [];

  const createContext = (): FakeContext => {
    const context: FakeContext = {
      state: 'suspended',
      currentTime: 0,
      destination: node(),
      gains: [],
      sources: [],
      resume() {
        if (refuses !== undefined) return Promise.reject(new Error(refuses));
        context.state = 'running';
        return Promise.resolve();
      },
      suspend() {
        if (refuses !== undefined) return Promise.reject(new Error(refuses));
        context.state = 'suspended';
        return Promise.resolve();
      },
      createGain() {
        const gain: FakeGain = { ...node(), gain: param(1) };
        context.gains.push(gain);
        return gain;
      },
      createBufferSource() {
        const source: FakeSource = {
          ...node(),
          buffer: null,
          loop: false,
          started: false,
          stoppedAt: undefined,
          onended: null,
          start() {
            source.started = true;
          },
          stop(at) {
            source.stoppedAt = at ?? context.currentTime;
          },
        };
        context.sources.push(source);
        return source;
      },
      decodeAudioData(data) {
        const text = new TextDecoder().decode(data);
        return text === 'corrupt'
          ? Promise.reject(new Error('Unable to decode audio data'))
          : Promise.resolve({ from: text });
      },
    };
    made = context;
    count += 1;
    return context;
  };

  const host: AudioHost = {
    createContext: createContext as unknown as AudioHost['createContext'],
    fetch: (url) => {
      fetched.push(url);
      const id = url.replace(/^audio\//, '').replace(/\.webm$/, '');
      const text = files[id];
      return Promise.resolve(
        text === undefined
          ? {
              ok: false,
              status: 404,
              arrayBuffer: () => Promise.reject(new Error('no body')),
            }
          : {
              ok: true,
              status: 200,
              arrayBuffer: () =>
                Promise.resolve(new TextEncoder().encode(text).buffer),
            },
      );
    },
    url: (id) => `audio/${id}.webm`,
    onGesture: (listener) => {
      for (const kind of ['pointerdown', 'keydown']) {
        const set = gestures.get(kind) ?? new Set();
        set.add(listener);
        gestures.set(kind, set);
      }
      return () => {
        for (const set of gestures.values()) set.delete(listener);
      };
    },
    onVisibility: (listener) => {
      visibility.add(listener);
      return () => visibility.delete(listener);
    },
    log: (message) => {
      logged.push(message);
    },
  };

  return {
    host,
    context: () => {
      if (made === undefined) throw new Error('no AudioContext was made');
      return made;
    },
    contexts: () => count,
    fetched,
    logged,
    gestureListeners: () =>
      [...gestures.values()].reduce((sum, set) => sum + set.size, 0),
    gesture(kind = 'pointerdown') {
      for (const listener of [...(gestures.get(kind) ?? [])]) listener();
    },
    visibility(visible) {
      for (const listener of [...visibility]) listener(visible);
    },
    async settle() {
      for (let turn = 0; turn < 10; turn += 1) await Promise.resolve();
    },
  };
}
