import { decodeShareToken, encodeShareToken } from './share-token';
import { SHARE_BASE_URL, buildShareUrl } from './share-url';

describe('share-url', () => {
  it('pins the public base URL', () => {
    expect(SHARE_BASE_URL).toBe('https://cardiapp.eu/card/');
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
