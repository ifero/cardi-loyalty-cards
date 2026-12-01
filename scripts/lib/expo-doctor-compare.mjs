/**
 * The comparison behind `yarn check:expo-doctor-compare` — decides whether a dependency
 * bump makes `expo-doctor` WORSE than the baseline.
 *
 * WHY A DIFF AND NOT AN ABSOLUTE CHECK. `expo-doctor` is never green on this project. On
 * `main` it already reports 4 failed checks and 22 packages behind the SDK's expected
 * versions, plus a schema complaint about `ios.minimumOsVersion`, an unmaintained
 * `react-native-edge-to-edge` and two local packages with no React Native Directory
 * metadata. So "does doctor fail?" is the wrong question and would flag every dependabot
 * PR. The right question is: "does this PR make doctor WORSE than main?"
 *
 * WHAT COUNTS AS A REGRESSION.
 *
 *   1. A failing check that the baseline does not also fail.
 *   2. A package the baseline had aligned and the PR now reports out of date.
 *   3. A package whose INSTALLED version moved OFF the range the SDK expects.
 *   4. A new schema error.
 *   5. A new React Native Directory issue.
 *
 * The installed-version comparison is the important one. `expo-doctor` resolves the SDK from
 * the INSTALLED `node_modules/expo`, not from `package.json`, so a bump is only visible after
 * a real `yarn install` — and a bump that lands a package on a DIFFERENT version changes the
 * `found` column even when the package was already listed as out of date. A package-set diff
 * alone would miss it.
 *
 * Pure functions only: no file access, no process calls. The caller resolves paths and sets
 * the exit code.
 */

/** Load a report, failing loudly on anything that is not one. */
export const loadReport = (raw) => {
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    throw new Error(`not valid JSON: ${error.message}`);
  }
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('expected a JSON object');
  }
  return parsed;
};

/**
 * Is a concrete installed version `found` inside the range `expected`?
 *
 *   "~55.0.23"  -> >= 55.0.23, < 55.1.0   (tilde pins the minor)
 *   "~55.0"     -> >= 55.0.0,  < 55.1.0
 *   "~55"       -> >= 55.0.0,  < 56.0.0
 *   "^4.6.6"    -> >= 4.6.6,   < 5.0.0    (caret allows minor and patch)
 *   "^0.2.3"    -> >= 0.2.3,   < 0.3.0    (caret on a 0.x pins the minor)
 *   "^0.0.3"    -> >= 0.0.3,   < 0.0.4    (caret on 0.0.x pins the patch)
 *   "0.83.10"   -> exactly that version
 *
 * Returns true when `found` satisfies the range, false when it does not, and null when
 * either side is missing.
 */
export function isAligned(expected, found) {
  if (!expected || !found) return null;

  const clean = (v) =>
    String(v)
      .trim()
      .replace(/^[\^~>=<v\s]+/, '');
  const e = clean(expected);
  const f = clean(found);
  if (e === f) return true;

  const parts = (v) => v.split('.').map((n) => parseInt(n, 10) || 0);
  const eParts = parts(e);
  const fParts = parts(f);

  // The lower bound is always the expected version itself.
  if (compareVersions(fParts, eParts) < 0) return false;

  if (expected.trim().startsWith('~')) {
    // Tilde: allow patch-level changes only, unless the range has fewer than three
    // segments, in which case it pins at the last segment given.
    const pinned = eParts.length >= 3 ? 1 : eParts.length >= 2 ? 1 : 0;
    const upper = [...eParts];
    upper[pinned] = (upper[pinned] ?? 0) + 1;
    for (let i = pinned + 1; i < upper.length; i++) upper[i] = 0;
    return compareVersions(fParts, upper) < 0;
  }

  if (expected.trim().startsWith('^')) {
    // Caret: allow changes that do not modify the left-most non-zero segment.
    let pinned = 0;
    while (pinned < eParts.length && eParts[pinned] === 0) pinned++;
    const upper = [...eParts];
    upper[pinned] = (upper[pinned] ?? 0) + 1;
    for (let i = pinned + 1; i < upper.length; i++) upper[i] = 0;
    return compareVersions(fParts, upper) < 0;
  }

  // An exact version, possibly with a comparison operator already stripped.
  return compareVersions(fParts, eParts) === 0;
}

