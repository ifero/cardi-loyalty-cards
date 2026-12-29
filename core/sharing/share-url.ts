// Story 18.4: the public share URL. One place owns the base and the `#`: the token rides in the
// fragment, so it never reaches a server (Story 18.3 design §2.2).
export const SHARE_BASE_URL = 'https://cardiapp.eu/card/';

/** The custom-scheme link the app registers (Story 21.1's scheme `cardi`, Story 18.5). */
export const IMPORT_SCHEME_URL = 'cardi://card/import';

export const buildShareUrl = (token: string): string => `${SHARE_BASE_URL}#${token}`;

/**
 * The token carried in either link form the app accepts (Story 18.5) — the HTTPS share link
 * `https://cardiapp.eu/card/#<token>` or the custom scheme `cardi://card/import#<token>` — or
 * `null` when the URL is neither (or carries no token). Pure: no React, no platform APIs.
 */
export const tokenFromShareLink = (url: string): string | null => {
  const hashIndex = url.indexOf('#');
  if (hashIndex < 0) return null;
  const before = url.slice(0, hashIndex);
  // Another app may add tracking parameters to a link it forwards (Story 18.10).
  const page = before.split('?')[0];
  const token = url.slice(hashIndex + 1);
  if (!token) return null;

  const isHttps = page === SHARE_BASE_URL || page === SHARE_BASE_URL.slice(0, -1);
  const isScheme =
    before === IMPORT_SCHEME_URL ||
    before === `${IMPORT_SCHEME_URL}/` ||
    // expo-router hands a custom-scheme URL to `redirectSystemPath` as its path alone too.
    before === '/card/import';
  return isHttps || isScheme ? token : null;
};
