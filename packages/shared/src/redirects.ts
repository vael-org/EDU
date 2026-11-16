/** Placeholder origin: only used to tell whether a value stays on the site; never requested. */
const SAME_SITE = 'http://edu.invalid';

/**
 * The path to send a user to after sign-in, if `next` points to a page on this site; otherwise null.
 * Parsed as a URL instead of checked by prefix, so every form browsers read as another site is caught:
 * "//host", "/\host" ("\" counts as "/"), "/<tab>/host" (tabs and newlines are dropped), "https://host".
 * Returns the normalised path with its query and fragment.
 */
export function safeRedirectPath(next: unknown): string | null {
  if (typeof next !== 'string' || !next.startsWith('/')) return null;
  let url: URL;
  try {
    url = new URL(next, SAME_SITE);
  } catch {
    return null;
  }
  if (url.origin !== SAME_SITE) return null;
  return `${url.pathname}${url.search}${url.hash}`;
}
