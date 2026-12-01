import { createPerfLog, formatPerfLine, perfLog } from '../perfLog';

const make = () => {
  const lines: string[] = [];
  return { log: createPerfLog(line => lines.push(line)), lines };
};

describe('formatPerfLine', () => {
  it('writes the tag, the event and its details as key=value', () => {
    expect(formatPerfLine('stall', { ms: 140, phase: 'import' })).toBe(
      'AbookPerf stall ms=140 phase=import',
    );
  });

  it('writes the event alone without details', () => {
    expect(formatPerfLine('firstScreen')).toBe('AbookPerf firstScreen');
  });
});

describe('createPerfLog', () => {
  it('is off by default and writes nothing', () => {
    const { log, lines } = make();
    log.mark('stall', { ms: 120 });
    log.markOnce('firstScreen');
    expect(log.isEnabled()).toBe(false);
    expect(lines).toEqual([]);
  });

  it('writes every mark once enabled', () => {
    const { log, lines } = make();
    log.enable();
    log.mark('stall', { ms: 120 });
    log.mark('stall', { ms: 130 });
    expect(lines).toEqual(['AbookPerf stall ms=120', 'AbookPerf stall ms=130']);
  });

  it('writes a markOnce event only the first time', () => {
    const { log, lines } = make();
    log.enable();
    log.markOnce('firstScreen');
    log.markOnce('firstScreen');
    log.markOnce('jsStart');
    expect(lines).toEqual(['AbookPerf firstScreen', 'AbookPerf jsStart']);
  });

  it('does not use up a markOnce event while off', () => {
    const { log, lines } = make();
    log.markOnce('firstScreen');
    log.enable();
    log.markOnce('firstScreen');
    expect(lines).toEqual(['AbookPerf firstScreen']);
  });
});

it('the app-wide log is off by default (a normal launch logs nothing)', () => {
  const spy = jest.spyOn(console, 'log').mockImplementation(() => {});
  perfLog.mark('stall', { ms: 500 });
  expect(perfLog.isEnabled()).toBe(false);
  expect(spy).not.toHaveBeenCalled();
  spy.mockRestore();
});
