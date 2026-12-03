import type { PropsWithChildren } from 'react';

export type SectionProps = PropsWithChildren<{
  /** Already translated; shown as an overline ("CUPRINS", "VOCE") and announced as a header. */
  title: string;
}>;
