import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { SHARE_BASE_URL } from '@/core/sharing/share-url';

/**
 * The public site's allow-list (Story 18.9, decision 2; ADR-2026-11-04-001).
 *
 * `docs/` holds the landing page and the privacy policy, but also the PRD, the architecture
 * and the sprint artifacts. GitHub Pages used to publish all of it. `site-deploy.yml` now
 * publishes an explicit allow-list to cardiapp.eu, and this test is what stops the list
 * from quietly growing, and stops a published page from linking to a file that is not on it
 * (a 404 on the live site, or worse, a reason to widen the list without thinking).
 *
 * The workflow file is read as text, not parsed as YAML: `js-yaml` is only a transitive
 * dependency here, and the values live on single, clearly named lines.
 */
const repoRoot = path.resolve(__dirname, '..');
const read = (...segments: string[]): string =>
  fs.readFileSync(path.join(repoRoot, ...segments), 'utf8');

const WORKFLOW = read('.github', 'workflows', 'site-deploy.yml');
const SITE_URL = 'https://cardiapp.eu/';
const STUBS_DIR = path.join('.github', 'pages-redirect-stubs');

const envList = (name: string): string[] => {
  const value = WORKFLOW.match(new RegExp(`^\\s+${name}: '([^']*)'$`, 'm'))?.[1];
  if (value === undefined) throw new Error(`${name} not found in site-deploy.yml`);
  return value.split(/\s+/).filter(Boolean);
};

const SITE_FILES = envList('SITE_FILES');
const SITE_OPTIONAL_FILES = envList('SITE_OPTIONAL_FILES');
const SITE_TREES = envList('SITE_TREES');
const SITE_OPTIONAL_TREES = envList('SITE_OPTIONAL_TREES');
const SITE_TREE_EXCLUDE = envList('SITE_TREE_EXCLUDE');

const listTree = (relative: string): string[] =>
  fs
    .readdirSync(path.join(repoRoot, 'docs', relative), { withFileTypes: true, recursive: true })
    .filter((entry) => entry.isFile())
    .map((entry) =>
      path.relative(path.join(repoRoot, 'docs'), path.join(entry.parentPath, entry.name))
    )
    .map((p) => p.split(path.sep).join('/'));

/** Exactly what the workflow's stage step copies, computed from the same values. */
const publishedSet = (): Set<string> => {
  const files = [...SITE_FILES, ...SITE_OPTIONAL_FILES].filter((f) =>
    fs.existsSync(path.join(repoRoot, 'docs', f))
  );
  const treeFiles = [...SITE_TREES, ...SITE_OPTIONAL_TREES]
    .filter((tree) => fs.existsSync(path.join(repoRoot, 'docs', tree)))
    .flatMap(listTree)
    .filter((p) => !SITE_TREE_EXCLUDE.includes(path.posix.basename(p)));
  return new Set([...files, ...treeFiles]);
};

