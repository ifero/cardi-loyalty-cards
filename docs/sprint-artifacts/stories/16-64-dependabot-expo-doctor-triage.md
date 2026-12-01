---
baseline_commit: 'f78e382a19a96b9cb8fbc30fdd6e0d7d9d0d804f'
title: 'A daily triage that checks every Dependabot bump with expo-doctor before it is merged'
type: 'chore'
created: '2026-12-01'
status: 'review'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/AGENTS.md'
  - '{project-root}/docs/cicd.md'
---

# Story 16.64: A daily triage that checks every Dependabot bump with expo-doctor before it is merged

Status: review

Epic: 16 — Platform & Tech Debt

> **⚠️ THE CHECK MUST BE A DIFF, NOT A VERDICT.** `expo-doctor` is never green on this
> project. On `main` it already reports **4 failed checks** and **22 packages** behind the SDK's
> expected versions, plus a schema complaint about `ios.minimumOsVersion`, an unmaintained
> `react-native-edge-to-edge` and two local packages with no React Native Directory metadata. A
> check that asks "does doctor fail?" would close every Dependabot PR on sight.
>
> **⚠️ THE INSTALL IS NOT OPTIONAL.** `expo-doctor` resolves the SDK from the **installed**
> `node_modules/expo`, not from `package.json`. A bump is invisible until the dependencies have
> actually been installed. A check that skips the install measures nothing.

## Story

As a maintainer of the dependency set,
I want every Dependabot pull request checked against the current dependencies before it is merged,
so that an incompatible bump is caught by a check rather than by an install.

## Story context

Found 2026-12-01, with **13 open Dependabot PRs** on the repository — none of them touched in
months, several of them years old, and none of them verified.

### What the check does

For each open Dependabot PR:

1. Create a **worktree** at the PR's head, so parallel checks cannot collide and the main
   checkout is never touched.
2. `yarn install --frozen-lockfile` — the PR's own lockfile, which Dependabot updates together
   with `package.json`. The install is what makes the bump visible to `expo-doctor`.
3. Run `expo-doctor` in that worktree.
4. Run `expo-doctor` on `main`, **with main's own installed tree** — the comparison is about
   installed versions, so reusing a stale `node_modules` would compare the wrong thing.
5. **Diff** the two reports.

### What counts as a regression

| #   | regression                                                                       |
| --- | -------------------------------------------------------------------------------- |
| 1   | a failing check that `main` does not also fail                                   |
| 2   | a package `main` had aligned and the PR now reports out of date                  |
| 3   | a package whose installed version moved **off** the range the SDK expects for it |
| 4   | a new schema error                                                               |
| 5   | a new React Native Directory issue                                               |

Rule 3 is the one that matters most, and the reason a package-set diff is not enough. A bump
that lands a package on a **different** version changes the `found` column of the table even
when that package was **already** listed as out of date — and on this project, all 22 tracked
packages are already behind. Comparing only the _set_ of packages would miss every one of them.

The version-range semantics (`~55.0.23` means `>= 55.0.23, < 55.1.0`; `^0.2.3` pins the minor;
`0.83.10` is exact) are pinned by 25 unit-test cases, because a wrong answer there decides
whether a PR is merged or closed.

### The decision, and the one thing it must never do

- **No regression** → approve and merge, after the PR's own CI is confirmed green.
- **A regression** → post a comment naming the package, the version `main` had, the version the
  PR installs and the expected range, with the relevant `expo-doctor` output, then close it.
- **The check could not run** → **do neither**. An errored check is not a pass. The PR is left
  alone and the error is reported.

That last rule is the load-bearing one. A triage that merges on "the check did not complain"
would merge exactly the bumps the check exists to catch.

### The measured baseline

The check was run against the repository's own state before being used for anything:

|                          | value                                                                                                              |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------ |
| failing checks on `main` | 4                                                                                                                  |
| packages behind the SDK  | 22                                                                                                                 |
| schema error             | `ios.minimumOsVersion` — _Additional property "minimumOsVersion" is not allowed_                                   |
| directory issues         | `react-native-edge-to-edge` unmaintained; `wear-data-layer` and `react-native-image-code-scanner` with no metadata |

These are pre-existing and **not** regressions. A bump that does not touch them leaves the
baseline identical, and the diff is empty.

## Acceptance criteria

- [x] **AC1 — the check is a diff against the baseline, never an absolute verdict.** The
      baseline's own 4 failed checks and 22 out-of-date packages are recorded and are not
      treated as regressions.
- [x] **AC2 — the check installs the PR's dependencies before running `expo-doctor`,** because
      the doctor resolves the SDK from the installed tree and a bump is otherwise invisible.
- [x] **AC3 — the baseline is measured with its OWN installed tree,** not with the PR's or a
      stale one, because the comparison is about installed versions.
- [x] **AC4 — a version that moves OFF the expected range is caught,** including for packages
      that were already listed as out of date. The range semantics are pinned by 25 unit-test
      cases.
- [x] **AC5 — an errored check is neither a pass nor a failure.** The three outcomes are
      `clean`, `regression` and `error`, and `error` leaves the PR untouched.
- [x] **AC6 — the check runs in a worktree,** so a daily run cannot disturb the main checkout or
      collide with another run.

## Verification

- The check was run against real Dependabot PRs: #283 (`zod` 4.4.1 → 4.6.6) and #279
  (`storybook` 10.4.6 → 10.6.2) both report `clean`.
- A **negative** case was constructed: `expo-image-picker` downgraded from `55.0.19` to
  `15.0.7` — a 40-major-version drop — and the comparison reported it, both as the installed
  version moving off the expected range and as 21 packages leaving the tracked set.
- The range semantics: 25 unit-test cases, in `scripts/lib/expo-doctor-compare.test.js`.
- `yarn format:check`, `yarn typecheck`, `yarn lint` — green.

## Notes

The daily triage itself is **not** a repository artefact — it is a scheduled Hermes job, and its
instructions live in the job, not in this repository. What is in the repository is the part
worth reviewing: the check itself, so that the decision it makes is reproducible and its
semantics are testable rather than embedded in a prompt.

The triage uses the REST API for the approve, comment and close operations, because the
repository's token lacks the `read:org` scope that `gh pr review --approve` needs.
