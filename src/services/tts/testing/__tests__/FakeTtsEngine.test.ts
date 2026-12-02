import { FakeTtsEngine } from '../FakeTtsEngine';

const options = () => ({
  voiceId: null,
  language: 'ro-RO',
  rate: 1,
  pitch: 1,
  onStart: jest.fn(),
  onDone: jest.fn(),
  onError: jest.fn(),
});

it('completes and fails on demand, one utterance at a time', async () => {
  const engine = new FakeTtsEngine();
  const first = options();
  const second = options();
  engine.speak('Unu.', first);
  engine.speak('Doi.', second);
  expect(engine.spoken).toEqual(['Unu.', 'Doi.']);
  engine.complete();
  expect(first.onDone).not.toHaveBeenCalled();
  expect(second.onDone).toHaveBeenCalledTimes(1);
  expect(await engine.isSpeaking()).toBe(false);
  engine.speak('Trei.', first);
  engine.fail('engine');
  expect(first.onError).toHaveBeenCalledWith(
    expect.objectContaining({ code: 'engine' }),
  );
});

it('stays silent after stop, and can be unavailable', async () => {
  const engine = new FakeTtsEngine();
  const calls = options();
  engine.speak('Unu.', calls);
  await engine.stop();
  engine.complete();
  expect(calls.onDone).not.toHaveBeenCalled();
  engine.available = false;
  await expect(engine.listVoices()).rejects.toMatchObject({ code: 'engine' });
});

it('records the prefetch windows, the last one as the window', () => {
  const engine = new FakeTtsEngine();
  expect(engine.window).toEqual([]);
  engine.prefetch({ voiceId: 'v', texts: ['Unu.', 'Doi.'] });
  engine.prefetch({ voiceId: null, texts: [] });
  expect(engine.windows).toEqual([
    { voiceId: 'v', texts: ['Unu.', 'Doi.'] },
    { voiceId: null, texts: [] },
  ]);
  expect(engine.window).toEqual([]);
});

it('starts an utterance once, with the wait it is given', () => {
  const engine = new FakeTtsEngine();
  const first = options();
  engine.speak('Unu.', first);
  engine.start(900);
  engine.complete();
  expect(first.onStart.mock.calls).toEqual([[{ waitedMs: 900 }]]);
  const second = options();
  engine.speak('Doi.', second);
  engine.complete(40);
  expect(second.onStart.mock.calls).toEqual([[{ waitedMs: 40 }]]);
  expect(second.onDone).toHaveBeenCalledTimes(1);
});

it('records preparations, tells progress and removals', async () => {
  const engine = new FakeTtsEngine();
  const listener = jest.fn();
  const leave = engine.onPrepare(listener);
  const request = { bookId: 'b1', voiceId: 'v', texts: ['Unu.'] };
  engine.prepare(request);
  expect(engine.prepares).toEqual([request]);
  const progress = {
    bookId: 'b1',
    voiceId: 'v',
    ready: 1,
    readyMs: 900,
    total: 1,
    rtf: 1,
    error: null,
    whole: false,
    working: false,
    lowBattery: false,
    inRow: 0,
    inRowMs: 0,
    finished: false,
  };
  engine.progress(progress);
  leave();
  engine.progress(progress);
  expect(listener).toHaveBeenCalledTimes(1);
  await engine.removePrepared('b1');
  expect(engine.removed).toEqual(['b1']);
});

it('records the kept books', () => {
  const engine = new FakeTtsEngine();
  engine.setKeptBooks(['b1']);
  expect(engine.keptBooks).toEqual([['b1']]);
});

it('reports nothing on disk unless a test sets it', async () => {
  const engine = new FakeTtsEngine();
  const request = { bookId: 'b1', voiceId: 'v', texts: ['Unu.', 'Doi.'] };
  expect(await engine.preparedProgress(request)).toMatchObject({
    ready: 0,
    total: 2,
    finished: false,
  });
  engine.onDisk.set('b1', { ready: 2 });
  expect(await engine.preparedProgress(request)).toMatchObject({
    inRow: 2,
    finished: true,
  });
});
