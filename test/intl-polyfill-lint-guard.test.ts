/**
 * @jest-environment node
 */
// The Intl lint guard (Story 16.16): `no-restricted-properties` in eslint.config.mjs, for the
// `Intl.*` APIs the FormatJS polyfills in shared/i18n/intl-polyfill.ts do not cover.
//
// WHY A SUBPROCESS: eslint.config.mjs is a native ES module, and Jest compiles through
// babel.config.test.js to CommonJS, so the config cannot be imported here. One
// `node --input-type=module` child loads it the way `yarn lint` does — through ESLint itself —
// takes the rule options from the configuration ESLint resolved for real files, and runs them
// over every probe below (the pattern test/typography-lint-guard.test.ts established).
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

const ROOT = join(__dirname, '..');

// Every Intl API outside the polyfilled set (Locale, PluralRules, RelativeTimeFormat,
// getCanonicalLocales) must be flagged.
const BANNED = [
  'Collator',
  'DateTimeFormat',
  'DisplayNames',
  'DurationFormat',
  'ListFormat',
  'NumberFormat',
  'Segmenter',
  'supportedValuesOf'
];

// [what the case is, one line of source, the property the message must name — null: allowed]
const PROBES: [string, string, string | null][] = [
  ...BANNED.map((name): [string, string, string] => [
    `a banned Intl.${name}`,
    `export const v = new Intl.${name}();`,
    `Intl.${name}`
  ]),
  [
    'the polyfilled set',
    'export const v = [new Intl.RelativeTimeFormat("it"), new Intl.PluralRules("it"), new Intl.Locale("it"), Intl.getCanonicalLocales("it-IT")];',
    null
  ],
  [
    'a same-named property off another object',
    'export const o = { ListFormat: 1 }; export const v = o.ListFormat;',
    null
  ]
];

// Files whose resolved configuration must have the rule on. Every TS/TSX block inherits it from
// the shared config in eslint.config.mjs; no block turns it off.
const WIRING = [
  'app/_layout.tsx',
  'features/cards/components/CardTile.tsx',
  'shared/i18n/intl-polyfill.ts',
  'core/utils/relative-time.ts',
  'test/probe.test.ts'
];

const HARNESS = `
  import { ESLint, Linter } from 'eslint';
  import tsParser from '@typescript-eslint/parser';

  const { probes, files } = JSON.parse(process.env.GUARD_JSON);
  const eslint = new ESLint();
  const configs = await Promise.all(files.map((file) => eslint.calculateConfigForFile(file)));
  const rule = configs[0].rules?.['no-restricted-properties'];
  const probeConfig = [
    {
      files: ['**/*.ts', '**/*.tsx'],
      languageOptions: { parser: tsParser },
      rules: { 'no-restricted-properties': rule }
    }
  ];
  const linter = new Linter();
  const results = probes.map(({ source, filename }) =>
    linter
      .verify(source, probeConfig, { filename })
      .map((message) => ({ ruleId: message.ruleId ?? null, message: message.message }))
  );
  const severities = configs.map((config) => config?.rules?.['no-restricted-properties']?.[0] ?? 0);
  process.stdout.write(JSON.stringify({ results, severities }));
`;

type GuardResult = {
  results: { ruleId: string | null; message: string }[][];
  severities: number[];
};

const runGuard = (): GuardResult => {
  const probes = PROBES.map(([, source]) => ({ source, filename: 'probe.tsx' }));
  try {
    const stdout = execFileSync(process.execPath, ['--input-type=module', '-e', HARNESS], {
      cwd: ROOT,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, GUARD_JSON: JSON.stringify({ probes, files: WIRING }) },
      timeout: 30_000
    });
    return JSON.parse(stdout) as GuardResult;
  } catch (error) {
    const { stderr, message } = error as { stderr?: string; message: string };
    throw new Error(`lint guard harness failed:\n${stderr || message}`);
  }
};

describe('Intl lint guard (Story 16.16)', () => {
  const guard = runGuard();

  it('flags every Intl API outside the polyfilled set, pointing at the story', () => {
    PROBES.forEach(([label, , expected], index) => {
      const messages = guard.results[index] ?? [];
      if (expected === null) {
        expect({ label, messages }).toEqual({ label, messages: [] });
      } else {
        expect(messages.map((m) => m.ruleId)).toEqual(['no-restricted-properties']);
        expect(messages[0]?.message).toContain(expected);
        expect(messages[0]?.message).toContain('Story 16.16');
      }
    });
  });

  it('is on for every TS file, with the same options', () => {
    expect(guard.severities).toEqual(WIRING.map(() => 2));
  });
});
