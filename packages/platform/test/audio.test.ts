import { describe, expect, it } from 'vitest';
import { MAX_SFX_VOICES, createWebAudio } from '../src/audio';
import { audioStandIn, type FakeContext } from '../contract/audio-host';

/**
 * The web audio engine (#290 AC1 to AC4, AC6), over a stood-in Web Audio API
 * (contract/audio-host.ts). The gain graph is built in a fixed order: master,
 * music, sfx, each sound reaching the speakers through its channel and then
 * master.
 */

const FILES = {
  tap: 'tap-bytes',
  coin: 'coin-bytes',
  harbour: 'harbour-loop',
  market: 'market-loop',
};

const started = (context: FakeContext) =>
  context.sources.filter((source) => source.started);

const ready = async (files: Readonly<Record<string, string>> = FILES) => {
  const standIn = audioStandIn(files);
  const audio = createWebAudio(standIn.host);
  standIn.gesture();
  await standIn.settle();
  return { standIn, audio, context: standIn.context() };
};

describe('the gain graph (#290 AC1)', () => {
  it('sends master to the speakers, and music and sfx through master', async () => {
    const { context } = await ready();
    const [master, music, sfx] = context.gains;
    expect(master?.connections).toEqual([context.destination]);
    expect(music?.connections).toEqual([master]);
    expect(sfx?.connections).toEqual([master]);
  });

  it.each([
    ['master', 0],
    ['music', 1],
    ['sfx', 2],
  ] as const)(
    'setVolume(%s) sets that channel’s gain',
    async (channel, index) => {
      const { audio, context } = await ready();
      audio.setVolume(channel, 0.25);
      expect(context.gains[index]?.gain.value).toBe(0.25);
    },
  );

  it.each([
    ['master', 0],
    ['music', 1],
    ['sfx', 2],
  ] as const)(
    'a %s volume set before the first gesture holds once unlocked',
    async (channel, index) => {
      const standIn = audioStandIn(FILES);
      const audio = createWebAudio(standIn.host);
      audio.setVolume(channel, 0.4);
      standIn.gesture();
      await standIn.settle();
      expect(standIn.context().gains[index]?.gain.value).toBe(0.4);
    },
  );

  it.each([
    [-0.5, 0],
    [1.5, 1],
    [Number.NaN, 0],
  ])('clamps a volume of %s to %s', async (level, kept) => {
    const { audio, context } = await ready();
    audio.setVolume('master', level);
    expect(context.gains[0]?.gain.value).toBe(kept);
  });
});

describe('nothing sounds before the first gesture (#290 AC2)', () => {
  it('makes no AudioContext until the player acts, as browsers’ autoplay rules ask', async () => {
    const standIn = audioStandIn(FILES);
    const audio = createWebAudio(standIn.host);
    audio.playMusic('harbour');
    audio.playSfx('tap');
    audio.setVolume('music', 0.5);
    await standIn.settle();
    expect(standIn.contexts()).toBe(0);
    expect(standIn.fetched).toEqual([]);
  });

  it('makes one AudioContext on the first gesture, and resumes it there', async () => {
    const { standIn, context } = await ready();
    expect(standIn.contexts()).toBe(1);
    expect(context.state).toBe('running');
  });

  it.each(['pointerdown', 'keydown'] as const)(
    'a first %s resumes the context and starts the queued music',
    async (kind) => {
      const standIn = audioStandIn(FILES);
      const audio = createWebAudio(standIn.host);
      audio.playMusic('harbour');
      standIn.gesture(kind);
      await standIn.settle();
      expect(standIn.context().state).toBe('running');
      expect(started(standIn.context()).map((s) => s.buffer?.from)).toEqual([
        'harbour-loop',
      ]);
      expect(started(standIn.context())[0]?.loop).toBe(true);
    },
  );

  it('only the latest music asked for before the gesture starts', async () => {
    const standIn = audioStandIn(FILES);
    const audio = createWebAudio(standIn.host);
    audio.playMusic('harbour');
    audio.playMusic('market');
    standIn.gesture();
    await standIn.settle();
    expect(started(standIn.context()).map((s) => s.buffer?.from)).toEqual([
      'market-loop',
    ]);
  });

  it('music stopped before the gesture does not start on it', async () => {
    const standIn = audioStandIn(FILES);
    const audio = createWebAudio(standIn.host);
    audio.playMusic('harbour');
    audio.stopMusic();
    standIn.gesture();
    await standIn.settle();
    expect(started(standIn.context())).toEqual([]);
  });

  it('drops a sound effect asked for before the gesture', async () => {
    const standIn = audioStandIn(FILES);
    const audio = createWebAudio(standIn.host);
    audio.playSfx('tap');
    standIn.gesture();
    await standIn.settle();
    expect(started(standIn.context())).toEqual([]);
  });

  it('stops listening for gestures once the first one unlocks', async () => {
    const { standIn } = await ready();
    expect(standIn.gestureListeners()).toBe(0);
  });

  it('a second gesture resumes nothing again and queues nothing', async () => {
    const { standIn, context } = await ready();
    standIn.gesture();
    await standIn.settle();
    expect(started(context)).toEqual([]);
  });
});

