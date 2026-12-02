import type {
  PlaybackCommandEvent,
  PrepareEvent,
  Spec,
  UtteranceEvent,
} from '../../../../specs/NativeAbookTts';
import { createNativeTtsEngine } from '../createNativeTtsEngine';
import { TtsError } from '../types';

function setup() {
  let emit: (event: UtteranceEvent) => void = () => {};
  let emitCommand: (event: PlaybackCommandEvent) => void = () => {};
  let emitPrepare: (event: PrepareEvent) => void = () => {};
  const removeSubscription = jest.fn();
  const native = {
    getVoices: jest.fn<ReturnType<Spec['getVoices']>, []>(async () => []),
    speak: jest.fn<void, Parameters<Spec['speak']>>(),
    prefetch: jest.fn<void, Parameters<Spec['prefetch']>>(),
    prepare: jest.fn<void, Parameters<Spec['prepare']>>(),
    cancelWholeBook: jest.fn(),
    warmUp: jest.fn((_voiceId: string) => {}),
    removePrepared: jest.fn(async (_bookId: string) => {}),
    setKeptBooks: jest.fn((_bookIds: string[]) => {}),
    setPreparedCap: jest.fn((_bytes: number) => {}),
    keepPrepared: jest.fn((_bookIds: string[]) => {}),
    removeAllPrepared: jest.fn(async () => {}),
    getPreparedProgress: jest.fn<
      ReturnType<Spec['getPreparedProgress']>,
      Parameters<Spec['getPreparedProgress']>
    >(async ({ bookId, voiceId, texts }) => ({
      bookId,
      voiceId,
      ready: 1,
      readyMs: 900,
      total: texts.length,
      rtf: 0,
      error: 'storage',
      whole: true,
      working: false,
      lowBattery: false,
      inRow: 1,
      inRowMs: 900,
      finished: false,
    })),
    getStorageInfo: jest.fn(async () => ({
      audioBytes: 5_000_000,
      audioCapBytes: 1_073_741_824,
      modelBytes: 210_000_000,
    })),
    onPrepare: ((handler: (event: PrepareEvent) => void) => {
      emitPrepare = handler;
      return { remove: removeSubscription };
    }) as Spec['onPrepare'],
    stop: jest.fn(async () => {}),
    isSpeaking: jest.fn(async () => true),
    openSettings: jest.fn(async () => {}),
    onPlaybackCommand: ((handler: (event: PlaybackCommandEvent) => void) => {
      emitCommand = handler;
      return { remove: () => {} };
    }) as Spec['onPlaybackCommand'],
    onUtterance: ((handler: (event: UtteranceEvent) => void) => {
      emit = handler;
      return { remove: () => {} };
    }) as Spec['onUtterance'],
  };
  const engine = createNativeTtsEngine(native);
  const speak = (text: string) => {
    const calls = { onStart: jest.fn(), onDone: jest.fn(), onError: jest.fn() };
    engine.speak(text, {
      voiceId: null,
      language: 'ro-RO',
      rate: 1.25,
      pitch: 1,
      ...calls,
    });
    const id = native.speak.mock.lastCall?.[0].id ?? '';
    return { ...calls, id };
  };
  return {
    native,
    engine,
    speak,
    command: (type: string) => emitCommand({ type }),
    prepared: (event: PrepareEvent) => emitPrepare(event),
    removeSubscription,
    emit: (id: string, type: string, code = '', waitedMs = 0) =>
      emit({ id, type, code, waitedMs }),
  };
}

