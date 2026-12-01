import React from 'react';
import { render, screen } from '@testing-library/react-native';
import { App } from '../App';
import { fakeServices } from '../__fixtures__/fakeServices';

const perfLines = (spy: jest.SpyInstance) =>
  spy.mock.calls
    .map(([line]) => String(line))
    .filter(line => line.startsWith('AbookPerf'));

// The app-wide perf log can't be turned off once on, so the normal launch runs first
describe('perf markers', () => {
  let log: jest.SpyInstance;
  beforeEach(() => {
    log = jest.spyOn(console, 'log').mockImplementation(() => {});
  });
  afterEach(() => log.mockRestore());

  it('a normal launch logs no AbookPerf line', async () => {
    await render(<App services={fakeServices().services} />);
    expect(await screen.findByTestId('screen-library')).toBeOnTheScreen();
    expect(perfLines(log)).toEqual([]);
  });

  it('a perf launch logs jsStart, then firstScreen once the Library is up', async () => {
    await render(<App services={fakeServices().services} perf />);
    expect(await screen.findByTestId('screen-library')).toBeOnTheScreen();
    expect(perfLines(log)).toEqual([
      'AbookPerf jsStart',
      'AbookPerf firstScreen',
    ]);
  });
});
