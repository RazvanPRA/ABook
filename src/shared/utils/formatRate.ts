/** "0.75×", "1.0×": at least one decimal, as in the mockup. */
export function formatRate(rate: number): string {
  const text = String(Number(rate.toFixed(2)));
  return `${text.includes('.') ? text : `${text}.0`}×`;
}