describe('speaking', () => {
  it('passes the request with an id of its own', () => {
    const { native, speak } = setup();
    const first = speak('Unu.');
    const second = speak('Doi.');
    expect(native.speak.mock.calls[0]?.[0]).toEqual({
      id: first.id,
      text: 'Unu.',
      voiceId: null,
      language: 'ro-RO',
      rate: 1.25,
      pitch: 1,
      bookId: null,
    });
    expect(second.id).not.toBe(first.id);
  });

  it('hands the sentences to prepare to the native side', () => {
    const { native, engine } = setup();
    const texts = ['Doi.', 'Trei.'];
    engine.prefetch({ voiceId: 'neural:piper:lessac', texts });
    expect(native.prefetch).toHaveBeenCalledWith({
      voiceId: 'neural:piper:lessac',
      texts,
    });
    expect(native.prefetch.mock.calls[0]?.[0].texts).not.toBe(texts);
  });

  it('routes start and done to the current utterance', () => {
    const { speak, emit } = setup();
    const calls = speak('Unu.');
    emit(calls.id, 'start', '', 640);
    expect(calls.onStart).toHaveBeenCalledWith({ waitedMs: 640 });
    expect(calls.onDone).not.toHaveBeenCalled();
    emit(calls.id, 'done');
    expect(calls.onDone).toHaveBeenCalledTimes(1);
  });

  it('drops the late events of a replaced utterance', () => {
    const { speak, emit } = setup();
    const first = speak('Unu.');
    const second = speak('Doi.');
    emit(first.id, 'done');
    emit(first.id, 'error', 'synthesis');
    expect(first.onDone).not.toHaveBeenCalled();
    expect(first.onError).not.toHaveBeenCalled();
    emit(second.id, 'done');
    expect(second.onDone).toHaveBeenCalledTimes(1);
  });

  it('drops the events that come after stop, and a second done', async () => {
    const { engine, native, speak, emit } = setup();
    const first = speak('Unu.');
    await engine.stop();
    emit(first.id, 'done');
    expect(native.stop).toHaveBeenCalledTimes(1);
    expect(first.onDone).not.toHaveBeenCalled();
    const second = speak('Doi.');
    emit(second.id, 'done');
    emit(second.id, 'done');
    expect(second.onDone).toHaveBeenCalledTimes(1);
  });

  it('lets onDone speak the next one', () => {
    const { speak, emit } = setup();
    const first = speak('Unu.');
    let next: ReturnType<typeof speak> | undefined;
    first.onDone.mockImplementation(() => {
      next = speak('Doi.');
    });
    emit(first.id, 'done');
    emit(next?.id ?? '', 'done');
    expect(next?.onDone).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['engine', 'engine'],
    ['language', 'language'],
    ['synthesis', 'synthesis'],
    ['model', 'model'],
    ['something-new', 'synthesis'],
  ])('maps the native error %s to %s', (native, code) => {
    const { speak, emit } = setup();
    const calls = speak('Unu.');
    emit(calls.id, 'error', native);
    expect(calls.onError).toHaveBeenCalledWith(
      expect.objectContaining({ code }),
    );
  });
});

describe('voices', () => {
  const voice = (id: string, extra = {}) => ({
    id,
    name: id,
    language: 'ro-RO',
    quality: 300,
    network: false,
    installed: true,
    kind: 'system',
    ...extra,
  });

  it('keeps the installed offline ones, best first', async () => {
    const { engine, native } = setup();
    native.getVoices.mockResolvedValue([
      voice('b'),
      voice('a'),
      voice('best', { quality: 500 }),
      voice('net', { network: true }),
      voice('absent', { installed: false }),
    ]);
    const ids = (await engine.listVoices()).map(({ id }) => id);
    expect(ids).toEqual(['best', 'a', 'b']);
  });

  it('tells neural voices from system ones (an unknown kind is a system voice)', async () => {
    const { engine, native } = setup();
    native.getVoices.mockResolvedValue([
      voice('neural:piper:lessac', { kind: 'neural', quality: 1000 }),
      voice('en-us-x-iol-local'),
      voice('odd', { kind: 'cloud' }),
    ]);
    expect(
      (await engine.listVoices()).map(({ id, kind }) => [id, kind]),
    ).toEqual([
      ['neural:piper:lessac', 'neural'],
      ['en-us-x-iol-local', 'system'],
      ['odd', 'system'],
    ]);
  });

  it('rejects with an engine error when there is none', async () => {
    const { engine, native } = setup();
    native.getVoices.mockRejectedValue(new Error('No speech engine'));
    await expect(engine.listVoices()).rejects.toEqual(new TtsError('engine'));
  });
});

it('reports interruptions, not the other playback commands', () => {
  const { engine, command } = setup();
  const listener = jest.fn();
  engine.onInterruption(listener);
  command('pause');
  expect(listener).not.toHaveBeenCalled();
  command('interruption');
  expect(listener).toHaveBeenCalledTimes(1);
});

it('passes isSpeaking and openSettings through', async () => {
  const { engine, native } = setup();
  expect(await engine.isSpeaking()).toBe(true);
  await engine.openSettings();
  expect(native.openSettings).toHaveBeenCalledTimes(1);
});

