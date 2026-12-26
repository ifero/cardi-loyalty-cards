/**
 * @jest-environment node
 */
// Story 16.16: the FormatJS polyfills in shared/i18n/intl-polyfill.ts, and the entry that must
// load them first.
//
// Jest runs on Node, which ships a full Intl, so a plain import proves nothing. The runtime case
// deletes the APIs first, so only the polyfill can put them back — the shape of the 16.15
// production gap. The entry case reads app/_layout.tsx: removing the polyfill import there must
// fail CI, since Node would still have handed the runtime case its native Intl.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(__dirname, '..', '..');

type IntlStatics = Record<string, unknown>;

describe('Intl polyfill (Story 16.16)', () => {
  it('loads the polyfill before any other import in the root layout', () => {
    const lines = readFileSync(join(ROOT, 'app/_layout.tsx'), 'utf8').split('\n');
    expect(lines[0]).toMatch(/^import '@\/shared\/i18n\/intl-polyfill';/);
    const i18nAt = lines.findIndex((line) => /^import '@\/shared\/i18n';/.test(line));
    expect(i18nAt).toBeGreaterThan(0);
  });

  it('defines RelativeTimeFormat and PluralRules and formats Italian and English', () => {
    const statics = Intl as unknown as IntlStatics;
    const saved = {
      RelativeTimeFormat: statics.RelativeTimeFormat,
      PluralRules: statics.PluralRules
    };
    try {
      delete statics.RelativeTimeFormat;
      delete statics.PluralRules;

      jest.isolateModules(() => {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        require('./intl-polyfill');
      });

      expect(typeof Intl.RelativeTimeFormat).toBe('function');
      expect(typeof Intl.PluralRules).toBe('function');
      expect(new Intl.RelativeTimeFormat('it', { numeric: 'always' }).format(-5, 'minute')).toBe(
        '5 minuti fa'
      );
      expect(new Intl.RelativeTimeFormat('en', { numeric: 'always' }).format(-5, 'minute')).toBe(
        '5 minutes ago'
      );
      expect(new Intl.PluralRules('it').select(5)).toBe('other');
      expect(new Intl.PluralRules('it').select(1)).toBe('one');
    } finally {
      statics.RelativeTimeFormat = saved.RelativeTimeFormat;
      statics.PluralRules = saved.PluralRules;
    }
  });
});
