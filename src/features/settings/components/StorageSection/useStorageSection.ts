import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useByteUnits } from '@/shared/i18n';
import type { Segment, SegmentTone } from '@/shared/ui';
import { formatBytes } from '@/shared/utils';
import { useStorageSummary } from '../../hooks/useStorageSummary';
import {
  PART_TONES,
  STORAGE_PARTS,
  type StoragePart,
} from '../../model/storageSummary';

export interface StorageRow {
  key: StoragePart;
  label: string;
  detail?: string;
  value: string;
  tone: SegmentTone;
}

/** The bar's segments and summary, and the legend rows; `null` while the first read runs. */
export function useStorageSection(visit: number) {
  const { t } = useTranslation();
  const units = useByteUnits();
  const summary = useStorageSummary(visit);
  return useMemo(() => {
    if (summary === null) {
      return null;
    }
    const size = (part: StoragePart) => formatBytes(summary.bytes[part], units);
    const segments: Segment[] = STORAGE_PARTS.map(part => ({
      key: part,
      value: summary.bytes[part],
      tone: PART_TONES[part],
    }));
    const rows: StorageRow[] = STORAGE_PARTS.map(part => ({
      key: part,
      label: t(`settings.storage.${part}`),
      detail:
        part === 'models' ? t('settings.storage.modelsDetail') : undefined,
      value: size(part),
      tone: PART_TONES[part],
    }));
    const label = t('settings.storage.summary', {
      pdf: size('pdf'),
      text: size('text'),
      audio: size('audio'),
      models: size('models'),
    });
    return {
      segments,
      rows,
      label,
      audioBytes: summary.bytes.audio,
      books: summary.books,
    };
  }, [summary, t, units]);
}
