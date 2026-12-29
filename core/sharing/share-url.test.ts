import { decodeShareToken, encodeShareToken } from './share-token';
import { IMPORT_SCHEME_URL, SHARE_BASE_URL, buildShareUrl, tokenFromShareLink } from './share-url';

describe('share-url', () => {
  it('pins the public base URL and the custom-scheme URL', () => {
    expect(SHARE_BASE_URL).toBe('https://cardiapp.eu/card/');
    expect(IMPORT_SCHEME_URL).toBe('cardi://card/import');
  });

  it('puts the token in the fragment, never the path or query', () => {
    expect(buildShareUrl('abc.12345678')).toBe('https://cardiapp.eu/card/#abc.12345678');
  });

  it('round-trips an encoded payload through the URL fragment', () => {
    const token = encodeShareToken({
      v: 1,
      n: 'Bar Sport',
      b: '1234567890123',
      f: 'EAN13',
      i: null,
      c: 'green'
    });
    const url = buildShareUrl(token);
    expect(url.startsWith('https://cardiapp.eu/card/#')).toBe(true);
    const fragment = url.slice(url.indexOf('#') + 1);
    expect(decodeShareToken(fragment)).toEqual({
      ok: true,
      payload: { v: 1, n: 'Bar Sport', b: '1234567890123', f: 'EAN13', i: null, c: 'green' }
    });
  });
});

describe('tokenFromShareLink (Story 18.5)', () => {
  it('reads the token from the HTTPS share link', () => {
    expect(tokenFromShareLink('https://cardiapp.eu/card/#tok.12345678')).toBe('tok.12345678');
    expect(tokenFromShareLink('https://cardiapp.eu/card#tok.12345678')).toBe('tok.12345678');
  });

  it('reads the token from the custom-scheme link, with or without its trailing slash', () => {
    expect(tokenFromShareLink('cardi://card/import#tok.12345678')).toBe('tok.12345678');
    expect(tokenFromShareLink('cardi://card/import/#tok.12345678')).toBe('tok.12345678');
    expect(tokenFromShareLink('/card/import#tok.12345678')).toBe('tok.12345678');
  });

  it('returns null for anything else', () => {
    expect(tokenFromShareLink('https://cardiapp.eu/')).toBeNull();
    expect(tokenFromShareLink('https://example.com/card/#tok')).toBeNull();
    expect(tokenFromShareLink('https://cardiapp.eu/card/other#tok')).toBeNull();
    expect(tokenFromShareLink('cardi://other#tok')).toBeNull();
    expect(tokenFromShareLink('myloyaltycards://card/import#tok')).toBeNull();
    expect(tokenFromShareLink('https://cardiapp.eu/card/#')).toBeNull();
    expect(tokenFromShareLink('https://cardiapp.eu/card/')).toBeNull();
    expect(tokenFromShareLink('/card/import?token=abc')).toBeNull();
  });
});
