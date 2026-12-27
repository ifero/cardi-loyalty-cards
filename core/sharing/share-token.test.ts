import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { crc32Hex } from './crc32';
import { decodeShareToken, encodeShareToken, type SharePayloadV1 } from './share-token';

const FIXTURE = join(__dirname, '..', '..', 'test-fixtures', 'share-link-v1.json');

/** base64url of ASCII JSON, the way the browser page and Hermes must produce it. */
const toBase64Url = (text: string): string =>
  btoa(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

const tokenFromJson = (json: string): string => {
  const encoded = toBase64Url(json);
  return `${encoded}.${crc32Hex(encoded)}`;
};

const base: SharePayloadV1 = {
  v: 1,
  n: 'Conad Card',
  b: '1234567890123',
  f: 'EAN13',
  i: 'conad',
  c: 'green'
};

describe('share token codec (Story 18.2)', () => {
  it('round-trips every field, including null brand and colour and a 50-character name', () => {
    const payloads: SharePayloadV1[] = [
      base,
      { v: 1, n: 'Bar Sport', b: '9876543210987', f: 'CODE128', i: null, c: null },
      { v: 1, n: 'x'.repeat(50), b: '4006381333931', f: 'EAN13', i: null, c: 'red' },
      { v: 1, n: 'Caffè Mercato', b: '12345678', f: 'EAN8', i: 'caffè', c: null }
    ];
    for (const payload of payloads) {
      const token = encodeShareToken(payload);
      expect(decodeShareToken(token)).toEqual({ ok: true, payload });
      expect(token.split('.')).toHaveLength(2);
      expect(token.split('.')[1]).toMatch(/^[0-9a-f]{8}$/);
    }
  });

  it('puts the keys in compact order with nulls present', () => {
    const nulls: SharePayloadV1 = {
      v: 1,
      n: 'Bar Sport',
      b: '9876543210987',
      f: 'CODE128',
      i: null,
      c: null
    };
    const encoded = encodeShareToken(nulls).split('.')[0] ?? '';
    const json = atob(
      encoded.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (encoded.length % 4)) % 4)
    );
    expect(json).toBe(
      '{"v":1,"n":"Bar Sport","b":"9876543210987","f":"CODE128","i":null,"c":null}'
    );
  });

  it('keeps unknown brand, format and top-level keys tolerant', () => {
    const token = tokenFromJson(
      JSON.stringify({
        v: 1,
        n: 'Future Card',
        b: '1234',
        f: 'PDF417',
        i: 'brand-future',
        c: null,
        z: true
      })
    );
    expect(decodeShareToken(token)).toEqual({
      ok: true,
      payload: { v: 1, n: 'Future Card', b: '1234', f: 'PDF417', i: 'brand-future', c: null }
    });
  });

  it('reports malformed base64 without throwing', () => {
    const good = encodeShareToken(base);
    const checksum = good.split('.')[1];
    expect(decodeShareToken('')).toEqual({ ok: false, reason: 'malformed-base64' });
    expect(decodeShareToken(`not valid!!.${checksum}`)).toEqual({
      ok: false,
      reason: 'malformed-base64'
    });
    expect(decodeShareToken(`abcde.${checksum}`)).toEqual({
      ok: false,
      reason: 'malformed-base64'
    });
    expect(decodeShareToken(good.slice(0, good.indexOf('.')))).toEqual({
      ok: false,
      reason: 'malformed-base64'
    });
  });

  it('reports a checksum mismatch and invalid UTF-8', () => {
    const good = encodeShareToken(base);
    const [encoded, checksum] = good.split('.');
    const flipped = checksum === '00000000' ? '00000001' : '00000000';
    expect(decodeShareToken(`${encoded}.${flipped}`)).toEqual({
      ok: false,
      reason: 'checksum-mismatch'
    });
    expect(decodeShareToken(`${encoded}.xyz`)).toEqual({ ok: false, reason: 'checksum-mismatch' });

    const invalidUtf8 = btoa(String.fromCharCode(0xff, 0xfe))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');
    expect(decodeShareToken(`${invalidUtf8}.${crc32Hex(invalidUtf8)}`)).toEqual({
      ok: false,
      reason: 'malformed-base64'
    });
  });

  it('round-trips 2-, 3- and 4-byte UTF-8 in the name', () => {
    for (const name of ['Caffè €10', '中国卡', 'Card 😀']) {
      const payload: SharePayloadV1 = { v: 1, n: name, b: '1', f: 'EAN13', i: null, c: null };
      expect(decodeShareToken(encodeShareToken(payload))).toEqual({ ok: true, payload });
    }
  });

  it('rejects invalid UTF-8 byte sequences', () => {
    const cases = [
      [0xc0, 0x80],
      [0xed, 0xa0, 0x80],
      [0xf4, 0x90, 0x80, 0x80],
      [0xe2, 0x82],
      [0x80]
    ];
    for (const bytes of cases) {
      const encoded = btoa(String.fromCharCode(...bytes))
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+$/, '');
      expect(decodeShareToken(`${encoded}.${crc32Hex(encoded)}`)).toEqual({
        ok: false,
        reason: 'malformed-base64'
      });
    }
  });

  it('reports a non-JSON payload as malformed base64', () => {
    expect(decodeShareToken(tokenFromJson('{oops'))).toEqual({
      ok: false,
      reason: 'malformed-base64'
    });
    expect(decodeShareToken(tokenFromJson('[1,2]'))).toEqual({
      ok: false,
      reason: 'malformed-base64'
    });
  });

  it('reports an unsupported version', () => {
    expect(decodeShareToken(tokenFromJson('{"v":2}'))).toEqual({
      ok: false,
      reason: 'unsupported-version'
    });
  });

  it('reports a missing required field', () => {
    const cases = [
      '{"n":"x","b":"1","f":"EAN13","i":null,"c":null}',
      '{"v":1,"b":"1","f":"EAN13","i":null,"c":null}',
      '{"v":1,"n":"x","f":"EAN13","i":null,"c":null}',
      '{"v":1,"n":"x","b":"1","i":null,"c":null}',
      '{"v":1,"n":"x","b":"1","f":"EAN13","c":null}',
      '{"v":1,"n":"x","b":"1","f":"EAN13","i":null}',
      '{"v":1,"n":5,"b":"1","f":"EAN13","i":null,"c":null}',
      '{"v":1,"n":"x","b":"1","f":"EAN13","i":7,"c":null}',
      // A wrong-typed `v` is a broken token, not a newer version.
      '{"v":"1","n":"x","b":"1","f":"EAN13","i":null,"c":null}',
      '{"v":null,"n":"x","b":"1","f":"EAN13","i":null,"c":null}'
    ];
    for (const json of cases) {
      expect(decodeShareToken(tokenFromJson(json))).toEqual({ ok: false, reason: 'missing-field' });
    }
  });

  it('matches the cross-platform fixture byte-for-byte', () => {
    const fixture = JSON.parse(readFileSync(FIXTURE, 'utf8')) as {
      pairs: { payload: SharePayloadV1; token: string }[];
    };
    expect(fixture.pairs.length).toBeGreaterThanOrEqual(4);
    for (const { payload, token } of fixture.pairs) {
      expect(encodeShareToken(payload)).toBe(token);
      expect(decodeShareToken(token)).toEqual({ ok: true, payload });
    }
    expect(fixture.pairs.some((pair) => pair.payload.i === 'brand-future')).toBe(true);
    expect(fixture.pairs.some((pair) => pair.payload.f === 'PDF417')).toBe(true);
  });
});
