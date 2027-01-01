/**
 * The public share page (Story 18.8): `docs/card/index.html`, its plain-JS decoder
 * (`share-token.js`) and its vendored bwip-js bundle.
 *
 * Two layers: the decoder is the app codec's twin (Story 18.2 contract — the fixture tokens must
 * decode byte-for-byte, every failure class included), and the page itself is run in jsdom for
 * each state the design 18.3 §2.9 names: valid cards in all six formats, unknown format, unknown
 * brand, corrupt/truncated/version-mismatched tokens, language and the error pages.
 */
import fs from 'node:fs';
import path from 'node:path';
import { TextDecoder, TextEncoder } from 'node:util';
import vm from 'node:vm';

import type { JSDOM as JSDOMType } from 'jsdom';
import type { ConstructorOptions } from 'jsdom';

import { encodeShareToken, type SharePayloadV1 } from '@/core/sharing';

/**
 * jsdom 20's whatwg-url needs TextEncoder, which this Jest environment does not provide. The
 * polyfill has to run before the module is required, so the import is lazy.
 */
type JSDOMConstructor = new (html?: string, options?: ConstructorOptions) => JSDOMType;
let JSDOMCtor: JSDOMConstructor | undefined;
const loadJSDOM = (): JSDOMConstructor => {
  if (!JSDOMCtor) {
    const globals = globalThis as { TextEncoder?: unknown; TextDecoder?: unknown };
    globals.TextEncoder = globals.TextEncoder ?? TextEncoder;
    globals.TextDecoder = globals.TextDecoder ?? TextDecoder;
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    JSDOMCtor = (require('jsdom') as { JSDOM: JSDOMConstructor }).JSDOM;
  }
  return JSDOMCtor;
};

const repoRoot = path.resolve(__dirname, '..');
const read = (...segments: string[]): string =>
  fs.readFileSync(path.join(repoRoot, ...segments), 'utf8');

interface DecodeSuccess {
  ok: true;
  payload: SharePayloadV1;
}
interface DecodeFailure {
  ok: false;
  reason: 'malformed-base64' | 'checksum-mismatch' | 'unsupported-version' | 'missing-field';
}
type DecodeResult = DecodeSuccess | DecodeFailure;

interface ShareTokenApi {
  KNOWN_BARCODE_FORMATS: string[];
  isKnownBarcodeFormat(format: string): boolean;
  BWIPJS_FORMAT_MAP: Record<string, string>;
  CARD_COLORS: Record<string, string>;
  DEFAULT_CARD_COLOR: string;
  getContrastForeground(backgroundHex: string): string;
  buildImportUrl(token: string): string;
  decodeShareToken(token: string): DecodeResult;
}

const loadShareToken = (): ShareTokenApi => {
  const context: Record<string, unknown> = {};
  vm.runInNewContext(read('docs', 'card', 'share-token.js'), context);
  return context.CardShareToken as ShareTokenApi;
};

const shareToken = loadShareToken();

interface CardBrandEntry {
  name: string;
  color: string;
  logo: string;
}
type CardBrands = Record<string, CardBrandEntry>;

const loadCardBrands = (): CardBrands => {
  const context: Record<string, unknown> = {};
  vm.runInNewContext(read('docs', 'card', 'brands.js'), context);
  return context.CardBrands as CardBrands;
};

const cardBrands = loadCardBrands();

/** Independent CRC-32 so the test's own tokens do not lean on the decoder under test. */
const crc32Hex = (value: string): string => {
  let crc = 0xffffffff;
  for (let index = 0; index < value.length; index += 1) {
    crc ^= value.charCodeAt(index);
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc & 1) === 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
    }
  }
  return ((crc ^ 0xffffffff) >>> 0).toString(16).padStart(8, '0');
};

/** A token for an arbitrary JSON body (valid checksum, whatever the body says). */
const tokenFromJson = (json: string): string => {
  const encoded = Buffer.from(json, 'utf8').toString('base64url');
  return `${encoded}.${crc32Hex(encoded)}`;
};

interface Fixture {
  pairs: { payload: SharePayloadV1; token: string }[];
}
const fixtures = JSON.parse(read('test-fixtures', 'share-link-v1.json')) as Fixture;

interface BarcodeCall {
  canvasId: string;
  [key: string]: unknown;
}

interface MountOptions {
  storedLanguage?: string;
  navigatorLanguage?: string;
  brands?: CardBrands;
}

