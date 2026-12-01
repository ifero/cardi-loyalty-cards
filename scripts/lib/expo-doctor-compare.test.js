/**
 * @jest-environment node
 */
// Unit tests for the comparison behind `yarn check:expo-doctor-compare` — the check that
// decides whether a dependency bump is safe to merge.
//
// WHY A SUBPROCESS: expo-doctor-compare.mjs is a plain Node ESM module in scripts/lib/, and
// Jest compiles through babel.config.test.js, which targets Hermes/React Native and emits
// CommonJS; `moduleFileExtensions` also omits `mjs`. Rather than change the transform for
// every app test to reach a build script, every case is evaluated in one real
// `node --input-type=module` child — the same approach build-path-filters.test.js,
// story-catalogue.test.js, story-refs.test.js and signing-fingerprints.test.js take.
//
// WHY THIS FILE EARNS ITS KEEP: the comparison decides whether a dependency bump is safe. A
// false negative merges an incompatible bump; a false positive closes a good one. The range
// semantics are the part most likely to be silently wrong, so they get their own table.
//
// Assertions are on problem `kind`s, never prose, so messages stay editable.

const { execFileSync } = require('node:child_process');
const { pathToFileURL } = require('node:url');

const MODULE_URL = pathToFileURL(require.resolve('./expo-doctor-compare.mjs')).href;

/**
 * Evaluate a snippet against the module in a real ESM child.
 *
 * The snippet prints one JSON object on stdout, so the caller gets data back rather than
 * text to parse.
 */
const evaluate = (snippet) => {
  const stdout = execFileSync(process.execPath, ['--input-type=module', '-e', snippet], {
    encoding: 'utf8'
  });
  return JSON.parse(stdout);
};

const importModule = `
const m = await import(${JSON.stringify(MODULE_URL)});
`;

// A report whose only content is the outdated-package table.
const mkReport = (outdated, overrides = {}) => ({
  checksFailed: 1,
  packagesOutOfDate: Object.keys(outdated).length,
  failingChecks: ['synthetic'],
  outdatedPackages: outdated,
  schemaErrors: [],
  directoryIssues: [],
  raw: '',
  ...overrides
});

const BASE = mkReport({ probe: { expected: '~55.0.23', installed: '55.0.16' } });

const compare = (baseline, pr) =>
  evaluate(`${importModule}
    const { verdict, problems, versionChanges } = m.checkExpoDoctorComparison(
      ${JSON.stringify(baseline)},
      ${JSON.stringify(pr)}
    );
    console.log(JSON.stringify({ verdict, kinds: problems.map((p) => p.kind), versionChanges }));
  `);

describe('isAligned', () => {
  it.each([
    // Tilde: patch-level changes allowed, minor pinned.
    ['~55.0.23', '55.0.23', true],
    ['~55.0.23', '55.0.24', true],
    ['~55.0.23', '55.0.99', true],
    ['~55.0.23', '55.1.0', false],
    ['~55.0.23', '55.0.22', false],
    ['~55.0.23', '54.9.9', false],
    ['~55.0.23', '56.0.0', false],
    // Tilde with fewer segments.
    ['~55.0', '55.0.7', true],
    ['~55.0', '55.1.0', false],
    ['~55', '55.9.9', true],
    ['~55', '56.0.0', false],
    // Caret: minor and patch allowed.
    ['^4.6.6', '4.6.6', true],
    ['^4.6.6', '4.9.0', true],
    ['^4.6.6', '4.6.99', true],
    ['^4.6.6', '5.0.0', false],
    ['^4.6.6', '4.6.5', false],
    // Caret on a 0.x pins the minor.
    ['^0.2.3', '0.2.9', true],
    ['^0.2.3', '0.3.0', false],
    // Caret on a 0.0.x pins the patch.
    ['^0.0.3', '0.0.3', true],
    ['^0.0.3', '0.0.4', false],
    // Exact.
    ['0.83.10', '0.83.10', true],
    ['0.83.10', '0.83.6', false],
    // The real rows from this project's baseline: main is behind on all of them.
    ['~55.0.32', '55.0.19', false],
    ['~55.0.24', '55.0.19', false],
    ['~55.0.23', '55.0.16', false]
  ])('%s vs %s -> %s', async (expected, found, shouldSatisfy) => {
    const out = evaluate(`${importModule}
      console.log(JSON.stringify({ value: m.isAligned(${JSON.stringify(expected)}, ${JSON.stringify(found)}) }));
    `);
    expect(out.value).toBe(shouldSatisfy);
  });

  it('returns null when either side is missing', () => {
    const out = evaluate(`${importModule}
      console.log(JSON.stringify({
        a: m.isAligned(null, '1.0.0'),
        b: m.isAligned('~1.0.0', null)
      }));
    `);
    expect(out).toEqual({ a: null, b: null });
  });
});

describe('checkExpoDoctorComparison', () => {
  it('reports no problems when the two reports are identical', () => {
    const out = compare(BASE, BASE);
    expect(out.verdict).toBe('clean');
    expect(out.kinds).toEqual([]);
  });

  it('reports a new failing check', () => {
    const out = compare(BASE, mkReport(BASE.outdatedPackages, { failingChecks: ['a', 'b'] }));
    expect(out.verdict).toBe('regression');
    expect(out.kinds).toContain('new-failing-check');
  });

  it('reports a package the baseline did not have', () => {
    const out = compare(
      BASE,
      mkReport({ ...BASE.outdatedPackages, brandNew: { expected: '~1.2.3', installed: '1.2.3' } })
    );
    expect(out.verdict).toBe('regression');
    expect(out.kinds).toContain('newly-outdated-package');
  });

  it('reports a version that moved off the expected range', () => {
    const out = compare(BASE, mkReport({ probe: { expected: '~55.0.23', installed: '54.0.0' } }));
    expect(out.verdict).toBe('regression');
    expect(out.kinds).toContain('version-off-expected-range');
  });

  it('accepts a bump that stays inside the expected range', () => {
    const out = compare(BASE, mkReport({ probe: { expected: '~55.0.23', installed: '55.0.24' } }));
    expect(out.verdict).toBe('clean');
  });

  it('reports a package that left the tracked set entirely', () => {
    const out = compare(BASE, mkReport({}));
    expect(out.verdict).toBe('regression');
    expect(out.kinds).toContain('package-no-longer-tracked');
  });

  it('reports a new schema error', () => {
    const out = compare(
      BASE,
      mkReport(BASE.outdatedPackages, {
        schemaErrors: [{ field: 'ios.newField', message: 'not allowed' }]
      })
    );
    expect(out.verdict).toBe('regression');
    expect(out.kinds).toContain('new-schema-error');
  });

  it('reports a new React Native Directory issue', () => {
    const out = compare(
      BASE,
      mkReport(BASE.outdatedPackages, {
        directoryIssues: [{ kind: 'Unmaintained', package: 'some-lib' }]
      })
    );
    expect(out.verdict).toBe('regression');
    expect(out.kinds).toContain('new-directory-issue');
  });
});