describe('sound effects (#290 AC1, AC6)', () => {
  it('plays a sound effect through the sfx channel once unlocked', async () => {
    const { standIn, audio, context } = await ready();
    audio.playSfx('tap');
    await standIn.settle();
    const [source] = started(context);
    expect(source?.buffer?.from).toBe('tap-bytes');
    expect(source?.loop).toBe(false);
    expect(source?.connections).toEqual([context.gains[2]]);
  });

  it(`plays at most ${String(MAX_SFX_VOICES)} sound effects at once`, async () => {
    const { standIn, audio, context } = await ready();
    for (let n = 0; n <= MAX_SFX_VOICES; n += 1) audio.playSfx('coin');
    await standIn.settle();
    expect(started(context)).toHaveLength(MAX_SFX_VOICES);
  });

  it('frees a voice when a sound effect ends', async () => {
    const { standIn, audio, context } = await ready();
    for (let n = 0; n < MAX_SFX_VOICES; n += 1) audio.playSfx('coin');
    await standIn.settle();
    started(context)[0]?.onended?.();
    audio.playSfx('coin');
    await standIn.settle();
    expect(started(context)).toHaveLength(MAX_SFX_VOICES + 1);
  });
});

describe('music (#290 AC1)', () => {
  it('crossfades from the playing loop to the next one', async () => {
    const { standIn, audio, context } = await ready();
    audio.playMusic('harbour');
    await standIn.settle();
    context.currentTime = 10;
    audio.playMusic('market', 2000);
    await standIn.settle();
    const [harbour, market] = started(context);
    expect(market?.buffer?.from).toBe('market-loop');
    expect(harbour?.stoppedAt).toBe(12);
    const fadeOut = harbour?.connections[0] as { gain: { ramps: unknown[] } };
    const fadeIn = market?.connections[0] as { gain: { ramps: unknown[] } };
    expect(fadeOut.gain.ramps).toEqual([
      { to: 1, at: 1 },
      { to: 0, at: 12 },
    ]);
    expect(fadeIn.gain.ramps).toEqual([{ to: 1, at: 12 }]);
  });

  it('each loop fades through its own gain into the music channel', async () => {
    const { standIn, audio, context } = await ready();
    audio.playMusic('harbour');
    await standIn.settle();
    const fade = started(context)[0]?.connections[0] as {
      connections: unknown[];
    };
    expect(fade.connections).toEqual([context.gains[1]]);
  });

  it('asking for the loop already playing changes nothing', async () => {
    const { standIn, audio, context } = await ready();
    audio.playMusic('harbour');
    await standIn.settle();
    audio.playMusic('harbour');
    await standIn.settle();
    expect(started(context)).toHaveLength(1);
    expect(started(context)[0]?.stoppedAt).toBeUndefined();
  });

  it('stopMusic fades the loop out and stops it', async () => {
    const { standIn, audio, context } = await ready();
    audio.playMusic('harbour');
    await standIn.settle();
    context.currentTime = 5;
    audio.stopMusic();
    expect(started(context)[0]?.stoppedAt).toBe(6);
  });

  it('stopMusic with nothing playing does nothing', async () => {
    const { audio, context } = await ready();
    expect(() => {
      audio.stopMusic();
    }).not.toThrow();
    expect(context.sources).toEqual([]);
  });

  it('a loop asked for while an earlier one still loads wins', async () => {
    const { standIn, audio, context } = await ready();
    audio.playMusic('harbour');
    audio.playMusic('market');
    await standIn.settle();
    expect(started(context).map((s) => s.buffer?.from)).toEqual([
      'market-loop',
    ]);
  });
});