const mount = (hash: string, options: MountOptions = {}) => {
  const html = read('docs', 'card', 'index.html');
  const url = `https://cardiapp.eu/card/${hash}`;
  const JSDOM = loadJSDOM();
  const dom = new JSDOM(html, { url, runScripts: 'outside-only', pretendToBeVisual: true });
  const { window } = dom;

  if (options.storedLanguage !== undefined) {
    window.localStorage.setItem('mlc-landing-language', options.storedLanguage);
  }
  if (options.navigatorLanguage !== undefined) {
    Object.defineProperty(window.navigator, 'language', {
      value: options.navigatorLanguage,
      configurable: true
    });
  }

  window.eval(read('docs', 'card', 'share-token.js'));
  const barcodeCalls: BarcodeCall[] = [];
  (window as unknown as { bwipjs: unknown }).bwipjs = {
    toCanvas: (canvas: { id: string }, opts: Record<string, unknown>) => {
      barcodeCalls.push({ ...opts, canvasId: canvas.id });
    }
  };
  (window as unknown as { CardShareToken: ShareTokenApi }).CardShareToken = shareToken;
  (window as unknown as { CardBrands: CardBrands }).CardBrands = options.brands ?? cardBrands;

  const inlineScripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(
    (match) => match[1] ?? ''
  );
  inlineScripts.forEach((code) => window.eval(code));

  const byId = (id: string): HTMLElement => {
    const element = window.document.getElementById(id);
    if (!element) throw new Error(`no #${id} in docs/card/index.html`);
    return element;
  };

  return { window, document: window.document, barcodeCalls, byId };
};

const payload = (overrides: Partial<SharePayloadV1> = {}): SharePayloadV1 => ({
  v: 1,
  n: 'Conad Card',
  b: '1234567890128',
  f: 'EAN13',
  i: 'conad',
  c: 'green',
  ...overrides
});

/** The vendored browser bundle, loaded once: its own `toSVG` needs no canvas. */
interface BwipJsApi {
  toSVG(options: Record<string, unknown>): string;
}
let bwipjs: BwipJsApi | undefined;
const loadBwipJs = (): BwipJsApi => {
  if (!bwipjs) {
    const context: Record<string, unknown> = {
      // The browser build decodes its embedded bitmap fonts with the window's base64 helpers.
      atob: (value: string) => Buffer.from(value, 'base64').toString('binary'),
      btoa: (value: string) => Buffer.from(value, 'binary').toString('base64')
    };
    vm.runInNewContext(read('docs', 'card', 'bwip-js.min.js'), context, { timeout: 20000 });
    bwipjs = (context.bwipjs ?? (context.window as { bwipjs?: BwipJsApi } | undefined)?.bwipjs) as
      | BwipJsApi
      | undefined;
    if (!bwipjs) throw new Error('bwip-js bundle exposed no bwipjs global');
  }
  return bwipjs;
};

