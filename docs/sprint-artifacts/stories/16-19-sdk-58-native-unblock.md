---
title: 'SDK 58 native unblock — apple-targets v5, burnt, and watch connectivity'
type: 'chore'
created: '2026-12-26'
status: 'in-review'
baseline_commit: '63387bf2ea72e4133846c08e21d8fdad6ebf4e95'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/AGENTS.md'
  - '{project-root}/docs/project-context.md'
  - '{project-root}/docs/cicd.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Three non-Expo blockers prevent the SDK 58 (RN 0.88.2) native build: `@bacons/apple-targets` 4.0.6 fails prebuild (ExtensionStorage floor 15.1 vs ExpoModulesCore 16.4; `@expo/prebuild-config` unhoisted), `burnt` 0.13.0 declares iOS 13.0 while importing `ExpoModulesCore`, and watch connectivity 1.1.0 must be proven.

**Approach:** Raise apple-targets to `^5.0.0`, patch burnt's podspec to 16.4 in the patch gate, keep watch connectivity 1.1.0 and prove sync on device.

## Boundaries & Constraints

**Decisions:**

- `burnt` stays 0.13.0 (npm latest; PR #60 unmerged), podspec patched to iOS 16.4; `@expo/ui` replacement rejected (`shared/toast.ts` is the only consumer; the gate exists).
- Keep watch connectivity 1.1.0; never 2.0.0 (pod `WatchConnectivity` shadows Apple's framework, breaks `#import <WatchConnectivity/WCSession.h>`; upstream #134; `targets/watch/expo-target.config.js:8`).
- v5 writes entitlements to `ios/.targets/<productName>/generated.entitlements`; tracked `targets/watch-widget/generated.entitlements` is stale and deleted.

**Always:**

- Prove with a real prebuild and build; both watch targets keep their app-group entitlement.

**Never:**

- Bump watch connectivity to 2.0.0 or hand-edit `node_modules/` without a `patches/` entry.
- Change watch sync payloads or remove the local plugin ordering.
- Commit, push, or change `docs/sprint-artifacts/sprint-status.yaml` or any other tracker file: the orchestrator owns all three.

## I/O & Edge-Case Matrix

| Scenario               | Input / State                           | Expected Output / Behavior                                                                                | Error Handling                                           |
| ---------------------- | --------------------------------------- | --------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| apple-targets prebuild | Both watch configs declare entitlements | `ios/.targets/<productName>/generated.entitlements` written, `CODE_SIGN_ENTITLEMENTS` set, no source copy | Old version: `Cannot find module .../AssetContents`      |
| Burnt build            | Clean `pod install`, iOS build          | Burnt at iOS 16.4; compiles                                                                               | Unpatched: Swift compile error at 15.1; patch gate fails |
| Watch sync             | 1.1.0 on RN 0.88, paired device         | Card push, `requestCards`, `CARD_USED` work                                                               | 2.0.0 breaks the build (not attempted)                   |

</frozen-after-approval>

## Code Map

- `package.json:64,75,114` -- apple-targets `^4.0.6` → `^5.0.0`; `burnt`/watch connectivity unchanged; `:60` runs `patch-package --error-on-fail`.
- `patches/` + `scripts/verify-native-patches.mjs:38-50` -- add `burnt+0.13.0.patch` (podspec 16.4) and its registry entry (`patchedFile: ios/Burnt.podspec`, marker).
- `app.json:164-166` -- local watch plugins then apple-targets; `targets/watch/expo-target.config.js:5-13`, `targets/watch-widget/expo-target.config.js:26-35` -- ids/frameworks/entitlements; delete `targets/watch-widget/generated.entitlements` (`.gitignore:103`).
- `targets/watch/WatchSessionManager.swift:48-154` -- `requestCards` (`:145-147`), `CARD_USED` (`:122-123`); `core/watch-connectivity.ts:486,583`; `.github/workflows/watchos-tests.yml:172-175` -- prebuild + watch build.
- Package facts checked 2026-12-26: `@bacons/apple-targets@5.0.0` (`ExtensionStorage.podspec` floor 16.4, `@expo/prebuild-config` runtime dep, peer `expo >=52`, `TARGET_GENERATED_DIR = ".targets"`); `burnt@0.13.0` still `:ios, '13.0'`; RN 0.88.2 min iOS 15.1.

## Tasks & Acceptance

**Execution:**

- [x] `package.json:64` -- apple-targets `^5.0.0` + lockfile -- SDK 56+ prebuild.
- [x] `patches/burnt+0.13.0.patch`, `scripts/verify-native-patches.mjs:38-50` -- podspec to 16.4 (`npx patch-package burnt`), register marker -- unblocks compile, no silent drop.
- [x] `targets/watch-widget/generated.entitlements`, `.gitignore` -- delete stale copy, ignore -- v5 owns it.
- [ ] Build and device -- prebuild, `pod install`, `yarn watch:build`; paired iPhone + Watch: card push, `requestCards`, `CARD_USED`. (prebuild run on this Linux host with `--no-install`; `pod install` / `yarn watch:build` / device proof pending — needs a Mac and a paired device, and the story's CI ad-hoc build is the planned route)

**Acceptance Criteria:**

- Given the SDK 58 tree, when `expo prebuild --clean --platform ios` runs, then both watch targets generate entitlements under `ios/.targets/` and compile.
- Given a clean install, when `yarn check:native-patches` runs, then Burnt's floor is 16.4 and exit is 0.
- Given watch connectivity 1.1.0 on RN 0.88, when run paired, then card push, `requestCards`, and `CARD_USED` work.

## Implementation Notes

### What changed

- `package.json:64` + `yarn.lock` — `@bacons/apple-targets` `^4.0.6` → `^5.0.0` (resolved 5.0.0).
- `patches/burnt+0.13.0.patch` (new) — `ios/Burnt.podspec` `s.platform = :ios, '13.0'` → `'16.4'`; generated with `yarn patch-package burnt`. `burnt` stays 0.13.0 (npm latest, upstream PR #60 unmerged).
- `scripts/verify-native-patches.mjs` — registered the burnt patch (`patchedFile: ios/Burnt.podspec`, marker `:ios, '16.4'`, reason in the entry).
- `.gitignore` — ignores `targets/watch-widget/generated.entitlements`; the tracked `targets/watch-widget/generated.entitlements` deleted (v5 writes to `ios/.targets/<productName>/generated.entitlements`).

### Facts verified against the installed packages

- `node_modules/@bacons/apple-targets@5.0.0` `build/entitlements.js`: `GENERATED_ENTITLEMENTS_FILE_NAME = "generated.entitlements"`, path `ios/<TARGET_GENERATED_DIR>/<productName>/generated.entitlements`, `CODE_SIGN_ENTITLEMENTS = .targets/<productName>/generated.entitlements`; a source-dir `generated.entitlements` triggers a warning (the deleted tracked copy).
- `node_modules/expo-modules-core/ExpoModulesCore.podspec:53-57`: `:ios => '16.4'` (RN 0.88.2 `min_ios_version_supported` = `15.1`) — the 16.4 floor the burnt podspec now declares.

### Evidence

- `yarn check:native-patches` → exit 0, `OK — 2 native patch(es) verified as applied.`
- `CI=1 npx expo prebuild --clean --platform ios --no-install` → exit 0 on this Linux host; `ios/.targets/watch/generated.entitlements` and `ios/.targets/watchwidget/generated.entitlements` written, both carrying `group.com.iferoporefi.myloyaltycards.watch-complication`, `CODE_SIGN_ENTITLEMENTS = .targets/watch/generated.entitlements` / `.targets/watchwidget/generated.entitlements` in `ios/Cardi.xcodeproj/project.pbxproj`, and no source-dir copies.
- `yarn typecheck`, `yarn lint`, `yarn format:check` → exit 0; full `yarn test` → 238 suites / 4996 tests passed.

### Review loops

- **Code review loop — round 1 (2026-12-27): `VERDICT: CHANGES_REQUESTED`**, 1 finding, verified true and fixed: the new `patches/burnt+0.13.0.patch` was untracked and so absent from the review diff — `git add -N`'d so it enters the change set. Diff rewritten; round 2 launched.
- **Code review loop — round 2 (2026-12-27): `VERDICT: APPROVED`** — code review loop converged; QA review loop round 1 launched.
- **QA review loop — round 1 (2026-12-27): `VERDICT: APPROVED`** — every I/O-matrix row and AC mapped to its evidence (`yarn check:native-patches` exit 0 with marker `:ios, '16.4'` in the installed podspec; prebuild-generated entitlements and `CODE_SIGN_ENTITLEMENTS` inspected; `core/watch-connectivity.test.ts` 42 tests; watch connectivity 1.1.0 unchanged; boundary checks on `app.json`/tracker clean). Compile and paired-device proof remain pending Mac/device as recorded. Both loops converged.

### Pending

- `pod install`, `yarn watch:build`, and the paired-device proof (card push, `requestCards`, `CARD_USED`) cannot run on this Linux host: pending a Mac / the story's CI ad-hoc build.
- No source edits to `targets/watch*/expo-target.config.js` were needed (both already declare the app-group entitlement); watch connectivity stays 1.1.0 as decided.

## Spec Change Log

## Review Triage Log

## Verification

**Commands:**

- `yarn typecheck && yarn lint && yarn format:check && yarn test` -- expected: exit 0, all suites pass
- `yarn check:native-patches` -- expected: exit 0, both patches verified
- `npx expo prebuild --clean --platform ios && yarn watch:build` -- expected: exit 0, both targets build
