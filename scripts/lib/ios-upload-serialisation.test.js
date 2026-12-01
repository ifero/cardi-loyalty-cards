/**
 * @jest-environment node
 */
// Unit tests for the App Store Connect upload-serialisation primitives behind
// `yarn check:ios-upload-serialisation` (Story 16.62).
//
// WHY A SUBPROCESS: ios-upload-serialisation.mjs is a plain Node ESM module in scripts/,
// and Jest compiles through babel.config.test.js, which targets Hermes/React Native and
// emits CommonJS; `moduleFileExtensions` also omits `mjs`. Rather than change the transform
// for every app test to reach a build script, every case is evaluated in one real
// `node --input-type=module` child — the same approach build-path-filters.test.js,
// story-catalogue.test.js, story-refs.test.js and signing-fingerprints.test.js take, and the
// same ESM semantics CI runs.
//
// WHY THIS FILE EARNS ITS KEEP: this guard decides whether two iOS uploads can collide over
// App Store Connect's single build-number counter. A false negative is not a red X — it is a
// release refused by Apple, with the reason on Apple's side and nothing in our logs. A false
// positive blocks a release for no reason. Both are expensive, so the textual parsing —
// which is textual because this repo declares no YAML parser — is pinned here.
//
// Assertions are on problem `kind`s, never prose, so messages stay editable.

const { execFileSync } = require('node:child_process');
const { pathToFileURL } = require('node:url');

const MODULE_URL = pathToFileURL(require.resolve('./ios-upload-serialisation.mjs')).href;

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

const CONFIG = {
  group: 'appstore-connect-upload',
  workflows: [
    { file: 'rc.yml', job: 'ios' },
    { file: 'nightly.yml', job: 'ios' }
  ],
  excluded: [{ file: 'adhoc.yml', reason: 'no upload' }]
};

// A workflow with every shape the scanner has to survive: a comment inside the block, a
// blank line, and a job-level `concurrency:` further down that a run-on scanner would
// swallow.
const WORKFLOW_YAML = [
  'name: Example',
  '',
  'on:',
  '  push:',
  '    branches: [main]',
  '',
  '# The WORKFLOW-level group, which has a different job: it keeps the tag in the group',
  '# name so two different RC tags never compete. It must NOT be the shared upload group.',
  'concurrency:',
  '  # A comment inside the block must be skipped, not parsed.',
  '  group: ${{ github.workflow }}-${{ github.ref_name }}',
  '  cancel-in-progress: false',
  '',
  'jobs:',
  '  ios:',
  '    runs-on: macos-latest',
  '    concurrency:',
  '      # The JOB-level group: the shared App Store Connect one.',
  '      group: appstore-connect-upload',
  '      cancel-in-progress: false',
  '    steps:',
  '      - run: bundle exec fastlane ios beta'
].join('\n');

describe('loadConfig', () => {
  it('reads the group and the workflow list', () => {
    const raw = JSON.stringify({
      $comment: ['documentation'],
      group: 'appstore-connect-upload',
      workflows: [{ file: 'a.yml', job: 'ios', what: 'x' }],
      excluded: [{ file: 'b.yml', reason: 'y' }]
    });
    const out = evaluate(`${importModule}
      const c = m.loadConfig(${JSON.stringify(raw)});
      console.log(JSON.stringify({ group: c.group, workflows: c.workflows.length, excluded: c.excluded.length }));
    `);
    expect(out).toEqual({ group: 'appstore-connect-upload', workflows: 1, excluded: 1 });
  });

  it('rejects a missing group', () => {
    const out = evaluate(`${importModule}
      try { m.loadConfig(${JSON.stringify(JSON.stringify({ workflows: [] }))}); console.log(JSON.stringify({ ok: true })); }
      catch (e) { console.log(JSON.stringify({ ok: false })); }
    `);
    expect(out).toEqual({ ok: false });
  });

  it('rejects invalid JSON', () => {
    const out = evaluate(`${importModule}
      try { m.loadConfig('{not json'); console.log(JSON.stringify({ ok: true })); }
      catch (e) { console.log(JSON.stringify({ ok: false })); }
    `);
    expect(out).toEqual({ ok: false });
  });
});