describe('docs/card/share-token.js — the v1 contract', () => {
  it('decodes every fixture token byte-for-byte', () => {
    expect(fixtures.pairs.length).toBeGreaterThanOrEqual(5);
    for (const pair of fixtures.pairs) {
      expect(shareToken.decodeShareToken(pair.token)).toEqual({ ok: true, payload: pair.payload });
    }
  });

  it('reads what the app encoder writes (contract round-trip)', () => {
    const value = payload({ n: 'Caffè Mercato', i: null, c: null });
    expect(shareToken.decodeShareToken(encodeShareToken(value))).toEqual({
      ok: true,
      payload: value
    });
  });

  it.each([
    ['garbage', 'not-a-token', 'malformed-base64'],
    ['no separator', 'eyJ2IjoxfQ', 'malformed-base64'],
    ['empty', '', 'malformed-base64'],
    ['invalid base64url', 'a!b.12345678', 'malformed-base64'],
    ['wrong checksum', `${fixtures.pairs[0]?.token.slice(0, -1)}0`, 'checksum-mismatch'],
    ['checksum not hex', `${fixtures.pairs[0]?.token.split('.')[0]}.ZZZZZZZZ`, 'checksum-mismatch'],
    [
      'future version',
      tokenFromJson('{"v":2,"n":"a","b":"b","f":"EAN13","i":null,"c":null}'),
      'unsupported-version'
    ],
    [
      'version not a number',
      tokenFromJson('{"v":"1","n":"a","b":"b","f":"EAN13","i":null,"c":null}'),
      'missing-field'
    ],
    [
      'missing name',
      tokenFromJson('{"v":1,"b":"b","f":"EAN13","i":null,"c":null}'),
      'missing-field'
    ],
    [
      'bad brand type',
      tokenFromJson('{"v":1,"n":"a","b":"b","f":"EAN13","i":9,"c":null}'),
      'missing-field'
    ],
    [
      'missing colour',
      tokenFromJson('{"v":1,"n":"a","b":"b","f":"EAN13","i":null}'),
      'missing-field'
    ],
    ['not an object', tokenFromJson('[1,2,3]'), 'malformed-base64']
  ])('reports %s as %s', (_label, token, reason) => {
    expect(shareToken.decodeShareToken(token)).toEqual({ ok: false, reason });
  });

  it('ignores unknown top-level keys', () => {
    const token = tokenFromJson(
      '{"v":1,"n":"Bar Sport","b":"0042","f":"CODE128","i":null,"c":null,"x":"ignored"}'
    );
    expect(shareToken.decodeShareToken(token)).toEqual({
      ok: true,
      payload: { v: 1, n: 'Bar Sport', b: '0042', f: 'CODE128', i: null, c: null }
    });
  });

  it('pins the six formats, their bwip-js bcid, the five colours and the one scheme', () => {
    expect([...shareToken.KNOWN_BARCODE_FORMATS].sort()).toEqual(
      ['CODE128', 'CODE39', 'EAN13', 'EAN8', 'QR', 'UPCA'].sort()
    );
    expect(shareToken.BWIPJS_FORMAT_MAP).toEqual({
      CODE128: 'code128',
      EAN13: 'ean13',
      EAN8: 'ean8',
      CODE39: 'code39',
      UPCA: 'upca',
      QR: 'qrcode'
    });
    expect(shareToken.CARD_COLORS).toEqual({
      blue: '#0C3C84',
      red: '#E42424',
      green: '#0C843C',
      orange: '#FCCC0C',
      grey: '#0C84CC'
    });
    expect(shareToken.DEFAULT_CARD_COLOR).toBe('grey');
    expect(shareToken.buildImportUrl('tok.12345678')).toBe('cardi://card/import#tok.12345678');
    expect(read('docs', 'card', 'share-token.js')).not.toContain('myloyaltycards://');
    expect(shareToken.isKnownBarcodeFormat('EAN13')).toBe(true);
    expect(shareToken.isKnownBarcodeFormat('PDF417')).toBe(false);
  });

  it('picks white or ink like the app does', () => {
    expect(shareToken.getContrastForeground('#0C3C84')).toBe('#FFFFFF');
    expect(shareToken.getContrastForeground('#E42424')).toBe('#FFFFFF');
    expect(shareToken.getContrastForeground('#0C843C')).toBe('#FFFFFF');
    expect(shareToken.getContrastForeground('#FCCC0C')).toBe('#181824');
    expect(shareToken.getContrastForeground('#0C84CC')).toBe('#FFFFFF');
  });
});

