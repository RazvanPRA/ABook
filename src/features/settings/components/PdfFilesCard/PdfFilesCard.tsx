import React from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { BookUsage } from '@/repositories';
import { AppText, Card, ConfirmDialog, IconButton, ListRow } from '@/shared/ui';
import { usePdfFiles } from '../../hooks/usePdfFiles';
import { styles } from './PdfFilesCard.styles';

export interface PdfFilesCardProps {
  /** Per-book usage from the last read. */
  books: readonly BookUsage[];
}

/** Each ready book's PDF with its size and "Șterge PDF-ul"; nothing when no book has one. */
export function PdfFilesCard({ books }: PdfFilesCardProps) {
  const { t } = useTranslation();
  const pdfs = usePdfFiles(books);
  if (pdfs.rows.length === 0) {
    return null;
  }
  return (
    <View style={styles.root}>
      <AppText variant="caption" color="textMuted">
        {t('settings.storage.pdfs')}
      </AppText>
      <Card padded={false}>
        {pdfs.rows.map((row, index) => (
          <ListRow
            key={row.id}
            title={row.title}
            subtitle={row.size}
            divider={index < pdfs.rows.length - 1}
            trailing={
              <IconButton
                icon="trash"
                accessibilityLabel={t('settings.storage.removePdf', {
                  title: row.title,
                })}
                onPress={() => pdfs.ask(row)}
              />
            }
          />
        ))}
      </Card>
      <ConfirmDialog
        visible={pdfs.pending !== null}
        title={t('settings.storage.removePdfTitle', {
          title: pdfs.pending?.title ?? '',
        })}
        lines={pdfs.lines}
        confirm={{
          label: t('settings.storage.removePdfConfirm'),
          onPress: pdfs.confirm,
        }}
        cancel={{ label: t('settings.storage.cancel'), onPress: pdfs.cancel }}
      />
    </View>
  );
}