describe('a hidden page (#290 AC3)', () => {
  it('suspends the context when the page is hidden, so music pauses where it is', async () => {
    const { standIn, context } = await ready();
    standIn.visibility(false);
    expect(context.state).toBe('suspended');
  });

  it('resumes the context when the page is shown again', async () => {
    const { standIn, context } = await ready();
    standIn.visibility(false);
    standIn.visibility(true);
    expect(context.state).toBe('running');
  });

  it('drops sound effects while hidden', async () => {
    const { standIn, audio, context } = await ready();
    standIn.visibility(false);
    audio.playSfx('tap');
    await standIn.settle();
    expect(started(context)).toEqual([]);
  });

  it('showing the page before the first gesture does not unlock it', () => {
    const standIn = audioStandIn(FILES);
    createWebAudio(standIn.host);
    standIn.visibility(false);
    standIn.visibility(true);
    expect(standIn.contexts()).toBe(0);
  });
});

describe('loading (#290 AC4)', () => {
  it('fetches nothing until a sound is asked for', () => {
    const standIn = audioStandIn(FILES);
    createWebAudio(standIn.host);
    expect(standIn.fetched).toEqual([]);
  });

  it('fetches each file once, however often it plays', async () => {
    const { standIn, audio } = await ready();
    audio.playSfx('tap');
    audio.playSfx('tap');
    await standIn.settle();
    audio.playSfx('tap');
    await standIn.settle();
    expect(standIn.fetched).toEqual(['audio/tap.webm']);
  });

  it('a sound the build does not ship is never fetched, logged or given a voice (#1538 AC1)', async () => {
    const standIn = audioStandIn(FILES);
    const audio = createWebAudio({
      ...standIn.host,
      url: (id) => (id === 'unshipped' ? undefined : standIn.host.url(id)),
    });
    standIn.gesture();
    await standIn.settle();
    for (let n = 0; n < MAX_SFX_VOICES; n += 1) audio.playSfx('unshipped');
    audio.playSfx('tap');
    await standIn.settle();
    expect(standIn.fetched).toEqual(['audio/tap.webm']);
    expect(standIn.logged).toEqual([]);
    expect(started(standIn.context()).map((s) => s.buffer?.from)).toEqual([
      'tap-bytes',
    ]);
  });

  it('a missing file is logged once and skipped, never thrown', async () => {
    const { standIn, audio, context } = await ready();
    audio.playSfx('gone');
    await standIn.settle();
    audio.playSfx('gone');
    await standIn.settle();
    expect(started(context)).toEqual([]);
    expect(standIn.logged).toEqual(['audio: gone failed to load (HTTP 404)']);
  });

  it('a file that will not decode is logged once and skipped, never thrown', async () => {
    const { standIn, audio, context } = await ready({
      ...FILES,
      broken: 'corrupt',
    });
    audio.playMusic('broken');
    await standIn.settle();
    audio.playSfx('broken');
    await standIn.settle();
    expect(started(context)).toEqual([]);
    expect(standIn.logged).toEqual([
      'audio: broken failed to decode (Unable to decode audio data)',
    ]);
  });
});

describe('a context that refuses (#290 AC4)', () => {
  const NAVIGATED = 'Navigated away from page';

  it('a resume refused on the first gesture is logged, never left unhandled', async () => {
    const standIn = audioStandIn(FILES, NAVIGATED);
    createWebAudio(standIn.host);
    standIn.gesture();
    await standIn.settle();
    expect(standIn.logged).toEqual([
      `audio: the context did not resume (${NAVIGATED})`,
    ]);
  });

  it('a suspend refused when the page hides is logged, never left unhandled', async () => {
    const standIn = audioStandIn(FILES, NAVIGATED);
    createWebAudio(standIn.host);
    standIn.gesture();
    await standIn.settle();
    standIn.visibility(false);
    await standIn.settle();
    expect(standIn.logged).toEqual([
      `audio: the context did not resume (${NAVIGATED})`,
      `audio: the context did not suspend (${NAVIGATED})`,
    ]);
  });

  it('a resume refused when the page is shown again is logged', async () => {
    const standIn = audioStandIn(FILES, NAVIGATED);
    createWebAudio(standIn.host);
    standIn.gesture();
    standIn.visibility(true);
    await standIn.settle();
    expect(standIn.logged).toEqual([
      `audio: the context did not resume (${NAVIGATED})`,
      `audio: the context did not resume (${NAVIGATED})`,
    ]);
  });
});
