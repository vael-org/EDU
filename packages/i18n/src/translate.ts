/** A message catalog: nested objects of strings. */
export type Catalog = { [key: string]: string | Catalog };

/**
 * Tiny interpolating lookup: translate(messages.en, 'auth.otpSentTo', { destination }).
 * When `count` is 1 (a number, or already formatted as the text "1") and a `<key>_one` message exists,
 * that singular form is used ("1 cursus", not "1 cursussen").
 */
export function translate(dict: Catalog, key: string, vars?: Record<string, string | number>): string {
  const isOne = vars?.count !== undefined && String(vars.count).trim() === '1';
  const singular = isOne ? lookup(dict, `${key}_one`) : undefined;
  const value = typeof singular === 'string' ? singular : lookup(dict, key);
  if (typeof value !== 'string') return key;
  return vars ? value.replace(/\{\{(\w+)\}\}/g, (_, k: string) => String(vars[k] ?? '')) : value;
}

function lookup(dict: Catalog, key: string): unknown {
  return key.split('.').reduce<unknown>(
    (node, part) => (node && typeof node === 'object' ? (node as Record<string, unknown>)[part] : undefined),
    dict,
  );
}