describe('docs/card/index.html — the share page', () => {
  it('shows a valid card: brand colour and logo, name, barcode, number, notice, actions', () => {
    const token = encodeShareToken(payload());
    const { document, barcodeCalls, byId } = mount(`#${token}`);

    expect(byId('share-card').hidden).toBe(false);
    expect(byId('share-error').hidden).toBe(true);
    expect(byId('share-actions').hidden).toBe(false);

    expect(byId('share-name').textContent).toBe('Conad Card');
    // Conad is a known brand: the catalogue's colour fills the field and carries its logo,
    // never the payload's shared colour, and neither a colour name nor a code-type label.
    expect(byId('share-identity').classList.contains('has-brand')).toBe(true);
    expect(byId('share-brand-field').hidden).toBe(false);
    expect(byId('share-brand-field').style.backgroundColor).toBe('rgb(218, 41, 28)');
    expect(byId('share-brand-logo').getAttribute('src')).toBe('../assets/brands/conad.svg');
    expect(byId('share-brand-logo').getAttribute('alt')).toBe('Conad');
    expect(byId('share-monogram').hidden).toBe(true);
    expect(document.getElementById('share-color')).toBeNull();
    expect(document.getElementById('share-format')).toBeNull();
    expect(byId('share-card').textContent).not.toContain('Green');
    expect(byId('share-card').textContent).not.toContain('EAN-13');

    expect(byId('share-barcode-block').hidden).toBe(false);
    expect(byId('share-unknown-block').hidden).toBe(true);
    expect(byId('share-number').textContent).toBe('1234567890128');
    expect(byId('share-number').tagName).toBe('CODE');
    expect(read('docs', 'card', 'card.css')).toContain('user-select: all');
    expect(byId('share-barcode-canvas').getAttribute('aria-label')).toBe('Barcode for Conad Card');

    // The card name is the page's one heading (design §6); the brand lockup is not one.
    expect(byId('share-name').tagName).toBe('H1');
    expect(byId('share-error-title').tagName).toBe('H1');
    expect(document.querySelector('.site-header h1')).toBeNull();
    expect(document.querySelectorAll('.site-header .site-title')).toHaveLength(1);

    expect(barcodeCalls).toHaveLength(1);
    expect(barcodeCalls[0]).toMatchObject({
      canvasId: 'share-barcode-canvas',
      bcid: 'ean13',
      text: '1234567890128',
      includetext: false,
      backgroundcolor: 'FFFFFF',
      barcolor: '000000'
    });

    expect(byId('share-open').getAttribute('href')).toBe(`cardi://card/import#${token}`);
    expect(document.title).toBe('Conad Card — Cardì');
    expect(byId('share-card').textContent).toContain(
      'Anyone with this link can see and use this card number.'
    );
    // The token never appears as text (only the Open button's href carries it).
    expect(document.body.textContent).not.toContain(token);
  });

  it('shows the new card when a second link opens in the same tab', () => {
    const { window, byId } = mount(`#${encodeShareToken(payload())}`);
    const second = encodeShareToken(payload({ n: 'Bar Sport', b: '4006381333931' }));

    window.location.hash = second;
    window.dispatchEvent(new window.HashChangeEvent('hashchange'));
    expect(byId('share-name').textContent).toBe('Bar Sport');
    expect(byId('share-number').textContent).toBe('4006381333931');

    window.location.hash = 'broken';
    window.dispatchEvent(new window.HashChangeEvent('hashchange'));
    expect(byId('share-card').hidden).toBe(true);
    expect(byId('share-error').hidden).toBe(false);
  });

  it('has both store badges linking to the live listings', () => {
    const { document } = mount(`#${encodeShareToken(payload())}`);
    const links = [...document.querySelectorAll('[data-store-link]')];
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      'https://apps.apple.com/app/id6759060240',
      'https://play.google.com/store/apps/details?id=com.iferoporefi.myloyaltycards'
    ]);
  });

  it.each([
    ['CODE128', '1234567890', 'code128'],
    ['EAN13', '1234567890128', 'ean13'],
    ['EAN8', '96385074', 'ean8'],
    ['CODE39', 'ABC-123', 'code39'],
    ['UPCA', '036000291452', 'upca'],
    ['QR', 'https://cardiapp.eu/', 'qrcode']
  ])('draws %s with bwip-js bcid %s', (format, barcode, bcid) => {
    const token = encodeShareToken(payload({ f: format, b: barcode }));
    const { barcodeCalls, byId } = mount(`#${token}`);

    expect(barcodeCalls).toHaveLength(1);
    expect(barcodeCalls[0]).toMatchObject({ bcid, text: barcode });
    expect(byId('share-number').textContent).toBe(barcode);
    expect(byId('share-card').textContent).not.toContain(format);
  });

  it('replaces the whole barcode block for an unknown format (single number + hint)', () => {
    const token = encodeShareToken(payload({ f: 'PDF417', b: '1234', c: 'red' }));
    const { barcodeCalls, byId } = mount(`#${token}`);

    expect(barcodeCalls).toHaveLength(0);
    expect(byId('share-barcode-block').hidden).toBe(true);
    expect(byId('share-unknown-block').hidden).toBe(false);
    expect(byId('share-unknown-number').textContent).toBe('1234');
    expect(byId('share-unknown-hint').textContent).toBe('Update the app to display this code');
    expect(byId('share-card').hidden).toBe(false);
    expect(byId('share-name').textContent).toBe('Conad Card');
  });

  it('shows an unknown brand and unknown colour key with the default azure and first letter', () => {
    const token = encodeShareToken(
      payload({ n: 'Future Card', i: 'brand-future', c: 'teal', f: 'PDF417', b: '1234' })
    );
    const { byId } = mount(`#${token}`);

    expect(byId('share-name').textContent).toBe('Future Card');
    expect(byId('share-identity').classList.contains('has-brand')).toBe(false);
    expect(byId('share-brand-field').hidden).toBe(true);
    expect(byId('share-monogram').hidden).toBe(false);
    expect(byId('share-monogram').textContent).toBe('F');
    expect(byId('share-monogram').style.backgroundColor).toBe('rgb(12, 132, 204)');
    expect(byId('share-monogram').style.color).toBe('rgb(255, 255, 255)');
  });

  it('uses the brand colour and logo for a known brand, ignoring the shared colour', () => {
    // The reported case: a UniClub card shared as `orange` must show UniClub's blue, not yellow.
    const token = encodeShareToken(payload({ n: 'UniClub', i: 'uniclub', c: 'orange' }));
    const { document, byId } = mount(`#${token}`);

    expect(byId('share-brand-field').hidden).toBe(false);
    expect(byId('share-brand-field').style.backgroundColor).toBe('rgb(0, 93, 170)');
    expect(byId('share-brand-logo').getAttribute('src')).toBe('../assets/brands/uniclub.png');
    expect(byId('share-brand-logo').getAttribute('alt')).toBe('UniClub');
    expect(byId('share-monogram').hidden).toBe(true);
    expect(document.body.textContent).not.toContain('Yellow');
    expect(document.body.textContent).not.toContain('Giallo');
  });

  it('falls back to the brand abbreviation on the brand colour when the logo fails', () => {
    const token = encodeShareToken(payload({ n: 'UniClub', i: 'uniclub', c: 'orange' }));
    const { window, byId } = mount(`#${token}`);

    const logo = byId('share-brand-logo');
    logo.dispatchEvent(new window.Event('error'));

    expect(byId('share-brand-field').hidden).toBe(true);
    expect(byId('share-monogram').hidden).toBe(false);
    expect(byId('share-monogram').textContent).toBe('UN');
    expect(byId('share-monogram').style.backgroundColor).toBe('rgb(0, 93, 170)');
  });

  it('shows the brand abbreviation on the brand colour for a known brand without a logo', () => {
    const token = encodeShareToken(payload({ n: 'UniClub', i: 'uniclub', c: 'orange' }));
    const { byId } = mount(`#${token}`, {
      brands: { uniclub: { name: 'UniClub', color: '#005DAA', logo: '' } }
    });

    expect(byId('share-brand-field').hidden).toBe(true);
    expect(byId('share-monogram').hidden).toBe(false);
    expect(byId('share-monogram').textContent).toBe('UN');
    expect(byId('share-monogram').style.backgroundColor).toBe('rgb(0, 93, 170)');
  });

  it('tints the monogram with the default shared colour for a custom card without a colour key', () => {
    const token = encodeShareToken(payload({ n: 'Bar Sport', i: null, c: null, f: 'CODE128' }));
    const { byId } = mount(`#${token}`);

    expect(byId('share-monogram').hidden).toBe(false);
    expect(byId('share-monogram').textContent).toBe('B');
    expect(byId('share-monogram').style.backgroundColor).toBe('rgb(12, 132, 204)');
  });

  it.each([
    [
      'no hash',
      '',
      "This link doesn't work",
      'This link is incomplete or damaged. Ask the sender to share it again.'
    ],
    [
      'empty hash',
      '#',
      "This link doesn't work",
      'This link is incomplete or damaged. Ask the sender to share it again.'
    ],
    [
      'garbage',
      '#not-a-token',
      "This link doesn't work",
      'This link is incomplete or damaged. Ask the sender to share it again.'
    ],
    [
      'truncated',
      `#${(fixtures.pairs[0]?.token as string).slice(0, -3)}`,
      "This link doesn't work",
      'This link is incomplete or damaged. Ask the sender to share it again.'
    ],
    [
      'future version',
      `#${tokenFromJson('{"v":2,"n":"a","b":"b","f":"EAN13","i":null,"c":null}')}`,
      'Update the app to open this link',
      'This card was shared from a newer version of Cardì. Update the app to open it.'
    ],
    [
      'missing field',
      `#${tokenFromJson('{"v":1,"n":"a","f":"EAN13","i":null,"c":null}')}`,
      "This link doesn't work",
      'This link is incomplete or damaged. Ask the sender to share it again.'
    ]
  ])('shows the error card for %s without drawing a barcode', (_label, hash, title, body) => {
    const { document, barcodeCalls, byId } = mount(hash);

    expect(byId('share-error').hidden).toBe(false);
    expect(byId('share-error').getAttribute('role')).toBe('alert');
    expect(byId('share-error').querySelector('svg')).toBeTruthy();
    expect(byId('share-card').hidden).toBe(true);
    expect(byId('share-actions').hidden).toBe(true);
    expect(byId('share-error-title').textContent).toBe(title);
    expect(byId('share-error-title').tagName).toBe('H1');
    expect(byId('share-error-body').textContent).toBe(body);
    expect(barcodeCalls).toHaveLength(0);
    expect(document.title).toBe('Cardì');
    expect(document.querySelector('.site-header h1')).toBeNull();
  });

  it('turns a bwip-js failure into the friendly error card, never a blank barcode', () => {
    const html = read('docs', 'card', 'index.html');
    const JSDOM = loadJSDOM();
    const dom = new JSDOM(html, {
      url: `https://cardiapp.eu/card/#${encodeShareToken(payload())}`,
      runScripts: 'outside-only'
    });
    const { window } = dom;
    (window as unknown as { bwipjs: unknown }).bwipjs = {
      toCanvas: () => {
        throw new Error('bad barcode data');
      }
    };
    (window as unknown as { CardShareToken: ShareTokenApi }).CardShareToken = shareToken;
    (window as unknown as { CardBrands: CardBrands }).CardBrands = cardBrands;
    [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].forEach((match) =>
      window.eval(match[1] ?? '')
    );

    const error = window.document.getElementById('share-error') as HTMLElement;
    const card = window.document.getElementById('share-card') as HTMLElement;
    expect(error.hidden).toBe(false);
    expect(card.hidden).toBe(true);
    expect(window.document.getElementById('share-actions')?.hidden).toBe(true);
  });

  it('uses the stored language (IT) for every dynamic string and toggles back with the buttons', () => {
    const token = encodeShareToken(payload());
    const { window, document, byId } = mount(`#${token}`, { storedLanguage: 'it' });

    expect(byId('share-barcode-canvas').getAttribute('aria-label')).toBe(
      'Codice a barre per Conad Card'
    );

    const enButton = document.querySelector('[data-language-button="en"]') as HTMLButtonElement;
    enButton.click();

    expect(byId('share-barcode-canvas').getAttribute('aria-label')).toBe('Barcode for Conad Card');
    expect(window.localStorage.getItem('mlc-landing-language')).toBe('en');
    expect(document.documentElement.dataset.activeLanguage).toBe('en');
  });

  it('detects IT from navigator.language when nothing is stored', () => {
    const token = encodeShareToken(payload());
    const { byId } = mount(`#${token}`, { navigatorLanguage: 'it-IT' });

    expect(byId('share-barcode-canvas').getAttribute('aria-label')).toBe(
      'Codice a barre per Conad Card'
    );
  });

  it('shows the IT error copy when the stored language is Italian', () => {
    const { byId } = mount('#not-a-token', { storedLanguage: 'it' });

    expect(byId('share-error-title').textContent).toBe('Questo link non funziona');
    expect(byId('share-error-body').textContent).toBe(
      "Il link è incompleto o danneggiato. Chiedi a chi te l'ha inviato di condividerlo di nuovo."
    );
  });

  it('ships the IT copy for every dynamic string the design 18.3 §5 lists', () => {
    const html = read('docs', 'card', 'index.html');
    for (const text of [
      'Questo link non funziona',
      "This link doesn't work",
      'open in cardì',
      'Apri in Cardì',
      'Go to Cardì',
      'Vai a Cardì',
      'Cardì — your loyalty cards in one place',
      'Cardì — le tue carte fedeltà in un posto solo',
      "Aggiorna l'app per visualizzare questo codice",
      'Update the app to display this code',
      'Barcode for {{name}}',
      'Codice a barre per {{name}}'
    ]) {
      expect(html.toLowerCase()).toContain(text.toLowerCase());
    }
  });
});

