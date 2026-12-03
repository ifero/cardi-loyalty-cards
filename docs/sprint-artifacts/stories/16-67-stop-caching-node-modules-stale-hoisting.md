---
baseline_commit: 'aa3f41242316a7d85b5230f1216801da4b2ceac9'
title: 'Stop caching node_modules — a restored tree made every Storybook build fail'
type: 'chore'
created: '2026-12-03'
status: 'review'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/AGENTS.md'
  - '{project-root}/docs/cicd.md'
---

# Story 16.67: Stop caching node_modules — a restored tree made every Storybook build fail

Status: review

Epic: 16 — Platform & Tech Debt

> **⚠️ THE FAILURE LOOKED LIKE A DEPENDENCY BUG AND WAS NOT.** Every Dependabot merge failed
> on the Chromatic pipeline, and so did every push to `main`. The error was
> `TypeError: _lruCache is not a constructor`, deep inside Babel, from a package that had not
> changed. The Dependabot bumps were the _victims_, not the cause.
>
> **⚠️ YARN 1 DOES NOT RE-RESOLVE ONTO AN EXISTING TREE.** This is the whole bug. `yarn install`
> trusts a `node_modules` it finds already there. A restored cache can therefore carry a
> hoisting decision the current lockfile no longer agrees with — and the nested copy a package
> needs may simply be absent.

## Story

As a maintainer of the CI pipeline,
I want the dependency tree CI builds to always match the lockfile,
so that a dependency bump cannot fail for a reason that has nothing to do with the bump.

## Story context

Found 2026-12-03, when every Dependabot merge started failing on `Chromatic — Component Gallery`
— and so did every push to `main`, which is what ruled out the Dependabot PRs as the cause.

### The error

```
■  Failed to build the preview
│  TypeError: _lruCache is not a constructor
```

The stack points at `@babel/helper-compilation-targets` → `require("lru-cache")`.

### The mechanism, proved in a worktree

`@babel/helper-compilation-targets@7.29.7` declares `"lru-cache": "^5.1.1"`, and `lru-cache@5`
exports the class as a **callable default** (`module.exports = LRUCache`). `lru-cache@10` and
`@11` export it as a **named** export (`exports.LRUCache`), which is not callable as a
constructor. So:

| which `lru-cache` the helper resolves | outcome                                     |
| ------------------------------------- | ------------------------------------------- |
| the nested `lru-cache@5.1.1`          | works                                       |
| the hoisted `lru-cache@10.4.3`        | `TypeError: _lruCache is not a constructor` |

The tree is built so that the helper gets its **nested** copy:

```
node_modules/@babel/helper-compilation-targets/node_modules/lru-cache/   → 5.1.1
node_modules/lru-cache/                                                  → 10.4.3
```

**A clean install produces that tree.** Verified: at `dd7ef08`, `yarn install --frozen-lockfile`
from empty yields the nested `5.1.1`, and the Storybook build completes successfully.

**An install over an existing tree does not.** Verified in the same worktree: delete the nested
copy, then run `yarn install --frozen-lockfile` **over the existing `node_modules`** — Yarn
reports success in 0.91 s, the nested copy is **still missing**, the helper now resolves the
hoisted `lru-cache@10.4.3`, and the build fails with the exact CI error.

That is the bug, and the CI cache is what turns it on: `actions/cache` restores `node_modules`
from a _previous_ lockfile's tree, and the install that follows cannot repair it.

### Why the error appeared on 3 December and not before

`@babel/core` was bumped from 7.29.0 to 7.29.6 by Dependabot (#333), which pulled in
`@babel/core@7.29.7` → `helper-compilation-targets@7.29.7`. That is the commit whose tree shape
changed — and the commit whose Chromatic run was the first to fail. It is a **trigger**, not a
cause: the same cached-tree defect was latent before it, and the same fix applies to all three
workflows that cache `node_modules`.

### The scope

Three workflows cached `node_modules`:

| workflow               | consequence                                                                              |
| ---------------------- | ---------------------------------------------------------------------------------------- |
| `chromatic.yml`        | every Storybook build failed — the visible symptom, and the one that blocked merges      |
| `ci-quality-gates.yml` | the same stale tree, with the same latent risk on any package whose export shape changed |
| `watchos-tests.yml`    | the same                                                                                 |

## The fix

**Stop caching `node_modules`.** `setup-node` with `cache: 'yarn'` already caches the Yarn
download cache — the tarballs — which is the part that actually saves time. The tree itself is
rebuilt by `yarn install --frozen-lockfile`, so it always matches the lockfile.

The cache key is unchanged, so the existing tarball cache is reused; only the tree is dropped.

### What was deliberately NOT done

- **Not a `resolutions` pin.** Forcing `lru-cache` to a version would hide this instance and
  leave the next export-shape change to fail the same way. The tree itself was the defect.
- **Not a bump of the cache salt.** The salt (`sdk55`) is already bumped when the dependency
  tree changes shape, and that mechanism was **working as intended** — it invalidated the
  _primary_ key. The problem is the `restore-keys` fallback, which restores a tree from
  _any_ earlier lockfile and is exactly what reintroduces the stale shape.
- **Not `--check-cache`.** Yarn 1 has no such flag.

## Acceptance criteria

- [x] **AC1 — `node_modules` is no longer in any CI cache path.** The three workflows cache
      `~/.cache/yarn` only.
- [x] **AC2 — the tree CI builds always matches the lockfile,** because it is rebuilt by
      `yarn install --frozen-lockfile` over an empty directory every time.
- [x] **AC3 — the Yarn download cache is still used,** so the fix does not cost the time it
      saves: the cache key is unchanged.
- [x] **AC4 — the mechanism is reproduced and the fix is verified,** not inferred: the failing
      tree was reproduced locally, and a clean install was shown to restore it and make the
      build pass.

## Verification

**The failure, reproduced locally** (worktree at `dd7ef08`, the first bad commit):

```
$ rm -rf node_modules/@babel/helper-compilation-targets/node_modules
$ yarn install --frozen-lockfile
Done in 0.91s.                       # ← reports success
$ ls node_modules/@babel/helper-compilation-targets/node_modules/
STILL MISSING
$ node -e "console.log(require.resolve('lru-cache', {paths:['…/helper-compilation-targets']}))"
…/node_modules/lru-cache/dist/commonjs/index.js      # ← the hoisted v10
$ yarn build-storybook --output-dir=/tmp/probe-sb2
■  Failed to build the preview
│  TypeError: _lruCache is not a constructor
```

**The fix, verified locally** (same worktree, same lockfile):

```
$ rm -rf node_modules
$ yarn install --frozen-lockfile
$ node -p "require('…/helper-compilation-targets/node_modules/lru-cache/package.json').version"
5.1.1
$ yarn build-storybook --output-dir=/tmp/probe-sb3
└  Storybook build completed successfully
```

The export shape, checked directly:

```
lru-cache v10 export shape: [ 'LRUCache' ]
NOT callable as constructor: l is not a constructor
```

All three workflows parse as valid YAML, each with exactly one cache step, path `~/.cache/yarn`.

## Notes

The symptom was reported as "the Dependabot merges are failing on the Chromatic pipeline". The
useful part of that report was not the Dependabot part: **Chromatic was failing on `main` too**,
which is what ruled out the bumps. A pipeline that fails on `main` as well is failing on the
pipeline, not on the change.
