// Story 18.8: the share-link decoder for the public web page (docs/card/index.html).
//
// The same v1 contract as the app's core/sharing/share-token.ts (Story 18.2): the token is
// base64url(UTF-8 JSON {v,n,b,f,i,c}) + "." + 8 lowercase hex CRC-32 of the base64url part.
// `f` and `i` are plain strings, never validated against today's vocabulary, so a card from a
// newer app survives here intact; unknown top-level keys are ignored.
//
// Plain ES5 in a tiny UMD wrapper: no build step, no module system required — the page loads
// it with a <script> tag and reads `window.CardShareToken`, and the Jest test runs the very
// same file in a vm context.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.CardShareToken = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var TOKEN_SEPARATOR = '.';
  var CHECKSUM_PATTERN = /^[0-9a-f]{8}$/;
  var BASE64URL_PATTERN = /^[A-Za-z0-9_-]+$/;
  var BASE64URL_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  var CRC32_POLYNOMIAL = 0xedb88320;

  /** The six formats the app knows (core/schemas/card.ts) and their bwip-js bcid. */
  var KNOWN_FORMATS = ['CODE128', 'EAN13', 'EAN8', 'QR', 'CODE39', 'UPCA'];
  var BWIPJS_BCD = {
    CODE128: 'code128',
    EAN13: 'ean13',
    EAN8: 'ean8',
    CODE39: 'code39',
    UPCA: 'upca',
    QR: 'qrcode'
  };

  /** The five frozen card colours (shared/theme/tokens.generated.ts). */
  var COLORS = {
    blue: '#0C3C84',
    red: '#E42424',
    green: '#0C843C',
    orange: '#FCCC0C',
    grey: '#0C84CC'
  };
  var DEFAULT_COLOR = 'grey';
  var INK = '#181824';
  var WHITE = '#FFFFFF';
  /** Story 21.1's one custom scheme — the only one the app registers. */
  var IMPORT_SCHEME_PREFIX = 'cardi://card/import#';

  /** Relative luminance, the same approximation and threshold as shared/theme/luminance.ts. */
  function getLuminance(hex) {
    var clean = hex.replace('#', '');
    var r = parseInt(clean.substring(0, 2), 16) / 255;
    var g = parseInt(clean.substring(2, 4), 16) / 255;
    var b = parseInt(clean.substring(4, 6), 16) / 255;
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }

  /** White on a dark field, ink on a light one — `getContrastForeground` in the app. */
  function getContrastForeground(backgroundHex) {
    return getLuminance(backgroundHex) < 0.5 ? WHITE : INK;
  }

  /** The "Open in Cardì" target: `cardi://card/import#<token>` (18.8 constraint, Story 21.1's scheme). */
  function buildImportUrl(token) {
    return IMPORT_SCHEME_PREFIX + token;
  }

  function isKnownBarcodeFormat(format) {
    return typeof format === 'string' && KNOWN_FORMATS.indexOf(format) !== -1;
  }

  var BASE64URL_VALUES = (function () {
    var values = new Int16Array(128);
    var index;
    for (index = 0; index < 128; index += 1) values[index] = -1;
    for (index = 0; index < BASE64URL_ALPHABET.length; index += 1) {
      values[BASE64URL_ALPHABET.charCodeAt(index)] = index;
    }
    return values;
  })();

  var CRC32_TABLE = (function () {
    var table = new Uint32Array(256);
    var index;
    var bit;
    var value;
    for (index = 0; index < 256; index += 1) {
      value = index;
      for (bit = 0; bit < 8; bit += 1) {
        value = (value & 1) === 1 ? (value >>> 1) ^ CRC32_POLYNOMIAL : value >>> 1;
      }
      table[index] = value >>> 0;
    }
    return table;
  })();

  function crc32Hex(value) {
    var crc = 0xffffffff;
    var index;
    var hex;
    for (index = 0; index < value.length; index += 1) {
      crc = CRC32_TABLE[(crc ^ value.charCodeAt(index)) & 0xff] ^ (crc >>> 8);
    }
    hex = ((crc ^ 0xffffffff) >>> 0).toString(16);
    while (hex.length < 8) hex = '0' + hex;
    return hex;
  }

  function base64UrlDecode(value) {
    var bytes = [];
    var index;
    var chunk;
    var a;
    var b;
    var c;
    var d;
    if (!BASE64URL_PATTERN.test(value) || value.length % 4 === 1) return null;
    for (index = 0; index < value.length; index += 4) {
      chunk = value.slice(index, index + 4);
      a = BASE64URL_VALUES[chunk.charCodeAt(0)];
      b = BASE64URL_VALUES[chunk.charCodeAt(1)];
      c = chunk.length > 2 ? BASE64URL_VALUES[chunk.charCodeAt(2)] : undefined;
      d = chunk.length > 3 ? BASE64URL_VALUES[chunk.charCodeAt(3)] : undefined;
      if (a < 0 || b < 0 || c === -1 || d === -1) return null;
      bytes.push((a << 2) | (b >> 4));
      if (c !== undefined) bytes.push(((b & 15) << 4) | (c >> 2));
      if (d !== undefined) bytes.push((((c || 0) & 3) << 6) | d);
    }
    return bytes;
  }

  /** Strict UTF-8 decode: null on any invalid sequence. */
  function utf8Decode(bytes) {
    var chars = [];
    var index = 0;
    var first;
    var extra;
    var code;
    var step;
    var byte;
    while (index < bytes.length) {
      first = bytes[index];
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
      for (step = 1; step <= extra; step += 1) {
        byte = bytes[index + step];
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
  }

  /**
   * Decodes a share token. Never throws: every failure is a typed result
   * `{ ok: false, reason }` with the same four reasons as the app.
   */
  function decodeShareToken(token) {
    if (typeof token !== 'string') return { ok: false, reason: 'malformed-base64' };
    var parts = token.split(TOKEN_SEPARATOR);
    if (parts.length !== 2) return { ok: false, reason: 'malformed-base64' };
    var encoded = parts[0];
    var checksum = parts[1];
    var bytes = base64UrlDecode(encoded);
    if (bytes === null) return { ok: false, reason: 'malformed-base64' };
    if (!CHECKSUM_PATTERN.test(checksum) || checksum !== crc32Hex(encoded)) {
      return { ok: false, reason: 'checksum-mismatch' };
    }

    var json = utf8Decode(bytes);
    if (json === null) return { ok: false, reason: 'malformed-base64' };

    var parsed;
    try {
      parsed = JSON.parse(json);
    } catch (error) {
      return { ok: false, reason: 'malformed-base64' };
    }
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      return { ok: false, reason: 'malformed-base64' };
    }

    if (!('v' in parsed)) return { ok: false, reason: 'missing-field' };
    if (typeof parsed.v !== 'number') return { ok: false, reason: 'missing-field' };
    if (parsed.v !== 1) return { ok: false, reason: 'unsupported-version' };
    if (
      typeof parsed.n !== 'string' ||
      typeof parsed.b !== 'string' ||
      typeof parsed.f !== 'string'
    ) {
      return { ok: false, reason: 'missing-field' };
    }
    if (!('i' in parsed) || (parsed.i !== null && typeof parsed.i !== 'string')) {
      return { ok: false, reason: 'missing-field' };
    }
    if (!('c' in parsed) || (parsed.c !== null && typeof parsed.c !== 'string')) {
      return { ok: false, reason: 'missing-field' };
    }

    return {
      ok: true,
      payload: { v: 1, n: parsed.n, b: parsed.b, f: parsed.f, i: parsed.i, c: parsed.c }
    };
  }

  return {
    KNOWN_BARCODE_FORMATS: KNOWN_FORMATS,
    isKnownBarcodeFormat: isKnownBarcodeFormat,
    BWIPJS_FORMAT_MAP: BWIPJS_BCD,
    CARD_COLORS: COLORS,
    DEFAULT_CARD_COLOR: DEFAULT_COLOR,
    getContrastForeground: getContrastForeground,
    buildImportUrl: buildImportUrl,
    decodeShareToken: decodeShareToken
  };
});
