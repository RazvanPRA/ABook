import React from 'react';
import { View } from 'react-native';
import {
  AppText,
  BookCover,
  Card,
  Icon,
  ListRow,
  ProgressBar,
  SegmentedBar,
} from '@/shared/ui';
import { styles } from '../catalog.styles';
import { CatalogSection } from '../CatalogSection';
import { sample } from '../samples';

export function DisplaySection() {
  return (
    <CatalogSection title="Coperți, progres, rânduri">
      <View style={styles.row}>
        <BookCover
          id={sample.bookId}
          title={sample.title}
          author={sample.author}
          size="lg"
          accessibilityLabel={sample.coverLabel}
        />
        {sample.otherBookIds.map(id => (
          <BookCover key={id} id={id} title={id} accessibilityLabel={id} />
        ))}
      </View>
      <ProgressBar value={0.41} accessibilityLabel="Progres ascultare" />
      <ProgressBar value={1} tone="success" accessibilityLabel="Terminat" />
      <ProgressBar value={0.7} tone="info" accessibilityLabel="Fișiere PDF" />
      <SegmentedBar
        segments={[
          { key: 'pdf', value: 8.9, tone: 'info' },
          { key: 'text', value: 1.3, tone: 'accent' },
          { key: 'audio', value: 2.4, tone: 'success' },
          { key: 'models', value: 3, tone: 'muted' },
        ]}
        total={20}
        accessibilityLabel="Stocare: PDF 8,9 MB, text 1,3 MB, audio 2,4 MB, modele 3 MB"
      />
      <Card padded={false}>
        <ListRow
          title="Partea I"
          tone="muted"
          leading={<Icon name="check" color="success" />}
          trailing={<AppText color="textMuted">p. 1–21</AppText>}
          onPress={() => {}}
        />
        <ListRow
          title={sample.chapter}
          tone="active"
          leading={<Icon name="headphones" color="accent" />}
          trailing={<AppText color="accent">p. 22–43</AppText>}
          onPress={() => {}}
        />
        <ListRow
          title="Partea a III-a"
          divider={false}
          leading={<Icon name="circle" size="sm" color="textMuted" />}
          trailing={<AppText color="textMuted">p. 44–63</AppText>}
          onPress={() => {}}
        />
      </Card>
    </CatalogSection>
  );
}
