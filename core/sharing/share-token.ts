// Story 18.2: the share-link payload codec — the contract between the app (18.4, 18.5), the
// public web page (18.8) and any future platform.
//
// Payload v1 is compact JSON with every key present (`null`, never omitted): `v` (1), `n` name,
// `b` barcode value, `f` barcode format, `i` brandId or null, `c` colour key or null. The token
// is `base64url(UTF-8 JSON)` + `.` + the CRC-32 checksum as 8 lowercase hex characters, and it
// rides in the fragment of `https://cardiapp.eu/card/#<token>`.
//
// `f` and `i` are carried, and decoded, as plain strings — never validated against the current
// enum or brand catalogue — so a card from a newer app survives here intact (18.6, 18.7).
// Unknown top-level keys are ignored, not rejected.
//
// Plain TypeScript only: no React, no crypto/compression library, no Buffer/TextEncoder — the
// identical module must run in Hermes, Node/Jest and a plain browser (Story 16.15).
import { crc32Hex } from './crc32';

export interface SharePayloadV1 {
  v: 1;
  /** Card name, up to 50 characters. */
  n: string;
  /** Barcode value exactly as carried by the card. */
  b: string;
  /** Barcode format, a plain string — not validated against today's vocabulary. */
  f: string;
  /** Brand id or null (custom card); a plain string, not validated against the catalogue. */
  i: string | null;
  /** Colour key or null; a plain string. */
  c: string | null;
}

export type ShareDecodeFailureReason =
  | 'malformed-base64'
  | 'checksum-mismatch'
  | 'unsupported-version'
  | 'missing-field';

export type ShareDecodeResult =
  | { ok: true; payload: SharePayloadV1 }
  | { ok: false; reason: ShareDecodeFailureReason };

const TOKEN_SEPARATOR = '.';
const CHECKSUM_PATTERN = /^[0-9a-f]{8}$/;
const BASE64URL_PATTERN = /^[A-Za-z0-9_-]+$/;

const BASE64URL_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

const BASE64URL_VALUES = (() => {
  const values = new Int16Array(128).fill(-1);
  for (let index = 0; index < BASE64URL_ALPHABET.length; index += 1) {
    values[BASE64URL_ALPHABET.charCodeAt(index)] = index;
  }
  return values;
})();

const utf8Encode = (value: string): number[] => {
  const bytes: number[] = [];
  for (let index = 0; index < value.length; index += 1) {
    let code = value.charCodeAt(index);
    if (code >= 0xd800 && code <= 0xdbff) {
      const next = value.charCodeAt(index + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        code = 0x10000 + ((code - 0xd800) << 10) + (next - 0xdc00);
        index += 1;
      } else {
        code = 0xfffd;
      }
    } else if (code >= 0xdc00 && code <= 0xdfff) {
      code = 0xfffd;
    }

    if (code < 0x80) bytes.push(code);
    else if (code < 0x800) bytes.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
    else if (code < 0x10000)
      bytes.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
    else
      bytes.push(
        0xf0 | (code >> 18),
        0x80 | ((code >> 12) & 0x3f),
        0x80 | ((code >> 6) & 0x3f),
        0x80 | (code & 0x3f)
      );
  }
  return bytes;
};

/** Strict UTF-8 decode: null on any invalid sequence (no replacement characters). */
const utf8Decode = (bytes: number[]): string | null => {
  const chars: string[] = [];
  let index = 0;
  while (index < bytes.length) {
    const first = bytes[index] ?? 0;
    let extra: number;
    let code: number;
    if (first < 0x80) {
      extra = 0;
      code = first;
    } else if ((first & 0xe0) === 0xc0) {
      extra = 1;
      code = first & 0x1f;
    } else if ((first & 0xf0) === 0xe0) {
      extra = 2;
      code = first & 0x0f;
    } else if ((first & 0xf8) === 0xf0) {
      extra = 3;
      code = first & 0x07;
    } else {
      return null;
    }
    for (let step = 1; step <= extra; step += 1) {
      const byte = bytes[index + step];
      if (byte === undefined || (byte & 0xc0) !== 0x80) return null;
      code = (code << 6) | (byte & 0x3f);
    }
    if (
      (extra === 1 && code < 0x80) ||
      (extra === 2 && code < 0x800) ||
      (extra === 3 && (code < 0x10000 || code > 0x10ffff)) ||
      (code >= 0xd800 && code <= 0xdfff)
    ) {
      return null;
    }
    chars.push(String.fromCodePoint(code));
    index += extra + 1;
  }
  return chars.join('');
};

