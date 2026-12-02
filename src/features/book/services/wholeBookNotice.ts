import type { TFunction } from 'i18next';
import type { WholeBookNotice } from '@/services/tts';

/**
 * The whole book's notification, translated (M6 step 7; the low-battery line since M9). The voice's
 * name follows the title when given, so a kept book shows which Kokoro voice it is in (step 6c).
 */
export const wholeBookNotice = (
  t: TFunction,
  title: string,
  voiceName?: string,
): WholeBookNotice => ({
  title: voiceName ? `${title} · ${voiceName}` : title,
  working: t('book.prepare.notice.working'),
  waiting: t('book.prepare.notice.waiting'),
  lowBattery: t('book.prepare.notice.lowBattery'),
  channelName: t('book.prepare.notice.channel'),
});