/** Every local reference (href, src, url()) in a published text file, resolved from `docs/`. */
const localReferences = (file: string): string[] => {
  const text = read('docs', file);
  const raw = [
    ...[...text.matchAll(/\b(?:href|src)="([^"]*)"/g)].map((m) => m[1] ?? ''),
    ...[...text.matchAll(/url\(\s*['"]?([^'")]+)['"]?\s*\)/g)].map((m) => m[1] ?? '')
  ];
  return raw
    .filter((ref) => !/^(?:[a-z][a-z0-9+.-]*:|#|\/\/)/i.test(ref) && ref !== '')
    .map((ref) => ref.replace(/[?#].*$/, ''))
    .map((ref) => path.posix.normalize(path.posix.join(path.posix.dirname(file), ref)));
};

/** The `run:` block of a workflow step, de-indented, exactly as CI runs it. */
const stepScript = (name: string): string => {
  const step = WORKFLOW.split(`- name: ${name}\n`)[1]?.split(/\n\n(?: {6}- | {2}\w)/)[0];
  const block = step?.split(' run: |\n')[1];
  if (block === undefined) throw new Error(`Step "${name}" not found in site-deploy.yml`);
  return block
    .split('\n')
    .map((line) => line.replace(/^ {10}/, ''))
    .join('\n');
};

/**
 * Runs the stage step with `bash` in a fresh temp dir whose `source/` is a one-commit git repo
 * holding a copy of `docs/`. `mutate` edits that copy first. Returns the `_site/` file list.
 */
const runStage = (mutate: (docs: string) => void = () => {}): string[] => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'site-stage-'));
  try {
    const docs = path.join(dir, 'source', 'docs');
    fs.cpSync(path.join(repoRoot, 'docs'), docs, { recursive: true });
    mutate(docs);
    // Git hooks export GIT_DIR and friends. Inherited, they point `git init` at the real
    // repository (it once set core.bare there), so the temp repo gets an environment without them.
    // The cast is deliberate: `Object.fromEntries` widens every value to `string`, and the Expo
    // types that `expo start` generates (`expo-env.d.ts`) narrow `process.env.NODE_ENV` to a
    // literal union. CI never has those generated files, so this must type-check with and
    // without them -- do not "simplify" the cast away.
    const gitEnv = {
      ...Object.fromEntries(
        Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_'))
      ),
      NODE_ENV: 'test'
    } as NodeJS.ProcessEnv;
    const git = (...args: string[]) =>
      execFileSync('git', ['-C', path.join(dir, 'source'), ...args], {
        stdio: 'ignore',
        env: gitEnv
      });
    git('init', '-q');
    git('-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '--allow-empty', '-m', 't');

    execFileSync('bash', ['-c', stepScript('Stage the allow-listed files')], {
      cwd: dir,
      stdio: 'pipe',
      env: {
        NODE_ENV: 'test',
        PATH: process.env.PATH,
        SITE_FILES: SITE_FILES.join(' '),
        SITE_OPTIONAL_FILES: SITE_OPTIONAL_FILES.join(' '),
        SITE_TREES: SITE_TREES.join(' '),
        SITE_OPTIONAL_TREES: SITE_OPTIONAL_TREES.join(' '),
        SITE_TREE_EXCLUDE: SITE_TREE_EXCLUDE.join(' '),
        GITHUB_STEP_SUMMARY: path.join(dir, 'summary.md')
      }
    });

    const site = path.join(dir, '_site');
    return fs
      .readdirSync(site, { withFileTypes: true, recursive: true })
      .filter((entry) => entry.isFile())
      .map((entry) => path.relative(site, path.join(entry.parentPath, entry.name)))
      .map((p) => p.split(path.sep).join('/'))
      .sort();
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
};

const AASA = '.well-known/apple-app-site-association';
const ASSETLINKS = '.well-known/assetlinks.json';

/**
 * Runs a deploy step with `bash` in a temp dir whose `_site/` holds `files` from `docs/`, with
 * the bash script `body` standing in for the network tool `tool`. Returns the step's stdout.
 */
const runStep = (name: string, files: string[], tool: string, body: string): string => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'site-step-'));
  try {
    for (const f of files) {
      fs.cpSync(path.join(repoRoot, 'docs', f), path.join(dir, '_site', f), { recursive: true });
    }
    fs.writeFileSync(path.join(dir, tool), `#!/bin/bash\n${body}\n`, { mode: 0o755 });
    return execFileSync('bash', ['-c', stepScript(name)], {
      cwd: dir,
      encoding: 'utf8',
      stdio: 'pipe',
      env: {
        NODE_ENV: 'test',
        PATH: `${dir}:${process.env.PATH}`,
        RUNNER_TEMP: dir,
        SITE_URL: SITE_URL.slice(0, -1),
        SITE_ROOT: 'www',
        SITE_FILES: SITE_FILES.join(' '),
        SITE_OPTIONAL_FILES: SITE_OPTIONAL_FILES.join(' '),
        SITE_TREES: SITE_TREES.join(' '),
        SITE_OPTIONAL_TREES: SITE_OPTIONAL_TREES.join(' '),
        OVH_SFTP_HOST: 'host',
        OVH_SFTP_USER: 'user',
        LFTP_PASSWORD: 'password',
        OVH_SFTP_KNOWN_HOSTS: 'key'
      }
    });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
};

/** A `curl` that serves `_site/`, with the AASA answered as `status` and `type`. */
const fakeCurl = ({ status = '200', type = 'application/json', body = 'cat' } = {}): string => `
while [ $# -gt 0 ]; do
  case "$1" in
    -o) out="$2"; shift ;;
    -w) write=1; shift ;;
    -H | -D | --retry | --retry-delay | --max-time) shift ;;
    http*) url="$1" ;;
  esac
  shift
done
case "$url" in
  http://* | https://www.*) printf 'HTTP/1.1 301\\r\\nlocation: ${SITE_URL}\\r\\n'; exit ;;
esac
file="\${url#${SITE_URL}}"
case "$file" in '' | */) file="\${file}index.html" ;; esac
answer='200 application/json'
if [ "$file" = ${AASA} ]; then
  answer='${status} ${type}'
  ${body} "_site/$file" > "$out"
else
  cat "_site/$file" > "$out"
fi
[ -z "$write" ] || printf '%s' "$answer"`;

describe('public site allow-list (site-deploy.yml)', () => {
  it('publishes the pages, the stylesheet, .htaccess and the .well-known files, and nothing else', () => {
    expect(SITE_FILES).toEqual(['index.html', 'privacy-policy.html', 'style.css']);
    expect(SITE_OPTIONAL_FILES).toEqual(['.htaccess', AASA, ASSETLINKS]);
    expect(SITE_TREES).toEqual(['assets']);
    expect(SITE_OPTIONAL_TREES).toEqual(['card']);
    expect(SITE_TREE_EXCLUDE).toEqual(['README.md']);
  });

  it('deploys on a push that touches exactly the allow-list, the stubs or the workflow', () => {
    const pushBlock = WORKFLOW.match(/^ {2}push:\n([\s\S]*?)\n {2}workflow_dispatch:/m)?.[1];
    expect(pushBlock).toBeDefined();
    const paths = [...(pushBlock ?? '').matchAll(/^ {6}- '([^']+)'$/gm)].map((m) => m[1]);

    expect(paths.sort()).toEqual(
      [
        ...SITE_FILES.map((f) => `docs/${f}`),
        ...SITE_OPTIONAL_FILES.map((f) => `docs/${f}`),
        ...SITE_TREES.map((t) => `docs/${t}/**`),
        ...SITE_OPTIONAL_TREES.map((t) => `docs/${t}/**`),
        '.github/pages-redirect-stubs/**',
        '.github/workflows/site-deploy.yml'
      ].sort()
    );
  });

  it('rolls back by deploying the dispatched ref, while the Pages stubs never follow it', () => {
    expect(WORKFLOW).toMatch(/^ {2}workflow_dispatch:\n {4}inputs:\n {6}ref:\n/m);
    expect(WORKFLOW).toContain('ref: ${{ inputs.ref || github.sha }}');

    const pagesJob = WORKFLOW.slice(WORKFLOW.indexOf('\n  pages:\n'))
      .split('\n')
      .filter((line) => !line.trim().startsWith('#'))
      .join('\n');
    expect(pagesJob).toContain('needs: deploy');
    expect(pagesJob).not.toContain('inputs.ref');
  });

  it('keeps every required file present and leaves the private documents out', () => {
    const published = publishedSet();

    for (const f of [...SITE_FILES, ...SITE_OPTIONAL_FILES]) expect(published).toContain(f);
    for (const p of published) {
      expect(p).not.toMatch(/\.(md|ya?ml)$/i);
      expect(p).not.toMatch(/^(sprint-artifacts|design|ux-designs|analysis|store|schemas)\//);
    }
    expect(published).not.toContain('ux-design-directions.html');
    expect(published).not.toContain('help.json');
    expect(published).not.toContain('assets/screenshots/README.md');
    // The tree really is published, not silently empty.
    expect([...published].some((p) => p.startsWith('assets/'))).toBe(true);
    expect([...published]).toContain('card/index.html');
    expect([...published]).toContain('card/share-token.js');
  });

  it('stages exactly the allow-list when the workflow step runs', () => {
    expect(runStage()).toEqual([...publishedSet()].sort());
  }, 30000);

  it('fails the stage step on a symlink in an allow-listed tree', () => {
    expect(() =>
      runStage((docs) => fs.symlinkSync('../prd.md', path.join(docs, 'assets', 'leak.md')))
    ).toThrow();
  }, 30000);

  it('fails the stage step when .well-known itself is a symlink', () => {
    expect(() =>
      runStage((docs) => {
        fs.renameSync(path.join(docs, '.well-known'), path.join(docs, 'elsewhere'));
        fs.symlinkSync('elsewhere', path.join(docs, '.well-known'));
      })
    ).toThrow();
  }, 30000);

  it('stages a ref older than Story 18.8 without the optional card tree (rollback)', () => {
    const staged = runStage((docs) => fs.rmSync(path.join(docs, 'card'), { recursive: true }));

    expect(staged.some((p) => p.startsWith('card/'))).toBe(false);
    expect(staged).toContain('index.html');
    expect(staged).toContain('style.css');
  }, 30000);

  it('stages a ref older than Story 18.10 without the .well-known files (rollback)', () => {
    const staged = runStage((docs) =>
      fs.rmSync(path.join(docs, '.well-known'), { recursive: true })
    );

    expect(staged.some((p) => p.startsWith('.well-known/'))).toBe(false);
    expect(staged).toContain('.htaccess');
  }, 30000);

  it('uploads the .well-known files one by one, into a directory it creates and never mirrors', () => {
    const upload = (files: string[]) => runStep('Upload over SFTP', files, 'lftp', 'cat "$2"');
    const lines = upload([...SITE_FILES, ...SITE_OPTIONAL_FILES, 'assets', 'card']).split('\n');

    const mkdir = lines.indexOf('mkdir -p -f ".well-known"');
    expect(mkdir).toBeGreaterThan(-1);
    for (const f of [AASA, ASSETLINKS]) {
      expect(lines.indexOf(`put "_site/${f}" -o "${f}"`)).toBeGreaterThan(mkdir);
    }
    expect(lines.filter((l) => l.startsWith('mirror') && l.includes('.well-known'))).toEqual([]);
    // A rollback to an older ref does not touch the live directory at all.
    expect(upload([...SITE_FILES, 'assets'])).not.toContain('.well-known');
  }, 30000);

  describe('live check of the .well-known files', () => {
    const verify = (files: string[], curl: string) =>
      runStep('Verify the live site', [...SITE_FILES, ...files], 'curl', curl);

    it('passes on a 200 JSON answer identical to the staged copy', () => {
      const out = verify([AASA, ASSETLINKS], fakeCurl());

      expect(out).toContain(`OK  ${SITE_URL}${AASA}`);
      expect(out).toContain(`OK  ${SITE_URL}${ASSETLINKS}`);
    }, 30000);

    it('is skipped when the deployed ref has no .well-known files', () => {
      expect(verify([], fakeCurl())).not.toContain('.well-known');
    }, 30000);

    it.each([
      ['a redirect', { status: '301' }],
      ['a wrong content type', { type: 'text/plain' }],
      ['different bytes', { body: 'wc' }]
    ])(
      'fails on %s',
      (_name, answer) => {
        let stdout = '';
        try {
          verify([AASA, ASSETLINKS], fakeCurl(answer));
        } catch (error) {
          stdout = (error as { stdout: string }).stdout;
        }
        expect(stdout).toContain(`::error::${SITE_URL}${AASA}`);
      },
      30000
    );
  });

  it('fails the stage step when a required file is missing', () => {
    expect(() => runStage((docs) => fs.rmSync(path.join(docs, 'style.css')))).toThrow();
  }, 30000);

  it.each(['index.html', 'privacy-policy.html', 'style.css', 'card/index.html'])(
    '%s links only to files on the allow-list',
    (file) => {
      const published = publishedSet();
      const outside = localReferences(file).filter((ref) => !published.has(ref));

      expect(outside).toEqual([]);
    }
  );

  it.each(['index.html', 'privacy-policy.html'])('%s carries no old GitHub Pages URL', (file) => {
    expect(read('docs', file)).not.toContain('github.io');
  });

  it('names cardiapp.eu as the canonical og:url', () => {
    expect(read('docs', 'index.html')).toContain(
      `<meta property="og:url" content="${SITE_URL}" />`
    );
  });

  it('redirects only HTTP and www to the HTTPS apex, and serves the AASA as JSON', () => {
    const rules = read('docs', '.htaccess')
      .split('\n')
      .filter((line) => !line.trim().startsWith('#') && line.trim() !== '');

    expect(rules).toEqual([
      'RewriteEngine On',
      'RewriteCond %{HTTP_HOST} ^www\\.cardiapp\\.eu$ [NC]',
      'RewriteRule ^(.*)$ https://cardiapp.eu/$1 [R=301,L]',
      'RewriteCond %{SERVER_PORT} ^80$',
      'RewriteRule ^(.*)$ https://cardiapp.eu/$1 [R=301,L]',
      '<Files "apple-app-site-association">',
      '  ForceType application/json',
      '</Files>'
    ]);
  });
});

describe('universal links and App Links (Story 18.10)', () => {
  const { expo } = JSON.parse(read('app.json')) as {
    expo: {
      scheme: string;
      runtimeVersion: unknown;
      ios: { associatedDomains: string[]; appleTeamId: string; bundleIdentifier: string };
      android: { package: string; intentFilters: unknown[] };
    };
  };
  const { host, pathname } = new URL(SHARE_BASE_URL);

  it('the site and the iOS app name each other', () => {
    expect(expo.ios.associatedDomains).toEqual([`applinks:${host}`]);
    expect(JSON.parse(read('docs', AASA))).toEqual({
      applinks: {
        details: [
          {
            appIDs: [`${expo.ios.appleTeamId}.${expo.ios.bundleIdentifier}`],
            components: [{ '/': `${pathname}*` }]
          }
        ]
      }
    });
  });

  it('the site and the Android app name each other', () => {
    expect(expo.android.intentFilters).toEqual([
      {
        action: 'VIEW',
        autoVerify: true,
        data: [{ scheme: 'https', host, path: pathname }],
        category: ['BROWSABLE', 'DEFAULT']
      }
    ]);
    const [statement, ...others] = JSON.parse(read('docs', ASSETLINKS)) as {
      relation: string[];
      target: { package_name: string; sha256_cert_fingerprints: string[] };
    }[];
    expect(others).toEqual([]);
    if (!statement) throw new Error('assetlinks.json holds no statement');
    expect(statement.relation).toEqual(['delegate_permission/common.handle_all_urls']);
    expect(statement.target.package_name).toBe(expo.android.package);
    // The upload key (AdHoc APK), then the two the Play Console lists for Play-installed apps.
    // Never the Expo template's debug key: it is public, so anyone could claim share links.
    expect(statement.target.sha256_cert_fingerprints).toEqual([
      'EA:DA:CC:6C:6E:ED:E8:CC:8C:ED:AC:33:84:7C:25:A6:C8:BA:D2:81:40:79:27:78:B9:36:8D:99:FC:7E:1E:07',
      'B1:62:CA:53:5B:16:25:0D:E7:DF:F8:44:25:85:0E:EA:6E:63:66:50:03:0F:97:B5:BC:6D:4A:EC:52:33:9B:84',
      'E9:6D:D2:15:07:53:BB:28:A8:56:77:55:D0:A3:4D:49:03:D7:5A:F5:3B:18:A0:CD:43:06:F4:E2:8B:6B:6D:8C'
    ]);
  });

  it('keeps the custom scheme and the appVersion runtime policy', () => {
    expect(expo.scheme).toBe('cardi');
    expect(expo.runtimeVersion).toEqual({ policy: 'appVersion' });
  });
});

describe('GitHub Pages redirect stubs', () => {
  const STUBS: Record<string, string> = {
    'index.html': SITE_URL,
    'privacy-policy.html': `${SITE_URL}privacy-policy.html`
  };

  it('publishes exactly the two stubs', () => {
    expect(
      fs
        .readdirSync(path.join(repoRoot, STUBS_DIR))
        .filter((name) => !name.startsWith('.'))
        .sort()
    ).toEqual(Object.keys(STUBS).sort());
  });

  it.each(Object.entries(STUBS))(
    '%s forwards to %s by refresh, canonical and plain link',
    (stub, target) => {
      const html = read(STUBS_DIR, stub);

      expect(html).toContain(`<meta http-equiv="refresh" content="0; url=${target}" />`);
      expect(html).toContain(`<link rel="canonical" href="${target}" />`);
      expect(html).toContain(`<a href="${target}">`);
      // A stub links nowhere else: no asset, no other page on the old host.
      const otherRefs = [...html.matchAll(/\b(?:href|src|url)=["']?([^"'\s>]+)/g)]
        .map((m) => m[1])
        .filter((ref) => ref !== target);
      expect(otherRefs).toEqual([]);
    }
  );
});
