const pad = (value: number) => String(value).padStart(2, '0');

/**
 * When a backup was exported, in local time: "01.12.2026, 21:31". Built by hand: Hermes' `Intl`
 * isn't relied on (M3).
 */
export function formatBackupDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  const day = `${pad(date.getDate())}.${pad(date.getMonth() + 1)}.${date.getFullYear()}`;
  return `${day}, ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