describe('findWorkflowConcurrency', () => {
  it('finds the workflow-level block, which is NOT the upload group', () => {
    // The workflow-level group keeps the tag in its name, so two different RC tags do
    // not compete. It is deliberately a different group from the upload one.
    const out = evaluate(`${importModule}
      const body = m.findWorkflowConcurrency(${JSON.stringify(WORKFLOW_YAML)});
      console.log(JSON.stringify({
        group: m.extractGroup(body),
        jobLevelLeaked: body.includes('appstore-connect-upload')
      }));
    `);
    expect(out.group).toBe('${{ github.workflow }}-${{ github.ref_name }}');
    expect(out.jobLevelLeaked).toBe(false);
  });

  it('returns null when there is no top-level block', () => {
    const out = evaluate(`${importModule}
      console.log(JSON.stringify({ body: m.findWorkflowConcurrency('name: x\\non: push\\n') }));
    `);
    expect(out.body).toBeNull();
  });
});

describe('findJobConcurrency', () => {
  it('finds the job-level block and ignores the workflow-level one', () => {
    const out = evaluate(`${importModule}
      const body = m.findJobConcurrency(${JSON.stringify(WORKFLOW_YAML)}, 'ios');
      const workflowBody = m.findWorkflowConcurrency(${JSON.stringify(WORKFLOW_YAML)});
      console.log(JSON.stringify({
        jobGroup: m.extractGroup(body),
        workflowGroup: m.extractGroup(workflowBody)
      }));
    `);
    expect(out.jobGroup).toBe('appstore-connect-upload');
    // The workflow-level group is a different thing and must not be mistaken for it.
    expect(out.workflowGroup).not.toBe('appstore-connect-upload');
  });

  it('returns null for a job that does not exist', () => {
    const out = evaluate(`${importModule}
      console.log(JSON.stringify({ body: m.findJobConcurrency(${JSON.stringify(WORKFLOW_YAML)}, 'nope') }));
    `);
    expect(out.body).toBeNull();
  });
});

describe('extractGroup', () => {
  it.each([
    ['  group: appstore-connect-upload', 'appstore-connect-upload'],
    ['  group: "appstore-connect-upload"', 'appstore-connect-upload'],
    ["  group: 'appstore-connect-upload'", 'appstore-connect-upload'],
    [
      '  group: ${{ github.workflow }}-${{ github.ref_name }}',
      '${{ github.workflow }}-${{ github.ref_name }}'
    ]
  ])('reads %j', (body, expected) => {
    const out = evaluate(`${importModule}
      console.log(JSON.stringify({ value: m.extractGroup(${JSON.stringify(body)}) }));
    `);
    expect(out.value).toBe(expected);
  });

  it('returns null when there is no group key', () => {
    const out = evaluate(`${importModule}
      console.log(JSON.stringify({ value: m.extractGroup('  cancel-in-progress: true') }));
    `);
    expect(out.value).toBeNull();
  });
});

describe('extractsCancelInProgress', () => {
  it('reads true and false, and defaults to false', () => {
    const out = evaluate(`${importModule}
      console.log(JSON.stringify({
        t: m.extractsCancelInProgress('  cancel-in-progress: true'),
        f: m.extractsCancelInProgress('  cancel-in-progress: false'),
        d: m.extractsCancelInProgress('  group: g')
      }));
    `);
    expect(out).toEqual({ t: true, f: false, d: false });
  });
});

describe('findUploadingLanes', () => {
  it('finds the uploading lanes', () => {
    const out = evaluate(`${importModule}
      console.log(JSON.stringify({
        found: m.findUploadingLanes('bundle exec fastlane ios beta\\nbundle exec fastlane ios nightly')
      }));
    `);
    expect(out.found).toEqual(['fastlane ios beta', 'fastlane ios nightly']);
  });

  it('does not count the AdHoc lane, which never reaches App Store Connect', () => {
    const out = evaluate(`${importModule}
      console.log(JSON.stringify({ found: m.findUploadingLanes('bundle exec fastlane ios adhoc') }));
    `);
    expect(out.found).toEqual([]);
  });
});

