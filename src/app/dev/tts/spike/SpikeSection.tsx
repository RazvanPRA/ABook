import React from 'react';
import { View } from 'react-native';
import { AppText, Button, ChipGroup } from '@/shared/ui';
import { CatalogSection } from '../../CatalogSection';
import { styles } from '../../catalog.styles';
import {
  SPIKE_THREADS,
  useSpikeChoices,
  type SpikeDefaults,
} from './useSpikeChoices';
import { useTtsSpike } from './useTtsSpike';

type SpikeSectionProps = { defaults: SpikeDefaults; autoRun: string | null };

const options = <T extends string>(
  values: readonly T[],
  label: (value: T) => string = value => value,
) => values.map(value => ({ value, label: label(value) }));

/** M6 step 2: neural model timings on sentences of an imported book (debug, Android). */
export function SpikeSection({ defaults, autoRun }: SpikeSectionProps) {
  const choices = useSpikeChoices(defaults);
  const spike = useTtsSpike(choices, autoRun);
  const { books, models, speakers, chosen, choose } = choices;
  const title = (id: string) =>
    books.find(b => b.id === id)?.title.slice(0, 24) ?? id;
  const speakerName = (sid: string) =>
    speakers.find(s => String(s.sid) === sid)?.name ?? sid;
  return (
    <CatalogSection title={`Voce neurală · spike (${models.length} modele)`}>
      <ChipGroup
        accessibilityLabel="Carte"
        options={options(
          books.map(b => b.id),
          title,
        )}
        value={chosen.bookId}
        onChange={choose.setBookId}
      />
      <ChipGroup
        accessibilityLabel="Model"
        options={options(models)}
        value={chosen.modelId}
        onChange={choose.setModelId}
      />
      <ChipGroup
        accessibilityLabel="Fire"
        options={options(SPIKE_THREADS, v => `${v} fire`)}
        value={chosen.threads}
        onChange={choose.setThreads}
      />
      <ChipGroup
        accessibilityLabel="Vorbitor"
        options={options(
          speakers.map(s => String(s.sid)),
          speakerName,
        )}
        value={chosen.speakerId}
        onChange={choose.setSpeakerId}
      />
      <View style={styles.row}>
        <Button
          label="20 fraze"
          disabled={!spike.ready || spike.busy}
          onPress={spike.run}
        />
        <Button
          label="Ascultă"
          variant="secondary"
          disabled={!spike.ready || spike.busy}
          onPress={spike.play}
        />
        <Button label="Stop" variant="ghost" onPress={spike.stop} />
      </View>
      <AppText variant="caption" testID="tts-spike-report">
        {spike.busy ? 'rulează…' : spike.lines.join('\n')}
      </AppText>
    </CatalogSection>
  );
}
