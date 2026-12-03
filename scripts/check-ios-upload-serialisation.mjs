#!/usr/bin/env node
/**
 * Enforce that every workflow which uploads to App Store Connect shares ONE concurrency
 * group — `.github/ios-upload-serialisation.json` is the single source of truth for the
 * group name and for who joins it (Story 16.62).
 *
 * WHY THIS EXISTS. App Store Connect has one build-number counter, and all three iOS
 * upload pipelines read it from the same place: `next_ios_build_number` in
 * `fastlane/Fastfile` reads the latest TestFlight build and adds one. Two uploads that
 * OVERLAP read the same number, and App Store Connect refuses the second one.
 *
 * The window is wide — the number is read at the START of the Fastlane lane, and the upload
 * that consumes it happens roughly 8 to 22 minutes later, after a full Xcode build — so an
 * RC, a nightly and a store upload starting within ~20 minutes of each other collide.
 *
 * Nothing prevented that. Each workflow had its own `concurrency` group, and those groups
 * are per-workflow, so the three pipelines never saw each other. `fastlane/Fastfile`
 * documents the hazard in prose and asks a human to "never let a release overlap a nightly
 * or RC run". A discipline that depends on nobody being in a hurry is not a lock.
 *
 * WHY A GUARD RATHER THAN AN EXTRACTION. `concurrency.group` cannot reference an external
 * file — GitHub evaluates it before the job starts, with no file access — so the group name
 * has to be duplicated into each workflow. That duplication is irreducible, exactly like
 * `on.push.paths` (see `build-path-filters.json`). What is fixable is that it used to be
 * silent: a copy that drifted, or a fourth workflow that started uploading without joining,
 * would reintroduce the collision with nothing to say so.
 *
 * The comparison lives in `scripts/lib/ios-upload-serialisation.mjs` (pure, unit-tested);
 * this file only resolves paths, prints, and sets the exit code.
 */

import { appendFileSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  CONFIG_PATH,
  checkIosUploadSerialisation,
  loadConfig
} from './lib/ios-upload-serialisation.mjs';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const read = (relative) => {
  try {
    return readFileSync(path.join(repoRoot, relative), 'utf8');
  } catch (error) {
    console.error(`[check-ios-upload-serialisation] cannot read ${relative}: ${error.message}`);
    process.exit(1);
  }
};

let config;
try {
  config = loadConfig(read(CONFIG_PATH));
} catch (error) {
  console.error(`[check-ios-upload-serialisation] ${CONFIG_PATH} is not usable: ${error.message}`);
  process.exit(1);
}

// Every workflow is read, not just the configured ones: the guard must also catch a
// workflow that uploads and was never added to the config.
const WORKFLOW_DIR = '.github/workflows';
const allWorkflowFiles = readdirSync(path.join(repoRoot, WORKFLOW_DIR))
  .filter((name) => name.endsWith('.yml') || name.endsWith('.yaml'))
  .map((name) => `${WORKFLOW_DIR}/${name}`)
  .sort();

const workflows = allWorkflowFiles.map((file) => ({ file, text: read(file) }));

const { problems, group } = checkIosUploadSerialisation({ config, workflows });

const writeSummary = (markdown) => {
  const summaryFile = process.env.GITHUB_STEP_SUMMARY;
  if (!summaryFile) return;
  try {
    appendFileSync(summaryFile, markdown);
  } catch {
    /* summary is best-effort */
  }
};

if (problems.length === 0) {
  console.log(
    `[check-ios-upload-serialisation] OK — ${config.workflows.length} workflow(s) share the ` +
      `"${group}" concurrency group, and ${config.excluded.length} upload-free workflow(s) ` +
      'stay out of it.'
  );
  writeSummary(
    '### ✅ iOS uploads are serialised\n\n' +
      `Every App Store Connect upload joins the \`${group}\` concurrency group ` +
      `(\`${CONFIG_PATH}\`).\n`
  );
  process.exit(0);
}

console.error(`[check-ios-upload-serialisation] ${problems.length} problem(s):`);
for (const { kind, message } of problems) {
  console.error(`  ✘ [${kind}] ${message}`);
  // Single-line GitHub annotation — the multi-line fix hints stay in the log.
  console.error(`::error::${kind}: ${message.split('\n')[0]}`);
}
console.error(
  `\nEdit \`${CONFIG_PATH}\` first, then mirror the change into the workflow named above.\n` +
    'Every App Store Connect upload must use the SAME concurrency group, and that group must\n' +
    'set `cancel-in-progress: false`: cancelling an upload midway is exactly the partial ship\n' +
    'the Fastfile orders its steps to prevent. A queued run waits its turn instead.\n\n' +
    'The AdHoc build (`ios-release.yml`) is deliberately outside the group — it produces an IPA\n' +
    'artifact and never reaches App Store Connect, so it reads no build number and cannot\n' +
    'collide with an upload. If a genuinely upload-free workflow is added, list it under\n' +
    '"excluded" in the config with the reason, so the guard can tell it apart from an\n' +
    'upload that forgot to join.'
);

writeSummary(
  '### ❌ iOS uploads are not serialised\n\n' +
    `Every App Store Connect upload must join the shared concurrency group ` +
    `(\`${CONFIG_PATH}\`).\n\n` +
    problems.map(({ kind, message }) => `- **${kind}** — ${message.split('\n')[0]}`).join('\n') +
    '\n'
);
process.exit(1);
