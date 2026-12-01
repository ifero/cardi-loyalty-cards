#!/usr/bin/env node
// Compares two `expo-doctor` reports (produced by scripts/expo-doctor-report.mjs) and decides
// whether the PR introduces a REGRESSION relative to the baseline.
//
// WHY A DIFF AND NOT AN ABSOLUTE CHECK. `expo-doctor` is never green on this project: on
// `main` it already reports 4 failed checks and 22 packages behind the SDK's expected
// versions, plus a schema complaint about `ios.minimumOsVersion`, an unmaintained
// `react-native-edge-to-edge` and two local packages with no React Native Directory
// metadata. So "does doctor fail?" is the wrong question and would flag every dependabot PR.
// The right question is: "does this PR make doctor WORSE than main?"
//
// Usage:
//   node scripts/expo-doctor-compare.mjs <baseline.json> <pr.json>
//
// Exit 0 = no regression (safe to merge). Exit 1 = regression (block). Exit 2 = the reports
// themselves are unusable.
//
// The comparison itself lives in `scripts/lib/expo-doctor-compare.mjs` (pure, unit-tested);
// this file only resolves paths, prints, and sets the exit code.

import { readFileSync } from 'node:fs';

import { checkExpoDoctorComparison, loadReport } from './lib/expo-doctor-compare.mjs';

const [, , baselinePath, prPath] = process.argv;

if (!baselinePath || !prPath) {
  console.error('usage: expo-doctor-compare.mjs <baseline.json> <pr.json>');
  process.exit(2);
}

const read = (p) => {
  try {
    return readFileSync(p, 'utf8');
  } catch {
    throw new Error(`cannot read ${p}`);
  }
};

let baseline;
let pr;
try {
  baseline = loadReport(read(baselinePath));
  pr = loadReport(read(prPath));
} catch (err) {
  console.error(JSON.stringify({ error: String(err.message || err) }));
  process.exit(2);
}

// A report that never ran is not a pass. Treat a missing report as a hard failure rather
// than "no problems found".
for (const [label, report] of [
  ['baseline', baseline],
  ['pr', pr]
]) {
  if (
    !report ||
    typeof report.checksFailed !== 'number' ||
    !Array.isArray(report.failingChecks) ||
    !report.outdatedPackages
  ) {
    console.error(JSON.stringify({ error: `${label} report is not a usable expo-doctor report` }));
    process.exit(2);
  }
}

const { verdict, problems, versionChanges } = checkExpoDoctorComparison(baseline, pr);

console.log(
  JSON.stringify(
    {
      verdict,
      problems,
      versionChanges,
      baseline: {
        checksFailed: baseline.checksFailed,
        packagesOutOfDate: baseline.packagesOutOfDate
      },
      pr: {
        checksFailed: pr.checksFailed,
        packagesOutOfDate: pr.packagesOutOfDate
      }
    },
    null,
    2
  )
);

process.exit(problems.length === 0 ? 0 : 1);
