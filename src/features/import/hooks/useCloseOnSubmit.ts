import { useEffect, useRef } from 'react';

/** Calls `onClose` once `submitted` turns true while the screen is open (not if it opened so). */
export function useCloseOnSubmit(submitted: boolean, onClose: () => void) {
  const wasSubmitted = useRef(submitted);
  useEffect(() => {
    if (submitted && !wasSubmitted.current) {
      onClose();
    }
    wasSubmitted.current = submitted;
  }, [submitted, onClose]);
}
