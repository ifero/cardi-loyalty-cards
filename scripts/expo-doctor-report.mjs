#!/usr/bin/env node
// Runs `expo-doctor` in the current project and prints a machine-readable summary.
//
// The point of this script is COMPARABILITY, not the doctor itself. `expo-doctor`
// exits 0 even when checks fail, and this project's baseline already has failing
// checks on `main` (a schema warning about `ios.minimumOsVersion`, an unmaintained
// `react-native-edge-to-edge`, two local packages with no React Native Directory
// metadata, and 22 packages behind the SDK's expected versions). So "does doctor
// fail?" is not the question — "does this PR make doctor WORSE than main?" is.
//
// Output: a single JSON object on stdout, always exit 0 (the caller decides).
//
//   { "checksFailed": 4, "packagesOutOfDate": 22, "failingChecks": [...],
//     "outdatedPackages": { "expo-camera": { "expected": "~55.0.x", "installed": "55.0.y" } },
//     "schemaErrors": [...], "directoryIssues": [...], "raw": "<full output>" }

import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

// Pin the version: `expo-doctor@latest` moves under us and would make two runs of
// the same project incomparable. 1.21.9 is the version this was written against.
const DOCTOR_VERSION = '1.21.9';

const run = async () => {
  let stdout = '';
  let stderr = '';
  try {
    const res = await execFileAsync('npx', ['--yes', `expo-doctor@${DOCTOR_VERSION}`], {
      cwd: process.cwd(),
      maxBuffer: 32 * 1024 * 1024,
      env: process.env
    });
    stdout = res.stdout;
    stderr = res.stderr;
  } catch (err) {
    // expo-doctor exits 1 when any check fails, and prints its report on stdout
    // anyway. That is a NORMAL outcome for us — the report is the deliverable, not
    // an error. Only treat it as fatal when there is no report at all.
    stdout = err.stdout ?? '';
    stderr = err.stderr ?? '';
    if (!stdout.trim()) {
      console.error(
        JSON.stringify({ error: 'expo-doctor could not run', detail: String(err.message || err) })
      );
      process.exit(2);
    }
  }
  return stdout + stderr;
};

const text = await run();
const lines = text.split('\n');

// The failing checks are the lines prefixed with a multiplication sign.
const failingChecks = lines
  .filter((l) => l.trimStart().startsWith('✖'))
  .map((l) => l.trim().replace(/^✖\s*/, '').trim());

// The "out of date" table: a "package  expected  found" header row, then one row
// per package. It is NOT adjacent to the "N packages out of date." summary — a
// changelog list sits between them — so anchor on the header, not the summary.
const outdatedPackages = {};
const headerIdx = lines.findIndex((l) => /^\s*package\s+expected\s+found\s*$/i.test(l));
if (headerIdx !== -1) {
  for (let i = headerIdx + 1; i < lines.length; i++) {
    const raw = lines[i].trim();
    if (!raw) break; // blank line ends the table
    const parts = raw.split(/\s+/);
    if (parts.length < 3) break;
    if (!/^@?[a-z0-9][\w./-]*$/i.test(parts[0])) break;
    outdatedPackages[parts[0]] = { expected: parts[1], installed: parts[2] };
  }
}

// Schema errors: the doctor prints "Error validating fields in <file>:" then
// " Field: <path> - <message>" lines.
const schemaErrors = [];
let inSchema = false;
for (const l of lines) {
  if (l.startsWith('Error validating fields')) {
    inSchema = true;
    continue;
  }
  if (inSchema) {
    const m = l.match(/^\s*Field:\s*(.+?)\s*-\s*(.+)$/);
    if (m) {
      schemaErrors.push({ field: m[1].trim(), message: m[2].trim() });
      continue;
    }
    if (l.trim() && !l.startsWith(' ')) inSchema = false;
  }
}

// React Native Directory issues: "  Unmaintained: x" / "  No metadata available: a, b"
const directoryIssues = [];
for (const l of lines) {
  const m = l.match(/^\s+(Unmaintained|No metadata available):\s*(.+)$/);
  if (m) {
    for (const pkg of m[2]
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)) {
      directoryIssues.push({ kind: m[1], package: pkg });
    }
  }
}

const intOf = (re) => {
  const m = text.match(re);
  return m ? parseInt(m[1], 10) : null;
};

console.log(
  JSON.stringify(
    {
      checksFailed: intOf(/(\d+) checks failed/),
      packagesOutOfDate: intOf(/(\d+) packages out of date/),
      failingChecks,
      outdatedPackages,
      schemaErrors,
      directoryIssues,
      raw: text
    },
    null,
    2
  )
);
