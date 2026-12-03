/**
 * The logic behind `yarn check:ios-upload-serialisation` (Story 16.62).
 *
 * App Store Connect has ONE build-number counter, and every iOS upload pipeline reads it
 * from the same place — `next_ios_build_number` in `fastlane/Fastfile` reads the latest
 * TestFlight build and adds one. Two uploads that OVERLAP therefore read the same number,
 * and App Store Connect refuses the second one.
 *
 * The overlap window is wide: the number is read at the START of the Fastlane lane, and the
 * upload that consumes it happens roughly 8 to 22 minutes later, after a full Xcode build.
 *
 * `concurrency.group` cannot read an external file, so the shared group name has to be
 * written into each workflow by hand. This module checks that the copies agree, and that
 * nothing uploads to App Store Connect while staying outside the group.
 *
 * Pure functions only: no file access, no process calls. The caller resolves paths and sets
 * the exit code.
 */

/** The config file: the single source of truth for the group name and who joins it. */
export const CONFIG_PATH = '.github/ios-upload-serialisation.json';

/**
 * Parse the config, stripping the documentation keys.
 *
 * `$comment` is documentation, like in `build-path-filters.json`, and every other `$`-prefixed
 * key is ignored too so the file can grow notes without breaking this parser.
 */
export const loadConfig = (raw) => {
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    throw new Error(`not valid JSON: ${error.message}`);
  }
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('expected a JSON object');
  }
  if (typeof parsed.group !== 'string' || !parsed.group.trim()) {
    throw new Error('missing a non-empty "group"');
  }
  if (!Array.isArray(parsed.workflows) || parsed.workflows.length === 0) {
    throw new Error('missing a non-empty "workflows" array');
  }
  return {
    group: parsed.group.trim(),
    workflows: parsed.workflows.map((entry) => ({
      file: entry.file,
      job: entry.job,
      what: entry.what ?? ''
    })),
    excluded: Array.isArray(parsed.excluded) ? parsed.excluded : []
  };
};

/**
 * Find the `concurrency:` block at the top level of a workflow file.
 *
 * The block is YAML, but this repo declares no YAML parser (js-yaml is only transitive), so
 * the block is read as text — the same approach `scripts/lib/build-path-filters.mjs` takes.
 *
 * It matches the FIRST top-level `concurrency:` — one that starts at column zero. A
 * job-level `concurrency:` is indented, so it does not match, which is what we want: the
 * group that matters is the workflow-level one.
 */
export const findWorkflowConcurrency = (text) => {
  const lines = text.split('\n');
  const start = lines.findIndex((line) => /^concurrency:\s*$/.test(line));
  if (start === -1) return null;

  const body = [];
  for (let i = start + 1; i < lines.length; i++) {
    const line = lines[i];
    // A blank line ends the block.
    if (!line.trim()) {
      if (body.length) break;
      continue;
    }
    // A non-indented line ends the block.
    if (!/^\s/.test(line)) break;
    body.push(line);
  }
  return body.join('\n');
};

/**
 * Find the `concurrency:` block of a NAMED JOB.
 *
 * The App Store Connect group lives on the JOB, not on the workflow, because the
 * workflow-level group has a different job: it keeps the TAG in the group name so two
 * different RC tags never compete, while the job-level group is the one shared with the
 * other iOS pipelines.
 *
 * A job's keys are indented by two spaces under its `jobs.<id>:` key, and the job's own
 * `concurrency:` is indented by four. So the block is found by locating the job header
 * and then the first `concurrency:` at four-space indent before the next job header.
 */
