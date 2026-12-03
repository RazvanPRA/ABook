/** A non-empty string query param of a dev deep link (`abook://dev/pdf?file=…`), or `null`. */
export function stringParam(
  params: object | undefined,
  key: string,
): string | null {
  const value: unknown = params ? Reflect.get(params, key) : undefined;
  return typeof value === 'string' && value !== '' ? value : null;
}