describe('preparing to disk', () => {
  const PROGRESS = {
    bookId: 'b1',
    voiceId: 'neural:kokoro:af_heart',
    ready: 2,
    readyMs: 9000,
    total: 5,
    rtf: 1.2,
    error: '',
    whole: false,
    working: false,
    lowBattery: false,
    inRow: 0,
    inRowMs: 0,
    finished: false,
  };

  it('passes the book of a sentence, so its prepared audio can play', () => {
    const { native, engine } = setup();
    engine.speak('Unu.', {
      voiceId: PROGRESS.voiceId,
      language: 'en-US',
      rate: 1,
      pitch: 1,
      bookId: 'b1',
      onStart: jest.fn(),
      onDone: jest.fn(),
      onError: jest.fn(),
    });
    expect(native.speak.mock.lastCall?.[0].bookId).toBe('b1');
  });

  it('hands the sentences to prepare over, as a copy', () => {
    const { native, engine } = setup();
    const texts = ['Unu.', 'Doi.'];
    engine.prepare({ bookId: 'b1', voiceId: PROGRESS.voiceId, texts });
    expect(native.prepare).toHaveBeenCalledWith({
      bookId: 'b1',
      voiceId: PROGRESS.voiceId,
      texts,
      wholeBook: null,
      keep: false,
    });
    expect(native.prepare.mock.calls[0]?.[0].texts).not.toBe(texts);
  });

  it('tells its listeners how far it is, until they leave', () => {
    const { engine, prepared, removeSubscription } = setup();
    const listener = jest.fn();
    const leave = engine.onPrepare(listener);
    prepared(PROGRESS);
    expect(listener).toHaveBeenCalledWith({ ...PROGRESS, error: null });
    prepared({ ...PROGRESS, error: 'model' });
    expect(listener).toHaveBeenLastCalledWith({ ...PROGRESS, error: 'model' });
    leave();
    expect(removeSubscription).toHaveBeenCalled();
  });

  it('prepares a whole book with its notification, and cancels it', () => {
    const { native, engine } = setup();
    const wholeBook = {
      title: 'Carte',
      working: 'Se pregătește',
      waiting: 'Așteaptă',
      lowBattery: 'Baterie',
      channelName: 'Voce',
    };
    engine.prepare({
      bookId: 'b1',
      voiceId: PROGRESS.voiceId,
      texts: [],
      wholeBook,
      keep: true,
    });
    expect(native.prepare.mock.lastCall?.[0]).toMatchObject({
      wholeBook,
      keep: true,
    });
    engine.cancelWholeBook();
    expect(native.cancelWholeBook).toHaveBeenCalled();
  });

  it('loads the model of a chosen voice', () => {
    const { native, engine } = setup();
    engine.warmUp(PROGRESS.voiceId);
    expect(native.warmUp).toHaveBeenCalledWith(PROGRESS.voiceId);
  });

  it('removes what was prepared for a book', async () => {
    const { native, engine } = setup();
    await engine.removePrepared('b1');
    expect(native.removePrepared).toHaveBeenCalledWith('b1');
  });

  it('reads what is on disk, as a copy, with its error code', async () => {
    const { native, engine } = setup();
    const texts = ['Unu.', 'Doi.'];
    const found = await engine.preparedProgress({
      bookId: 'b1',
      voiceId: PROGRESS.voiceId,
      texts,
    });
    expect(found).toMatchObject({ ready: 1, total: 2, error: 'storage' });
    expect(native.getPreparedProgress.mock.calls[0]?.[0].texts).not.toBe(texts);
    native.getPreparedProgress.mockResolvedValueOnce({ ...found, error: '' });
    expect(
      await engine.preparedProgress({
        bookId: 'b1',
        voiceId: PROGRESS.voiceId,
        texts,
      }),
    ).toMatchObject({ error: null });
  });

  it('sends the kept books, as a copy', () => {
    const { native, engine } = setup();
    const ids = ['b1', 'b2'];
    engine.setKeptBooks(ids);
    expect(native.setKeptBooks).toHaveBeenCalledWith(ids);
    expect(native.setKeptBooks.mock.calls[0]?.[0]).not.toBe(ids);
  });

  it('sends the audio limit and clears every prepared book', async () => {
    const { native, engine } = setup();
    engine.setPreparedCap(2 * 1024 ** 3);
    expect(native.setPreparedCap).toHaveBeenCalledWith(2 * 1024 ** 3);
    await engine.removeAllPrepared();
    expect(native.removeAllPrepared).toHaveBeenCalled();
    engine.keepPrepared(['b1']);
    expect(native.keepPrepared).toHaveBeenCalledWith(['b1']);
  });

  it('reports the storage of the voices as the native side counts it', async () => {
    const { engine } = setup();
    await expect(engine.storageInfo()).resolves.toEqual({
      audioBytes: 5_000_000,
      audioCapBytes: 1_073_741_824,
      modelBytes: 210_000_000,
    });
  });
});
