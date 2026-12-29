import { encodeShareToken } from '@/core/sharing';

import { IMPORT_ROUTE, redirectSystemPath } from './share-intent';

describe('redirectSystemPath (Story 18.5)', () => {
  const token = encodeShareToken({
    v: 1,
    n: 'Bar Sport',
    b: '1234567890123',
    f: 'EAN13',
    i: null,
    c: 'green'
  });

  it('rewrites the custom-scheme link to the import route with the token', () => {
    expect(redirectSystemPath({ path: `cardi://card/import#${token}`, initial: true })).toBe(
      `${IMPORT_ROUTE}?token=${encodeURIComponent(token)}`
    );
  });

  it('rewrites the HTTPS share link the same way', () => {
    expect(redirectSystemPath({ path: `https://cardiapp.eu/card/#${token}`, initial: false })).toBe(
      `${IMPORT_ROUTE}?token=${encodeURIComponent(token)}`
    );
  });

  it('keeps the token of an HTTPS link that another app added parameters to', () => {
    expect(
      redirectSystemPath({ path: `https://cardiapp.eu/card/?fbclid=1#${token}`, initial: true })
    ).toBe(`${IMPORT_ROUTE}?token=${encodeURIComponent(token)}`);
  });

  it.each(['', '#', '?fbclid=1', 'index.html'])(
    'sends a share-page URL without a token (/card/%s) to the import screen',
    (rest) => {
      expect(redirectSystemPath({ path: `https://cardiapp.eu/card/${rest}`, initial: true })).toBe(
        IMPORT_ROUTE
      );
    }
  );

  it('passes any other URL through untouched', () => {
    expect(redirectSystemPath({ path: '/cards', initial: true })).toBe('/cards');
    expect(redirectSystemPath({ path: 'https://cardiapp.eu/cards', initial: true })).toBe(
      'https://cardiapp.eu/cards'
    );
    expect(redirectSystemPath({ path: 'https://cardiapp.eu/', initial: true })).toBe(
      'https://cardiapp.eu/'
    );
    expect(redirectSystemPath({ path: 'myloyaltycards://card/import#x', initial: true })).toBe(
      'myloyaltycards://card/import#x'
    );
  });

  it('leaves an import route that already carries a token alone', () => {
    expect(redirectSystemPath({ path: `/card/import?token=${token}`, initial: false })).toBe(
      `/card/import?token=${token}`
    );
  });
});
