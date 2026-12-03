import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { LIBRARIES, NOTICES } from '../model/generated/licenses';
import type { NoticeId } from '../model/licenses';

export interface LicenseEntry {
  key: string;
  /** Already translated: "Inter", "pdfjs-dist 6.5.438 · Apache-2.0". */
  title: string;
  /** The licence text; `null` when the package ships none. */
  text: string | null;
}

export interface LicenseSection {
  title: string;
  data: LicenseEntry[];
}

const FONTS: ReadonlySet<NoticeId> = new Set(['inter', 'spaceGrotesk']);

/** The "Licențe" page: the voices, the fonts, then every direct dependency of the app. */
export function useLicenseSections(): LicenseSection[] {
  const { t } = useTranslation();
  return useMemo(() => {
    const notice = (id: NoticeId, text: string): LicenseEntry => ({
      key: id,
      title: t(`settings.licenses.${id}`),
      text,
    });
    const voices = NOTICES.filter(({ id }) => !FONTS.has(id));
    const fonts = NOTICES.filter(({ id }) => FONTS.has(id));
    return [
      {
        title: t('settings.licenses.voicesSection'),
        data: voices.map(({ id, text }) => notice(id, text)),
      },
      {
        title: t('settings.licenses.fontsSection'),
        data: fonts.map(({ id, text }) => notice(id, text)),
      },
      {
        title: t('settings.licenses.librariesSection'),
        data: LIBRARIES.map(({ name, version, license, text }) => ({
          key: name,
          title: t('settings.licenses.library', { name, version, license }),
          text,
        })),
      },
    ];
  }, [t]);
}