/** Compare two version tuples numerically. */
export function compareVersions(a, b) {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const x = a[i] ?? 0;
    const y = b[i] ?? 0;
    if (x !== y) return x < y ? -1 : 1;
  }
  return 0;
}

/**
 * Compare two `expo-doctor` reports and decide whether the PR is a regression.
 *
 * `base` and `pr` are the parsed reports. The result carries the problems, the version
 * changes, and a verdict of "clean" or "regression".
 */
export const checkExpoDoctorComparison = (base, pr) => {
  const problems = [];

  // 1. New failing checks.
  const baseFailing = base.failingChecks || [];
  const prFailing = pr.failingChecks || [];
  for (const c of prFailing) {
    if (!baseFailing.includes(c)) problems.push({ kind: 'new-failing-check', detail: c });
  }

  // 2. Packages the baseline did not have.
  const baseOut = base.outdatedPackages || {};
  const prOut = pr.outdatedPackages || {};
  for (const pkg of Object.keys(prOut)) {
    if (!(pkg in baseOut)) {
      problems.push({
        kind: 'newly-outdated-package',
        package: pkg,
        detail: `expected ${prOut[pkg].expected}, found ${prOut[pkg].installed}`
      });
    }
  }

  // 3. The installed version of a tracked package changed.
  //
  //    This is the signal that matters, and it is deliberately not a range check. On `main`
  //    every tracked package is ALREADY behind the SDK's expected versions (22 of them), so
  //    "is this version in the expected range?" is true for none of them and comparing ranges
  //    alone would flag every PR.
  //
  //    What a bump actually does is change the INSTALLED version of some package. The question
  //    for a dependabot PR is therefore: did the bump move a package OFF the range the SDK
  //    expects for it?
  const versionChanges = [];
  for (const pkg of new Set([...Object.keys(baseOut), ...Object.keys(prOut)])) {
    const b = baseOut[pkg];
    const p = prOut[pkg];
    const bFound = b?.installed ?? null;
    const pFound = p?.installed ?? null;
    if (bFound === pFound) continue;

    const expected = p?.expected ?? b?.expected ?? null;
    const wasAligned = b ? isAligned(b.expected, bFound) : null;
    const nowAligned = p ? isAligned(p.expected, pFound) : null;
    versionChanges.push({
      package: pkg,
      from: bFound,
      to: pFound,
      expected,
      wasAligned,
      nowAligned
    });

    // The package left the tracked set entirely (the install broke, or expo-doctor no longer
    // sees it). The baseline had it, the PR does not — that is a regression.
    if (p === undefined && b !== undefined) {
      problems.push({
        kind: 'package-no-longer-tracked',
        package: pkg,
        detail: `main tracked ${pkg} (found ${bFound}); after the bump expo-doctor no longer reports it, so its version could not be validated`
      });
      continue;
    }

    // The new version does not satisfy the range the SDK expects for this package.
    if (nowAligned === false) {
      problems.push({
        kind: 'version-off-expected-range',
        package: pkg,
        detail: `main had ${bFound}; the bump installs ${pFound}, which does not satisfy ${expected}`
      });
    }
  }

  // 4. New schema errors.
  const baseSchema = new Set((base.schemaErrors || []).map((e) => `${e.field}|${e.message}`));
  for (const e of pr.schemaErrors || []) {
    if (!baseSchema.has(`${e.field}|${e.message}`)) {
      problems.push({ kind: 'new-schema-error', detail: `${e.field}: ${e.message}` });
    }
  }

  // 5. New React Native Directory issues.
  const baseDir = new Set((base.directoryIssues || []).map((d) => `${d.kind}|${d.package}`));
  for (const d of pr.directoryIssues || []) {
    if (!baseDir.has(`${d.kind}|${d.package}`)) {
      problems.push({ kind: 'new-directory-issue', detail: `${d.kind}: ${d.package}` });
    }
  }

  const verdict = problems.length === 0 ? 'clean' : 'regression';

  return { verdict, problems, versionChanges };
};
