import type { TFunction } from 'i18next';
import type { WholeBookNotice } from '@/services/tts';

/** The whole book's notification, translated (M6 step 7; the low-battery line since M9). */
export const wholeBookNotice = (
  t: TFunction,
  title: string,
): WholeBookNotice => ({
  title,
  working: t('book.prepare.notice.working'),
  waiting: t('book.prepare.notice.waiting'),
  lowBattery: t('book.prepare.notice.lowBattery'),
  channelName: t('book.prepare.notice.channel'),
});
