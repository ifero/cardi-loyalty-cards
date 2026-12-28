/**
 * Story 18.5: `app/+native-intent.tsx` is a thin re-export of the pure intent helper, so both
 * share-link forms reach the import route on cold start and warm launch.
 */
import { encodeShareToken } from '@/core/sharing';

import { redirectSystemPath } from '@/app/+native-intent';

describe('app/+native-intent redirectSystemPath', () => {
  const token = encodeShareToken({
    v: 1,
    n: 'Conad',
    b: '1234567890123',
    f: 'EAN13',
    i: 'conad',
    c: 'red'
  });

  it('routes the custom-scheme link to /card/import with the token', () => {
    expect(redirectSystemPath({ path: `cardi://card/import#${token}`, initial: true })).toBe(
      `/card/import?token=${encodeURIComponent(token)}`
    );
  });

  it('routes the HTTPS share link the same way', () => {
    expect(redirectSystemPath({ path: `https://cardiapp.eu/card/#${token}`, initial: false })).toBe(
      `/card/import?token=${encodeURIComponent(token)}`
    );
  });

  it('passes any other URL through', () => {
    expect(redirectSystemPath({ path: '/card/abc', initial: true })).toBe('/card/abc');
    expect(
      redirectSystemPath({ path: 'https://cardiapp.eu/privacy-policy.html', initial: true })
    ).toBe('https://cardiapp.eu/privacy-policy.html');
  });
});
