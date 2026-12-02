import { createStallMeter } from '../stallMeter';

describe('createStallMeter', () => {
  it('reports only gaps longer than the limit', () => {
    const meter = createStallMeter(100);
    meter.reset(0);
    expect(meter.tick(16)).toBeNull();
    expect(meter.tick(116)).toBeNull();
    expect(meter.tick(217)).toBe(101);
    expect(meter.tick(233)).toBeNull();
  });

  it('measures from the last reset, so time in the background is no stall', () => {
    const meter = createStallMeter(100);
    meter.reset(0);
    meter.tick(16);
    meter.reset(60_000);
    expect(meter.tick(60_016)).toBeNull();
  });

  it('reports nothing for a first tick without a reset', () => {
    expect(createStallMeter(100).tick(5_000)).toBeNull();
  });
});
