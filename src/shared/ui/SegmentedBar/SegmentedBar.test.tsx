import React from 'react';
import { StyleSheet } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import { color } from '@/shared/theme';
import { SegmentedBar } from './SegmentedBar';
import type { Segment } from './SegmentedBar.types';
import { segmentWidths } from './segmentWidths';

const LABEL = 'Fișiere PDF 6 MB, text 2 MB';
const SEGMENTS: Segment[] = [
  { key: 'pdf', value: 6, tone: 'info' },
  { key: 'text', value: 2, tone: 'accent' },
  { key: 'audio', value: 0, tone: 'success' },
];

const styleOf = (key: string) =>
  StyleSheet.flatten(
    screen.getByTestId(`segment-${key}`, { includeHiddenElements: true }).props
      .style,
  );

describe('segmentWidths', () => {
  it('gives each segment its share of the sum, skipping empty ones', () => {
    expect(segmentWidths(SEGMENTS)).toEqual([
      { key: 'pdf', percent: 75 },
      { key: 'text', percent: 25 },
    ]);
  });

  it('leaves room up to a larger total', () => {
    expect(segmentWidths(SEGMENTS, 16)).toEqual([
      { key: 'pdf', percent: 37.5 },
      { key: 'text', percent: 12.5 },
    ]);
  });

  it('ignores a total below the sum, so the bar never overflows', () => {
    expect(segmentWidths(SEGMENTS, 4).map(s => s.percent)).toEqual([75, 25]);
  });

  it.each([
    [[], undefined],
    [[{ key: 'x', value: NaN, tone: 'info' as const }], 10],
    [[{ key: 'x', value: -3, tone: 'info' as const }], undefined],
  ])('draws nothing for %j', (segments, total) => {
    expect(segmentWidths(segments, total)).toEqual([]);
  });
});

describe('SegmentedBar', () => {
  it('is read as one image with the summary', async () => {
    await render(
      <SegmentedBar segments={SEGMENTS} accessibilityLabel={LABEL} />,
    );
    expect(screen.getByRole('image', { name: LABEL })).toBeOnTheScreen();
  });

  it('draws each non-empty segment with its width and tone color', async () => {
    await render(
      <SegmentedBar
        segments={SEGMENTS}
        total={16}
        accessibilityLabel={LABEL}
      />,
    );
    expect(styleOf('pdf')).toMatchObject({
      width: '37.5%',
      backgroundColor: color.info,
    });
    expect(styleOf('text')).toMatchObject({
      width: '12.5%',
      backgroundColor: color.accent,
    });
    expect(
      screen.queryByTestId('segment-audio', { includeHiddenElements: true }),
    ).toBeNull();
  });

  it('uses the muted tone for the fixed part', async () => {
    await render(
      <SegmentedBar
        segments={[{ key: 'models', value: 1, tone: 'muted' }]}
        accessibilityLabel={LABEL}
      />,
    );
    expect(styleOf('models').backgroundColor).toBe(color.textRead);
  });
});