const base64UrlEncode = (bytes: number[]): string => {
  let out = '';
  for (let index = 0; index < bytes.length; index += 3) {
    const a = bytes[index] ?? 0;
    const b = bytes[index + 1];
    const c = bytes[index + 2];
    out += BASE64URL_ALPHABET[a >> 2];
    out += BASE64URL_ALPHABET[((a & 3) << 4) | ((b ?? 0) >> 4)];
    if (b !== undefined) out += BASE64URL_ALPHABET[((b & 15) << 2) | ((c ?? 0) >> 6)];
    if (c !== undefined) out += BASE64URL_ALPHABET[c & 63];
  }
  return out;
};

/** RFC 4648 §5 base64url (no padding); null for any character or length it cannot decode. */
const base64UrlDecode = (value: string): number[] | null => {
  if (!BASE64URL_PATTERN.test(value) || value.length % 4 === 1) return null;
  const bytes: number[] = [];
  for (let index = 0; index < value.length; index += 4) {
    const chunk = value.slice(index, index + 4);
    const values = [...chunk].map((char) => BASE64URL_VALUES[char.charCodeAt(0)] ?? -1);
    if (values.includes(-1)) return null;
    const [a = 0, b = 0, c, d] = values;
    bytes.push((a << 2) | (b >> 4));
    if (c !== undefined) bytes.push(((b & 15) << 4) | (c >> 2));
    if (d !== undefined) bytes.push((((c ?? 0) & 3) << 6) | d);
  }
  return bytes;
};

/** Encodes a share payload as its token: `base64url(JSON)` + `.` + 8-hex CRC-32. */
export const encodeShareToken = (payload: SharePayloadV1): string => {
  const json = JSON.stringify({
    v: 1,
    n: payload.n,
    b: payload.b,
    f: payload.f,
    i: payload.i,
    c: payload.c
  });
  const encoded = base64UrlEncode(utf8Encode(json));
  return `${encoded}${TOKEN_SEPARATOR}${crc32Hex(encoded)}`;
};

/** Decodes a share token. Never throws: every failure is a typed result. */
export const decodeShareToken = (token: string): ShareDecodeResult => {
  const parts = token.split(TOKEN_SEPARATOR);
  if (parts.length !== 2) return { ok: false, reason: 'malformed-base64' };
  const [encoded = '', checksum = ''] = parts;
  const bytes = base64UrlDecode(encoded);
  if (bytes === null) return { ok: false, reason: 'malformed-base64' };
  if (!CHECKSUM_PATTERN.test(checksum) || checksum !== crc32Hex(encoded)) {
    return { ok: false, reason: 'checksum-mismatch' };
  }

  const json = utf8Decode(bytes);
  if (json === null) return { ok: false, reason: 'malformed-base64' };

  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    return { ok: false, reason: 'malformed-base64' };
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return { ok: false, reason: 'malformed-base64' };
  }
  const record = parsed as Record<string, unknown>;

  if (!('v' in record)) return { ok: false, reason: 'missing-field' };
  if (typeof record.v !== 'number') return { ok: false, reason: 'missing-field' };
  if (record.v !== 1) return { ok: false, reason: 'unsupported-version' };
  if (
    typeof record.n !== 'string' ||
    typeof record.b !== 'string' ||
    typeof record.f !== 'string'
  ) {
    return { ok: false, reason: 'missing-field' };
  }
  if (!('i' in record) || (record.i !== null && typeof record.i !== 'string')) {
    return { ok: false, reason: 'missing-field' };
  }
  if (!('c' in record) || (record.c !== null && typeof record.c !== 'string')) {
    return { ok: false, reason: 'missing-field' };
  }

  return {
    ok: true,
    payload: { v: 1, n: record.n, b: record.b, f: record.f, i: record.i, c: record.c }
  };
};