describe('docs/card/brands.js — the site mirror of the brand catalogue', () => {
  const catalogue = JSON.parse(read('catalogue', 'italy.json')) as {
    brands: { id: string; name: string; logo: string; color: string }[];
  };
  const logosDir = path.join(repoRoot, 'assets', 'images', 'brands');
  const publishedDir = path.join(repoRoot, 'docs', 'assets', 'brands');
  const logoFiles = fs.readdirSync(logosDir).sort();
  const logoByKey = new Map(logoFiles.map((file) => [path.parse(file).name, file]));

  it('mirrors every catalogue brand: id, name, colour and logo path', () => {
    expect(Object.keys(cardBrands).sort()).toEqual(catalogue.brands.map((b) => b.id).sort());
    for (const brand of catalogue.brands) {
      const file = logoByKey.get(brand.logo);
      expect(file).toBeDefined();
      expect(cardBrands[brand.id]).toEqual({
        name: brand.name,
        color: brand.color,
        logo: `../assets/brands/${file}`
      });
    }
  });

  it('copies every brand logo byte-for-byte to docs/assets/brands/', () => {
    expect(fs.readdirSync(publishedDir).sort()).toEqual(logoFiles);
    for (const file of logoFiles) {
      expect(
        fs
          .readFileSync(path.join(publishedDir, file))
          .equals(fs.readFileSync(path.join(logosDir, file)))
      ).toBe(true);
    }
  });
});

