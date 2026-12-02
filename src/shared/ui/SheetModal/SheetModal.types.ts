import type { PropsWithChildren } from 'react';

export type SheetModalProps = PropsWithChildren<{
  visible: boolean;
  /**
   * Already translated name of the backdrop that closes the sheet ("Închide"). Without it the
   * backdrop is hidden from screen readers: the sheet has its own cancel button (M8 step 9).
   */
  closeLabel?: string;
  onClose: () => void;
}>;