describe('checkIosUploadSerialisation', () => {
  const run = (workflows) =>
    evaluate(`${importModule}
      const config = m.loadConfig(${JSON.stringify(JSON.stringify(CONFIG))});
      const workflows = ${JSON.stringify(workflows)};
      const { problems } = m.checkIosUploadSerialisation({ config, workflows });
      console.log(JSON.stringify(problems.map((p) => p.kind)));
    `);

  it('reports no problems for a correct setup', () => {
    expect(
      run([
        { file: 'rc.yml', text: WORKFLOW_YAML },
        { file: 'nightly.yml', text: WORKFLOW_YAML }
      ])
    ).toEqual([]);
  });

  it('reports a workflow in the wrong group', () => {
    const kinds = run([
      {
        file: 'rc.yml',
        text: WORKFLOW_YAML.replace('group: appstore-connect-upload', 'group: something-else')
      },
      { file: 'nightly.yml', text: WORKFLOW_YAML }
    ]);
    expect(kinds).toContain('wrong-group');
  });

  it('reports a workflow with no concurrency block', () => {
    const kinds = run([
      { file: 'rc.yml', text: 'name: x\n' },
      { file: 'nightly.yml', text: WORKFLOW_YAML }
    ]);
    expect(kinds).toContain('no-concurrency-block');
  });

  it('reports cancel-in-progress: true on the shared group', () => {
    const kinds = run([
      {
        file: 'rc.yml',
        text: WORKFLOW_YAML.replace(
          '      group: appstore-connect-upload\n      cancel-in-progress: false',
          '      group: appstore-connect-upload\n      cancel-in-progress: true'
        )
      },
      { file: 'nightly.yml', text: WORKFLOW_YAML }
    ]);
    expect(kinds).toContain('cancels-in-progress');
  });

  it('reports a job with no concurrency block', () => {
    const kinds = run([
      { file: 'rc.yml', text: WORKFLOW_YAML.replace(/ {4}concurrency:\n(?: {6}.*\n)+/, '') },
      { file: 'nightly.yml', text: WORKFLOW_YAML }
    ]);
    expect(kinds).toContain('no-concurrency-block');
  });

  it('does not care what the workflow-level group says', () => {
    // The workflow-level group has a different job (it keeps the tag in the name so two
    // RC tags never compete). Only the job-level group is the upload group.
    const kinds = run([
      {
        file: 'rc.yml',
        text: WORKFLOW_YAML.replace(
          '${{ github.workflow }}-${{ github.ref_name }}',
          'anything-at-all'
        )
      },
      { file: 'nightly.yml', text: WORKFLOW_YAML }
    ]);
    expect(kinds).toEqual([]);
  });

  it('reports a workflow that uploads but never joined the group', () => {
    const kinds = run([
      { file: 'rc.yml', text: WORKFLOW_YAML },
      { file: 'nightly.yml', text: WORKFLOW_YAML },
      { file: 'rogue.yml', text: 'name: rogue\n      - run: bundle exec fastlane ios beta\n' }
    ]);
    expect(kinds).toContain('upload-outside-the-group');
  });

  it('does not report an upload-free workflow outside the group', () => {
    expect(
      run([
        { file: 'rc.yml', text: WORKFLOW_YAML },
        { file: 'nightly.yml', text: WORKFLOW_YAML },
        { file: 'adhoc.yml', text: 'name: adhoc\n      - run: bundle exec fastlane ios adhoc\n' }
      ])
    ).toEqual([]);
  });

  it('reports a listed workflow that cannot be read', () => {
    const kinds = run([{ file: 'nightly.yml', text: WORKFLOW_YAML }]);
    expect(kinds).toContain('missing-workflow');
  });
});