describe('docs/card/bwip-js.min.js — the vendored bundle draws all six formats', () => {
  it.each([
    ['CODE128', '1234567890', 'code128'],
    ['EAN13', '1234567890128', 'ean13'],
    ['EAN8', '96385074', 'ean8'],
    ['CODE39', 'ABC-123', 'code39'],
    ['UPCA', '036000291452', 'upca'],
    ['QR', 'https://cardiapp.eu/', 'qrcode']
  ])('draws %s with bcid %s as SVG', (format, text, bcid) => {
    expect(shareToken.BWIPJS_FORMAT_MAP[format]).toBe(bcid);
    const svg = loadBwipJs().toSVG({ bcid, text, includetext: false });
    expect(svg).toContain('<svg');
  });

  it('rejects an invalid EAN-13 value instead of drawing a wrong barcode', () => {
    expect(() => loadBwipJs().toSVG({ bcid: 'ean13', text: '1234567890123' })).toThrow();
  });
});

describe('docs/card — no build step, no network, no leaks', () => {
  const html = read('docs', 'card', 'index.html');
  const script = read('docs', 'card', 'share-token.js');

  it('loads only local scripts and styles (no CDN, no absolute-origin assets)', () => {
    const assetAttributes = [
      ...[...html.matchAll(/<script[^>]*\ssrc="([^"]+)"/g)].map((match) => match[1] ?? ''),
      ...[...html.matchAll(/<link[^>]*\shref="([^"]+)"/g)].map((match) => match[1] ?? ''),
      ...[...html.matchAll(/<img[^>]*\ssrc="([^"]+)"/g)].map((match) => match[1] ?? '')
    ];
    expect(assetAttributes.length).toBeGreaterThan(0);
    for (const attribute of assetAttributes) {
      expect(attribute).not.toMatch(/^(?:https?:)?\/\//);
    }
    expect(assetAttributes).toContain('share-token.js');
    expect(assetAttributes).toContain('brands.js');
    expect(assetAttributes).toContain('bwip-js.min.js');
    expect(assetAttributes).toContain('card.css');
  });

  it('never logs, never sends the token anywhere, and resolves brands from local files', () => {
    expect(html).not.toContain('console.');
    expect(script).not.toContain('console.');
    expect(html).not.toMatch(/\b(?:fetch|XMLHttpRequest|sendBeacon)\b/);
    expect(html).toContain('<script src="brands.js"></script>');
    // Every brand logo the page may set as an <img> src is a published local asset.
    for (const brand of Object.values(cardBrands)) {
      expect(brand.logo).toMatch(/^\.\.\/assets\/brands\/[^/]+$/);
    }
  });

  it('vendors bwip-js 4.10.1 with its licence', () => {
    const bundle = read('docs', 'card', 'bwip-js.min.js');
    expect(bundle).toContain('bwip-js');
    expect(bundle).toContain('Copyright (c) 2011-2026 Mark Warren');
    const licence = read('docs', 'card', 'bwip-js.LICENSE.txt');
    expect(licence).toContain('The MIT License');
    expect(licence).toContain('Mark Warren');
  });
});
