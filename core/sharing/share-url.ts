// Story 18.4: the public share URL. One place owns the base and the `#`: the token rides in the
// fragment, so it never reaches a server (Story 18.3 design §2.2).
export const SHARE_BASE_URL = 'https://cardiapp.eu/card/';

export function buildShareUrl(token: string): string {
  return `${SHARE_BASE_URL}#${token}`;
}