export const findJobConcurrency = (text, jobId) => {
  const lines = text.split('\n');
  const header = `  ${jobId}:`;
  const start = lines.findIndex((line) => line === header || line.startsWith(`${header} `));
  if (start === -1) return null;

  const body = [];
  let seenConcurrency = false;
  for (let i = start + 1; i < lines.length; i++) {
    const line = lines[i];
    // The next job (or a top-level key) ends this job's block.
    if (/^ {2}[a-z0-9_-]+:/.test(line)) break;
    if (/^[^\s#]/.test(line)) break;
    if (/^ {4}concurrency:\s*$/.test(line)) {
      seenConcurrency = true;
      for (let j = i + 1; j < lines.length; j++) {
        const inner = lines[j];
        if (!inner.trim()) {
          if (body.length) break;
          continue;
        }
        if (!/^ {6}/.test(inner)) break;
        body.push(inner);
      }
      break;
    }
    if (seenConcurrency) break;
  }
  return body.length ? body.join('\n') : null;
};

/**
 * The `group:` value inside a concurrency block.
 *
 * The value may be quoted or bare. The comparison is on the literal, because that is what
 * GitHub compares — two groups are the same group only if the strings are equal.
 */
export const extractGroup = (concurrencyBody) => {
  if (!concurrencyBody) return null;
  const match = concurrencyBody.match(/^\s*group:\s*(.+?)\s*$/m);
  if (!match) return null;
  let value = match[1];
  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    value = value.slice(1, -1);
  }
  return value;
};

/**
 * Whether a concurrency block sets `cancel-in-progress: true`.
 *
 * This matters as much as the group name: a shared group with `cancel-in-progress: true`
 * would CANCEL an upload that is already in flight — exactly the partial-ship state the
 * Fastfile orders its steps to prevent. The default, when the key is absent, is `false`.
 */
export const extractsCancelInProgress = (concurrencyBody) => {
  if (!concurrencyBody) return null;
  const match = concurrencyBody.match(/^\s*cancel-in-progress:\s*(.+?)\s*$/m);
  if (!match) return false; // GitHub's default.
  let value = match[1];
  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    value = value.slice(1, -1);
  }
  return value === 'true';
};

/**
 * Whether the workflow runs a Fastlane lane that uploads to App Store Connect.
 *
 * The lanes are the ones that reach `ship_ios!`, which is the only place that reads the
 * build number. `ios adhoc` produces an IPA and stops, so it is deliberately NOT counted —
 * it reads no build number and cannot collide with an upload.
 */
const UPLOADING_LANES = [
  'fastlane ios beta',
  'fastlane ios nightly',
  'fastlane ios upload_release'
];

export const findUploadingLanes = (text) => UPLOADING_LANES.filter((lane) => text.includes(lane));

/**
 * Check the workflows against the config.
 *
 * `workflows` is an array of `{ file, text }`. `config` comes from `loadConfig`.
 *
 * A problem is reported for each of:
 *   - a workflow in the config whose group is NOT the shared one;
 *   - a workflow in the config that sets `cancel-in-progress: true`;
 *   - a workflow in the config that has no `concurrency:` block at all;
 *   - a workflow that uploads to App Store Connect but is not in the config — it would sit
 *     outside the group and race the uploads that are inside it.
 */
export const checkIosUploadSerialisation = ({ config, workflows }) => {
  const problems = [];
  const byFile = new Map(workflows.map((w) => [w.file, w.text]));

  for (const entry of config.workflows) {
    const text = byFile.get(entry.file);
    if (text === undefined) {
      problems.push({
        file: entry.file,
        kind: 'missing-workflow',
        message: `the config lists ${entry.file}, but it could not be read`
      });
      continue;
    }

    // The shared group lives on the JOB that uploads. The workflow-level group has a
    // different job — it keeps the tag in the group name so two different RC tags do
    // not compete — so the workflow-level block is not the one to check here.
    const body = findJobConcurrency(text, entry.job);
    if (!body) {
      problems.push({
        file: entry.file,
        kind: 'no-concurrency-block',
        message: `${entry.file} has no "concurrency:" block on the ${entry.job} job, so it cannot join the shared upload group`
      });
      continue;
    }

    const group = extractGroup(body);
    if (group !== config.group) {
      problems.push({
        file: entry.file,
        kind: 'wrong-group',
        message: `${entry.file}'s ${entry.job} job uses the concurrency group ${JSON.stringify(group)}, but every App Store Connect upload must use ${JSON.stringify(config.group)}`
      });
    }

    if (extractsCancelInProgress(body) === true) {
      problems.push({
        file: entry.file,
        kind: 'cancels-in-progress',
        message: `${entry.file}'s ${entry.job} job sets "cancel-in-progress: true" on the shared upload group — that would kill an upload already in flight, which is the partial ship the Fastfile exists to prevent`
      });
    }
  }

  // Anything that uploads but is not in the group races the ones that are.
  for (const workflow of workflows) {
    if (config.workflows.some((entry) => entry.file === workflow.file)) continue;
    const lanes = findUploadingLanes(workflow.text);
    if (lanes.length === 0) continue;
    const excluded = config.excluded.find((entry) => entry.file === workflow.file);
    if (excluded) continue;
    problems.push({
      file: workflow.file,
      kind: 'upload-outside-the-group',
      message: `${workflow.file} uploads to App Store Connect (${lanes.join(', ')}) but does not join the ${JSON.stringify(config.group)} group, so it can collide with an upload that is in flight`
    });
  }

  return { problems, group: config.group };
};
